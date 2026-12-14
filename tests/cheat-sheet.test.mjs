import test from "node:test";
import assert from "node:assert/strict";
import {clipping, courseSheet, sampleTopics, extractSheet, generateSheet, replaceGenerated, sheetSources, sortSheet} from "../src/sheetContent.js";
import {sheetPages} from "../src/sheetLayout.js";
import {pageIndex} from "../src/practiceAutomation.js";

const docs = [{id:"private-id",...pageIndex(["Student table", "", "Use WHERE for rows"])},
  {id:"foreign-id",text:"Keys and indexes"}];
const topics = [{label:"WHERE",misses:2,evidence:[{prompt:"private practice data"}]}];

import {marksOf,changeMark,editSheetRow,validSheetMarks} from "../src/sheetMarks.js";
import {prepareSeed,project} from "../server/records.ts";

test("a source number is resolved to its own document and original non-empty page",async()=>{
  const {sources} = sheetSources(docs);
  const rows = await generateSheet({sources,topics,language:"zh",signal:new AbortController().signal,
    ask:async messages=>{
      const input=JSON.parse(messages[1].content);
      assert.deepEqual(input.weakTopics,["WHERE"]);
      assert.doesNotMatch(messages[1].content,/private-id|foreign-id|private practice data/);
      assert.equal(input.excerpts[1].text,"Use WHERE for rows");
      return JSON.stringify({items:[{title:"SQL",text:"WHERE filters rows",source:2,docId:"other",page:900,highlight:"WHERE"}]});
    }});
  assert.equal(rows[0].docId,docs[0].id);
  assert.equal(rows[0].page,3);
  assert.equal(rows[0].highlight,"WHERE");
  assert.equal(sources[2].page,undefined);
});

test("bad output, unrecognized sources and cancellation do not generate a replacement",async()=>{
  const {sources} = sheetSources(docs);
  const abort=new AbortController();
  const generate=answer=>generateSheet({sources,topics:[],language:"en",signal:abort.signal,ask:async()=>answer});
  for (const answer of ["error",'{"items":[]}', '{"items":[{"source":999,"title":"T","text":"wrong"}]}'])
    await assert.rejects(generate(answer),/invalid sheet/);
  abort.abort();
  await assert.rejects(generate("{}"),{name:"AbortError"});
});

test("long materials keep every readable page across the selected courses files",()=>{
  const long={id:"doc",...pageIndex(Array.from({length:90},(_,i)=>(i===41?"WHERE":"SQL")+"A".repeat(1150)))};
  const {sources}=sheetSources([long,docs[1]],topics);
  assert.equal(sources.length,91);
  assert.ok(sources.some(item=>item.page===42));
  assert.ok(sources.some(item=>item.page===90));
  assert.ok(sources.some(item=>item.docId===docs[1].id));
  assert.ok(sources.reduce((sum,item)=>sum+item.text.length,0)>36000);
  assert.throws(()=>sheetSources([]));
});

test("local excerpts and manual edits survive regeneration without duplicates or changing manual order",()=>{
  const rows=extractSheet(sheetSources(docs).sources);
  assert.equal(rows.length,3);
  assert.equal(clipping("SELECT name FROM Student WHERE major = 'CS';").title,"SELECT");
  assert.equal(sortSheet(rows,topics)[0].page,3);
  assert.equal(sortSheet(rows,[])[0].page,1);
  const manual=clipping(rows[0].text,{chatId:"chat",messageIndex:1});
  const edited={...rows[1],text:"my own explanation",manual:true};
  const next=replaceGenerated([manual,edited,rows[2]],rows.slice(0,2));
  assert.deepEqual(next,[manual,edited,rows[1]]);
});

test("only the original example gets a full set of sample topics, with no simulated wrong answers or uploads",()=>{
  const state=prepareSeed();
  const course=state.courses[0];
  const sheet=courseSheet(course);
  assert.ok(sheet.rows.length>=36);
  assert.equal(sheet.columns,4);
  assert.ok(sheet.rows.filter(row=>row.example).length>=9);
  assert.ok(sheet.rows.every(row=>marksOf(row).text && !row.docId));
  assert.deepEqual(courseSheet({...course,id:"own"}).rows,[]);
  assert.deepEqual(courseSheet({...course,name:"Renamed"}).rows,[]);
  course.cheatSheet={...sheet,rows:[sheet.rows[1],clipping("mine")]};
  assert.equal(courseSheet(course).rows.length,2);
  assert.equal(sampleTopics(course).length,sheet.rows.length-1);
  course.cheatSheet.rows=[];
  assert.deepEqual(courseSheet(course).rows,[]);
});

