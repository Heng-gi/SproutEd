import {createModelFetcher} from "./model-network.ts";
import {ApiError, requireValue} from "./values.ts";

const publishers: Record<string, string> = {
  "en.wikibooks.org":"Wikibooks",
  "zh.wikibooks.org":"维基教科书",
  "ocw.mit.edu":"MIT OpenCourseWare",
  "openstax.org":"OpenStax",
  "collegeboard.org":"College Board",
  "apcentral.collegeboard.org":"College Board",
  "cambridgeinternational.org":"Cambridge International",
  "ets.org":"ETS",
  "moe.gov.cn":"中华人民共和国教育部",
  "neea.edu.cn":"教育部教育考试院",
};

export function officialSource(value: unknown) {
  if (typeof value !== "string" || value.length > 2000) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, "");
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    const publisher = Object.hasOwn(publishers, host) ? publishers[host] :
      /\.(?:edu|ac\.uk|edu\.cn|edu\.hk|edu\.tw|edu\.au)$/.test(host) ? host : undefined;
    if (!publisher) return null;
    url.hash = "";
    return {url:url.href, publisher};
  } catch {
    return null;
  }
}

export async function searchQuestions(query: unknown, language: unknown, signal: AbortSignal,
  key = process.env.BRAVE_SEARCH_API_KEY, request = fetch) {
  requireValue(typeof query === "string" && query.trim().length >= 2 && query.length <= 360, "Enter a search query of 2–360 characters.");
  if (!key) {
    const host = language === "zh" ? "zh.wikibooks.org" : "en.wikibooks.org";
    const url = new URL("https://" + host + "/w/api.php");
    url.search = new URLSearchParams({action:"query", list:"search", srsearch:query.trim(), srlimit:"6", format:"json"}).toString();
    const response = await request(url, {signal:AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      headers:{"User-Agent":"AILearner/1.0 (course practice search)"}, redirect:"error"});
    if (!response.ok) throw new ApiError(502, "Wikibooks search is temporarily unavailable.");
    const data = await response.json() as {query?:{search?:{title:string}[]}};
    if (!Array.isArray(data.query?.search)) throw new ApiError(502, "Wikibooks search is temporarily unavailable.");
    return data.query.search.filter(row=>typeof row.title==="string").map(row=>({
      url:"https://"+host+"/wiki/"+encodeURIComponent(row.title.replaceAll(" ","_")), title:row.title,
      publisher:publishers[host], snippet:"", retrievedAt:Date.now()
    }));
  }
  const url = new URL("https://api.search.brave.com/res/v1/web/search");
  url.search = new URLSearchParams({q:query.trim(), count:"20", safesearch:"strict",
    text_decorations:"false", search_lang:language === "zh" ? "zh-hans" : "en"}).toString();
  let response;
  try {
    response = await request(url, {headers:{Accept:"application/json", "X-Subscription-Token":key},
      redirect:"error", signal:AbortSignal.any([signal, AbortSignal.timeout(12000)])});
  } catch {
    throw new ApiError(502, "Could not reach the question search service.");
  }
  if (!response.ok) throw new ApiError(502, "The question search service returned an error.");
  const data = await response.json() as {web?: {results?: unknown[]}};
  const results: {url?: unknown; title?: unknown; description?: unknown}[] = Array.isArray(data.web?.results)
    ? data.web.results.filter((row): row is {url?: unknown; title?: unknown; description?: unknown} =>
      Boolean(row) && typeof row === "object") : [];
  const seen = new Set<string>();
  return results.flatMap(row => {
    const source = officialSource(row?.url);
    if (!source || seen.has(source.url)) return [];
    seen.add(source.url);
    return [{...source, title:typeof row.title === "string" ? row.title.slice(0, 200) : source.publisher,
      snippet:typeof row.description === "string" ? row.description.slice(0, 420) : "",
      retrievedAt:Date.now()}];
  }).slice(0, 8);
}


// A search snippet cannot establish the wording of a public question or its answer.
export async function questionPages(results: Awaited<ReturnType<typeof searchQuestions>>, signal: AbortSignal) {
  const fetchPage=createModelFetcher(false);
  return Promise.all(results.slice(0,3).map(async row=>{
    try {
      const original=new URL(row.url);
      if(["zh.wikibooks.org","en.wikibooks.org"].includes(original.hostname) && original.pathname.startsWith("/wiki/")) {
        const api=new URL("/w/api.php",original.origin);
        api.search=new URLSearchParams({action:"query",format:"json",formatversion:"2",prop:"extracts",explaintext:"1",exchars:"7500",
          titles:decodeURIComponent(original.pathname.slice(6))}).toString();
        const res=await fetch(api,{signal:AbortSignal.any([signal,AbortSignal.timeout(8000)]),redirect:"error",headers:{"User-Agent":"AILearner/1.0 (course practice search)"}});
        if(!res.ok) return row;
        const body=await res.json() as {query?:{pages?:{extract?:string}[]}};
        const text=body.query?.pages?.[0]?.extract;
        return typeof text==="string" && text.trim() ? {...row,text:text.slice(0,7500)} : row;
      }
      const response=await fetchPage(row.url,{method:"GET",headers:{Accept:"text/html,text/plain"},signal:AbortSignal.any([signal,AbortSignal.timeout(6000)])});
      if(!response.ok || !/^(text\/html|text\/plain)/i.test(response.contentType || "")) return row;
      const text=(response.pageText?.() || "").replace(/<(script|style|nav|header|footer)\b[^>]*>[\s\S]*?<\/\1>/gi," ")
        .replace(/<[^>]*>/g," ").replace(/&nbsp;|&#160;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();
      return {...row,text:text.slice(0,7500)};
    } catch {signal.throwIfAborted();return row;}
  }));
}
