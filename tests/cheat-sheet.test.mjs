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

test("long materials include different pages and sampled priority topics within the input budget",()=>{
  const long={id:"doc",...pageIndex(Array.from({length:90},(_,i)=>(i===41?"WHERE":"SQL")+"A".repeat(1150)))};
  const {sources,sampled}=sheetSources([long,docs[1]],topics);
  assert.ok(sampled);
  assert.ok(sources.some(item=>item.page===42));
  assert.ok(sources.some(item=>item.page===90));
  assert.ok(sources.some(item=>item.docId===docs[1].id));
  assert.ok(sources.reduce((sum,item)=>sum+item.text.length,0)<=36000);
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

test("only the original example gets nine topics, with no simulated wrong answers or uploads",()=>{
  const state=prepareSeed();
  const course=state.courses[0];
  const sheet=courseSheet(course);
  assert.equal(sheet.rows.length,9);
  assert.equal(sheet.rows.filter(row=>row.example).length,5);
  assert.ok(sheet.rows.every(row=>marksOf(row).text && !row.docId));
  assert.deepEqual(courseSheet({...course,id:"own"}).rows,[]);
  assert.deepEqual(courseSheet({...course,name:"Renamed"}).rows,[]);
  course.cheatSheet={...sheet,rows:[sheet.rows[1],clipping("mine")]};
  assert.equal(courseSheet(course).rows.length,2);
  assert.equal(sampleTopics(course).length,8);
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