test("selecting repeated words, merging overlaps, partial erasure and editing preserve the intended offsets",()=>{
  const row={...clipping("SQL + SQL"),highlight:"SQL",example:"SQL code"};
  const second=changeMark(row,"text",6,9);
  assert.deepEqual(marksOf(second).text,[[0,3],[6,9]]);
  assert.deepEqual(marksOf(row).text,[[0,3]]);
  const merged=changeMark(second,"text",2,8);
  assert.deepEqual(marksOf(merged).text,[[0,9]]);
  const split=changeMark(merged,"text",3,6,true);
  assert.deepEqual(marksOf(split).text,[[0,3],[6,9]]);
  const code=changeMark(split,"example",4,8);
  const edited=editSheetRow(code,{...code,text:"Use SQL + SQL"});
  assert.deepEqual(edited.marks,{text:[[4,7],[10,13]],example:[[4,8]]});
  assert.equal(validSheetMarks(edited),true);
  assert.deepEqual(editSheetRow(split,{...split,text:"SQLSQL"}).marks.text,[[0,6]]);
  assert.deepEqual(marksOf(changeMark(row,"text",0,3,true)).text,[]);
  assert.deepEqual(replaceGenerated([second],[row]),[second]);
});

test("course metadata accepts legacy sheets and saves validated custom print dimensions",()=>{
  const state=prepareSeed(), course=state.courses[0];
  const legacy={...courseSheet(course),size:"Medium"};
  const projectSheet=()=>[...project(state,"test",Date.now()).courses.values()][0].ui_meta.cheatSheet;
  course.cheatSheet=legacy;
  assert.deepEqual(projectSheet(),legacy);
  const settings={...legacy,columns:6,fontSizePt:9.5,marginMm:12,lineSpacing:1.6};
  course.cheatSheet=settings;
  assert.deepEqual(projectSheet(),settings);
  for (const invalid of [{columns:7},{fontSizePt:5},{marginMm:4.5},{lineSpacing:1.25}]) {
    course.cheatSheet={...settings,...invalid};
    assert.throws(projectSheet,/速查表格式无效/);
  }
});

test("server preserves exact marks in course metadata and rejects bad ranges",()=>{
  const state=prepareSeed();
  const course=state.courses[0];
  course.cheatSheet=courseSheet(course);
  const row=changeMark(course.cheatSheet.rows[0],"example",0,6);
  course.cheatSheet.rows[0]=row;
  const record=[...project(state,"test",Date.now()).courses.values()][0];
  assert.deepEqual(record.ui_meta.cheatSheet.rows[0].marks,row.marks);
  for (const bad of [{text:[[-1,4]]},{example:[[0,9999]]},{text:[[4,4]]},{text:[[1,3],[2,4]]},{other:[]},[],null]) {
    row.marks=bad;
    assert.throws(()=>project(state,"test",Date.now()),/速查表条目无效/);
  }
});


test("print preview keeps the selected columns, including short sheets",()=>{
  assert.deepEqual(sheetPages([100,100,100],3,700,60),[[[0],[1],[2]]]);
  assert.deepEqual(sheetPages([100,100],3,700,60),[[[0],[1]]]);
  assert.deepEqual(sheetPages([180,90,90,80,90],2,700,60),[[[0,1],[2,3,4]]]);
  assert.deepEqual(sheetPages(Array(9).fill(100),3,700,60),[[[0,1,2],[3,4,5],[6,7,8]]]);
});

test("printed pages keep reading order, allow for the heading and retain oversized entries",()=>{
  assert.deepEqual(sheetPages([50,50,50,50,50,50],2,100,10),[[[0],[1]],[[2,3],[4,5]]]);
  assert.deepEqual(sheetPages([50,180,50],2,100,0),[[[0]],[[1]],[[2]]]);
  for (const cols of [2,3]) {
    const heights = Array.from({length:120},(_,i)=>30+(131*i)%380);
    const pages = sheetPages(heights,cols,710,64);
    assert.deepEqual(pages.flat(2),heights.map((_,i)=>i));
    pages.forEach((page,i)=>{
      assert.ok(page.length<=cols);
      for (const column of page) assert.ok(column.reduce((h,j)=>h+heights[j],0)<=710-(i===0?64:0));
    });
  }
});

test("all selected documents are processed and more than 120 entries can be saved",async()=>{
  const files=Array.from({length:15},(_,i)=>({id:"doc"+i,text:"value "+i}));
  const {sources}=sheetSources(files);
  const processed=[];
  const generated=await generateSheet({sources,topics:[],language:"en",signal:new AbortController().signal,
    ask:async messages=>{
      const {excerpts}=JSON.parse(messages[1].content);
      processed.push(...excerpts.map(x=>x.text));
      return JSON.stringify({items:excerpts.flatMap(x=>Array.from({length:10},(_,i)=>({
        title:"rule "+i,text:x.text+" rule "+i,source:x.source})))});
    }});
  assert.deepEqual(processed,files.map(f=>f.text));
  const state=prepareSeed(),course=state.courses[0];
  state.documents.push(...files.map(f=>({...state.documents[0],...f})));
  course.cheatSheet={...courseSheet(course),rows:replaceGenerated([],generated),sources:files.map(f=>f.id)};
  assert.equal(course.cheatSheet.rows.length,150);
  assert.doesNotThrow(()=>project(state,"test",Date.now()));
});

