import {ApiError, requireValue} from "./values.ts";

const publishers: Record<string, string> = {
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
  if (!key) throw new ApiError(503, "Online search is unavailable until BRAVE_SEARCH_API_KEY is configured on the server.");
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
