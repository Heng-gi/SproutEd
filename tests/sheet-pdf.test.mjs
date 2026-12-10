import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {getDocument} from "pdfjs-dist/legacy/build/pdf.mjs";
import {courseSheet} from "../src/sheetContent.js";
import {focusCandidates} from "../src/sheetFocus.js";
import {createSheetPdf} from "../src/sheetPdf.js";

const fonts = [
  "@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-400-normal.woff",
  "pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf",
  "@fontsource/noto-sans-sc/files/noto-sans-sc-90-400-normal.woff",
].map(name=>new Uint8Array(readFileSync(new URL("../node_modules/"+name,import.meta.url))));
const sample = courseSheet({id:"database",name:"Database Systems · Example"});

test("selected points start on separate lines and the second point keeps its highlight",async()=>{
  const row={title:"数据库设计",text:"• 定义应用环境\n• 其他内容\n• 基本规律",highlight:"基本规律"};
  const [{row:focused}]=focusCandidates([row]);
  assert.equal(focused.text,"• 定义应用环境\n• 基本规律");
  const [[start,end]]=focused.marks.text;
  assert.equal(focused.text.slice(start,end),"基本规律");
  const [items]=await readPages(4,[focused],"Small",1);
  const first=items.find(item=>item.str.includes("定义应用环境"));
  const second=items.find(item=>item.str.includes("基本规律"));
  assert.ok(first && second && first.transform[5]>second.transform[5]);
});

async function readPages(columns,rows,size=sample.size,pageLimit=0,settings={}) {
  const pdf = await createSheetPdf({...sample,size,columns,rows,pageLimit,...settings,title:"数据库系统",count:rows.length+" 个知识点"}, fonts);
  assert.equal(pdf.type,"application/pdf");
  const task = getDocument({data:new Uint8Array(await pdf.arrayBuffer())});
  try {
    const doc = await task.promise;
    const pages = [];
    for (let n=1;n<=doc.numPages;n++) {
      const page = await doc.getPage(n);
      const {width,height} = page.getViewport({scale:1});
      assert.ok(Math.abs(width-842)<1 && Math.abs(height-595)<1);
      const {items} = await page.getTextContent();
      pages.push(items);
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

test("PDF preview contains real selectable Chinese and the requested number of columns",async()=>{
  for (const count of [1,2,3,4,5,6]) {
    const pages = await readPages(count,sample.rows.slice(0,9));
    assert.equal(pages.length,1);
    const labels = pages[0].filter(item=>/^0[1-9]$/.test(item.str));
    assert.equal(labels.length,9);
    assert.equal(new Set(labels.map(item=>item.transform[4])).size,count);
    const text = pages[0].map(item=>item.str).join("");
    for (const row of sample.rows.slice(0,9)) assert.ok(text.includes(row.title));
    assert.ok(text.includes("→") && text.includes("∩") && text.includes("COUNT(*)"));
  }
});

test("the exported PDF uses the selected point size, millimetre margins and line spacing",async()=>{
  const rows=[{title:"Title",text:"first line\nsecond line"}];
  for (const [fontSizePt,marginMm,lineSpacing] of [[6,4,1.1],[9.5,10,1.6],[14,20,2]]) {
    const [items]=await readPages(4,rows,"Small",1,{fontSizePt,marginMm,lineSpacing});
    const first=items.find(i=>i.str==="first line");
    const second=items.find(i=>i.str==="second line");
    assert.ok(Math.abs(first.transform[0]-fontSizePt)<0.001);
    assert.ok(Math.abs(first.transform[4]-marginMm*72/25.4)<0.001);
    assert.ok(Math.abs(first.transform[5]-second.transform[5]-fontSizePt*lineSpacing)<0.001);
  }
});

test("PDF keeps user text size across multiple pages by default and honors an explicit page limit",async()=>{
  const rows = Array.from({length:120},(_,i)=>sample.rows[i%9]);
  // Default pageLimit=0 paginates naturally at the user's chosen text size without shrinking to 1 page.
  const natural = await readPages(4,rows,"Medium",0);
  assert.ok(natural.length > 1);
  assert.deepEqual(natural.flat().map(i=>i.str).filter(s=>/^\d{2,3}$/.test(s)),
    rows.map((_,i)=>String(i+1).padStart(2,"0")));
  // Repeated topics leave room for full explanations on a bounded sheet.
  const onePage = await readPages(4,rows,"Small",1);
  assert.equal(onePage.length,1);
  assert.deepEqual(onePage.flat().map(i=>i.str).filter(s=>/^\d{2}$/.test(s)),
    sample.rows.slice(0,9).map((_,i)=>String(i+1).padStart(2,"0")));
  // Explicit pageLimit=2 fits within 2 pages.
  const twoPages = await readPages(4,rows,"Medium",2);
  assert.ok(twoPages.length <= 2);
  const long = await readPages(2,[{title:"分页",text:"长段落".repeat(1200)+"最后一行"}],"Large",1);
  assert.equal(long.length,1);
  assert.ok(long.at(-1).map(i=>i.str).join("").includes("长段落"));
});

test("an overflowing 264-topic sheet selects across sources at the chosen font, including edits and weak topics",async()=>{
  const rows=Array.from({length:264},(_,i)=>({id:String(i),docId:"doc"+(i%13),title:"规则"+i,
    text:"• 定义"+i+"："+("实体约束依赖于候选键。").repeat(7)+"\n• 易错：检查操作必须保留条件"+i+"。\n• 示例："+("操作依据题干。").repeat(5)}));
  rows[260].manual=true;
  const before=JSON.stringify(rows);
  let stats;
  const file=await createSheetPdf({...sample,title:"数据库",count:"264",rows,pageLimit:1,weakIds:["263"]},fonts,s=>stats=s);
  assert.ok(stats.included>=13 && stats.included<264);
  assert.equal(stats.pages,1);
  assert.equal(stats.editPages.length,1);
  assert.equal(stats.entryIds.length,stats.included);
  const byId=new Map(rows.map(row=>[row.id,row]));
  assert.deepEqual(stats.editPages[0].map(part=>part.id),stats.entryIds);
  for (const part of stats.editPages[0]) {
    const source=byId.get(part.id);
    for (const line of part.lines) {
      assert.equal(source[line.field].slice(line.offset,line.offset+line.text.length),line.text);
      assert.ok(line.x>=part.x && line.y>=part.y && line.y<=part.y+part.height);
    }
  }
  const task=getDocument({data:new Uint8Array(await file.arrayBuffer())});
  try {
    const doc=await task.promise;
    assert.equal(doc.numPages,1);
    const page=await doc.getPage(1);
    const {items}=await page.getTextContent();
    const text=items.map(item=>item.str).join("");
    for (const idx of [260,263]) assert.ok(text.includes("规则"+idx));
    assert.ok(items.some(i=>i.str.includes("实体约束") && Math.abs(i.transform[0]-7.5)<0.01));
    assert.equal(JSON.stringify(rows),before);
  } finally {await task.destroy();}
});