test("parallel batches retain citation order, report completed documents and resume after a rate limit",async()=>{
  const sources=Array.from({length:52},(_,i)=>({docId:"file"+Math.floor(i/2),page:i%2+1,text:String(i).padEnd(6000," ")}));
  const resume={}, calls=[], progress=[];
  let active=0, peak=0, rateLimited=true;
  const ask=async messages=>{
    const i=Number(JSON.parse(messages[1].content).excerpts[0].text);
    calls.push(i);
    peak=Math.max(peak,++active);
    try {
      // Start all four workers, then report the rate limit before any success.
      if(i===1 && rateLimited) {
        await Promise.resolve();
        throw Object.assign(new Error("429"),{status:429});
      }
      await new Promise(resolve=>setImmediate(resolve));
      return JSON.stringify({items:[{source:1,title:String(i),text:"topic "+i}]});
    } finally {active--;}
  };
  const args={sources,topics:[],ask,resume,signal:new AbortController().signal,language:"en",onProgress:p=>progress.push(p)};
  await assert.rejects(generateSheet(args),/429/);
  assert.equal(peak,4);
  assert.deepEqual(progress.at(-1),{doneFiles:1,totalFiles:26});
  rateLimited=false;
  peak=0;
  const rows=await generateSheet(args);
  assert.equal(peak,1);
  assert.equal(calls.length,53);
  assert.deepEqual(rows.map(r=>[r.docId,r.page]),sources.map(s=>[s.docId,s.page]));
  assert.deepEqual(progress.at(-1),{doneFiles:26,totalFiles:26});
});

test("repeated slides use their first page citation and separate documents retain their own sources",async()=>{
  const sources=[{docId:"A",page:1,text:"First slide"},{docId:"A",page:4,text:"First slide"},
    {docId:"A",page:5,text:"A new rule"},{docId:"B",page:1,text:"First slide"}];
  const rows=await generateSheet({sources,topics:[],language:"zh",signal:new AbortController().signal,ask:async messages=>{
    const {excerpts}=JSON.parse(messages[1].content);
    assert.deepEqual(excerpts.map(s=>s.text),["First slide","A new rule","First slide"]);
    return JSON.stringify({items:excerpts.map(s=>[s.source,"title",s.text])});
  }});
  assert.deepEqual(rows.map(r=>[r.docId,r.page]),[["A",1],["A",5],["B",1]]);
});

test("timeout on a multi-excerpt batch auto-splits into smaller halves and prose-wrapped JSON is parsed",async()=>{
  const sources=[
    {docId:"A",page:1,text:"Topic one"},
    {docId:"A",page:2,text:"Topic two"},
    {docId:"A",page:3,text:"Topic three"},
    {docId:"A",page:4,text:"Topic four"},
  ];
  const batchSizes=[];
  const rows=await generateSheet({sources,topics:[],language:"zh",signal:new AbortController().signal,ask:async messages=>{
    const {excerpts}=JSON.parse(messages[1].content);
    batchSizes.push(excerpts.length);
    if(excerpts.length>2) {
      const err=new Error("The model request timed out.");
      err.name="TimeoutError";
      throw err;
    }
    return "生成结果如下：\n```json\n"+JSON.stringify({items:excerpts.map(s=>[String(s.source),"要点"+s.source,s.text])})+"\n```";
  }});
  assert.deepEqual(batchSizes,[4,2,2]);
  assert.equal(rows.length,4);
  assert.deepEqual(rows.map(r=>r.page),[1,2,3,4]);
});

test("parser recovers from raw newlines inside JSON strings, trailing commas, truncated output, and repair retry",async()=>{
  const sources=[{docId:"A",page:1,text:"SQL"},{docId:"A",page:2,text:"Transactions"}];
  // 1. Literal newline inside JSON string + trailing comma
  const withRawNewline = '{"items":[[1,"SQL 查询","• 第一条：WHERE 筛行\n• 易错：HAVING 筛组","HAVING 筛组",],]}';
  const r1 = await generateSheet({sources,topics:[],language:"zh",signal:new AbortController().signal,ask:async()=>withRawNewline});
  assert.equal(r1.length,1);
  assert.match(r1[0].text,/第一条/);
  assert.equal(r1[0].highlight,"HAVING 筛组");

  // 2. Truncated output mid-second-item salvages the complete first item
  const truncated = '{"items":[[1,"事务","• ACID 原子性与持久性","原子性"],[2,"截断的标题","• 还没写完';
  const r2 = await generateSheet({sources,topics:[],language:"zh",signal:new AbortController().signal,ask:async()=>truncated});
  assert.equal(r2.length,1);
  assert.equal(r2[0].title,"事务");

  // 3. Malformed first response recovers automatically on repair retry
  let calls = 0;
  const r3 = await generateSheet({sources,topics:[],language:"zh",signal:new AbortController().signal,ask:async()=>{
    calls++;
    if (calls === 1) return "抱歉，这是纯文本总结。";
    return JSON.stringify({entries:[{source:2,heading:"隔离级别",points:["• 脏读","• 不可重复读"]}]});
  }});
  assert.equal(calls,2);
  assert.equal(r3.length,1);
  assert.equal(r3[0].page,2);
  assert.equal(r3[0].title,"隔离级别");
});
