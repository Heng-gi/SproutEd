import {marksOf} from "./sheetMarks.js";

const rule = /当且仅当|前提|必须|仅当|公式|定义|区别|易错|陷阱|区分|[⇔⇒→≤≥=]|\b(?:iff|unless|requires?|formula|trap|definition)\b/iu;
const key = text => text.normalize("NFKC").toLowerCase().replace(/[\s\p{P}]/gu,"");

// Select whole bullets from the original, preserving their original highlight offsets.
function focusRow(row) {
  const marks=marksOf(row);
  const ranges=marks.text || [];
  const bullets=Array.from(row.text.matchAll(/^\s*(?:[•●▪*-]\s+)([^\n]+(?:\n(?!\s*[•●▪*-]\s)[^\n]+)*)/gm),m=>{
    const start=m.index+m[0].indexOf(m[1]);
    return {text:m[1],start};
  });
  const passages=bullets.length ? bullets : Array.from(row.text.matchAll(/[^。！？\n]+[。！？]?/gu),m=>({text:m[0],start:m.index}));
  const scored=passages.map((p,i)=>{
    const marked=ranges.some(([a,b])=>a<p.start+p.text.length && b>p.start);
    return {...p,score:(marked ? 8 : 0)+(i===0 ? 3 : 0)+(rule.test(p.text) ? 2 : 0)};
  });
  const best=scored.sort((a,b)=>b.score-a.score).slice(0,2).sort((a,b)=>a.start-b.start);
  let text="";
  const remapped=[], sourceTextRanges=[];
  for (const p of best) {
    if (text) text+="\n";
    if (bullets.length || best.length>1) text+="• ";
    sourceTextRanges.push({start:text.length,end:text.length+p.text.length,sourceStart:p.start});
    for (const [a,b] of ranges) {
      const from=Math.max(a,p.start), to=Math.min(b,p.start+p.text.length);
      if (from<to) remapped.push([text.length+from-p.start,text.length+to-p.start]);
    }
    text+=p.text;
  }
  // Keep compact formulas and short code examples. The full example stays in the editable sheet.
  const example=row.example?.trim() || "";
  return {...row,sourceTextRanges:text ? sourceTextRanges : undefined,exampleOffset:row.example?.indexOf(example) || 0,text:text || row.text,example:example.length<=96 && example.split("\n").length<=2 ? example : "",
    marks:{...marks,text:remapped}};
}

export function focusCandidates(rows,weakIds=[],courseTitle="") {
  const weak=new Set(weakIds);
  const terms=(typeof Intl.Segmenter==="function"
    ? [...new Intl.Segmenter(undefined,{granularity:"word"}).segment(courseTitle)].filter(s=>s.isWordLike).map(s=>s.segment)
    : courseTitle.split(/\s+/)).map(key).filter(s=>s.length>=2 && !/^(课程|预习|冲刺|笔记|复习|示例|course|review|exam|the|and)$/.test(s));
  const ranked=rows.map((row,index)=>{
    const manual=!!row.manual, marked=marksOf(row).text?.length>0;
    const tier=manual ? 2 : weak.has(row.id) ? 1 : 0;
    const heading=key(row.title);
    const score=terms.filter(term=>heading.includes(term)).length*4+
      (marked ? 2 : 0)+(rule.test(row.title) ? 3 : 0)+(rule.test(row.text) ? 1 : 0);
    return {index,tier,score,heading,source:row.docId || row.chatId};
  }).sort((a,b)=>b.tier-a.tier || b.score-a.score || a.index-b.index);
  // Give every source a first turn. Give more space to materials that cover a
  // distinctive term from the course title, such as "安全" in "数据库安全性".
  const sources=new Set(ranked.map(item=>item.source).filter(Boolean));
  const weights=new Map();
  for (const term of new Set(terms)) {
    const matching=new Set(ranked.filter(item=>item.source && item.heading.includes(term)).map(item=>item.source));
    for (const source of matching) {
      const weight=1+Math.log2((1+sources.size)/(1+matching.size));
      weights.set(source,Math.max(weights.get(source) || 1,Math.min(weight,3)));
    }
  }
  const seen=new Set(), occurrences=new Map();
  const candidates=[];
  for (const item of ranked) {
    const row=rows[item.index];
    const compact=focusRow(row);
    const identity=key(row.title)+"|"+key(compact.text);
    if (seen.has(identity)) continue;
    seen.add(identity);
    const group=JSON.stringify([item.tier,item.source]);
    const turn=occurrences.get(group) || 0;
    occurrences.set(group,turn+1);
    candidates.push({...item,turn:turn/(weights.get(item.source) || 1),row:compact});
  }
  return candidates.sort((a,b)=>b.tier-a.tier || a.turn-b.turn || b.score-a.score || a.index-b.index);
}
