import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {getDocument} from "pdfjs-dist/legacy/build/pdf.mjs";
import {courseSheet} from "../src/sheetContent.js";
import {createSheetPdf} from "../src/sheetPdf.js";

const fonts = [
  "@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-400-normal.woff",
  "pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf",
  "@fontsource/noto-sans-sc/files/noto-sans-sc-90-400-normal.woff",
].map(name=>new Uint8Array(readFileSync(new URL("../node_modules/"+name,import.meta.url))));
const sample = courseSheet({id:"database",name:"Database Systems · Example"});

async function readPages(columns,rows,size=sample.size,pageLimit=0) {
  const pdf = await createSheetPdf({...sample,size,columns,rows,pageLimit,title:"数据库系统",count:rows.length+" 个知识点"}, fonts);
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
  for (const count of [2,3,4]) {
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

test("PDF keeps user text size across multiple pages by default and honors an explicit page limit",async()=>{
  const rows = Array.from({length:120},(_,i)=>sample.rows[i%9]);
  // Default pageLimit=0 paginates naturally at the user's chosen text size without shrinking to 1 page.
  const natural = await readPages(4,rows,"Medium",0);
  assert.ok(natural.length > 1);
  assert.deepEqual(natural.flat().map(i=>i.str).filter(s=>/^\d{2,3}$/.test(s)),
    rows.map((_,i)=>String(i+1).padStart(2,"0")));
  // Explicit pageLimit=1 still fits within a single page when requested.
  const onePage = await readPages(4,rows,"Small",1);
  assert.equal(onePage.length,1);
  assert.deepEqual(onePage.flat().map(i=>i.str).filter(s=>/^\d{2,3}$/.test(s)),
    rows.map((_,i)=>String(i+1).padStart(2,"0")));
  // Explicit pageLimit=2 fits within 2 pages.
  const twoPages = await readPages(4,rows,"Medium",2);
  assert.ok(twoPages.length <= 2);
  const long = await readPages(2,[{title:"分页",text:"长段落".repeat(1200)+"最后一行"}],"Large",1);
  assert.equal(long.length,1);
  assert.ok(long.at(-1).map(i=>i.str).join("").includes("最后一行"));
});
