import PDFDocument from "pdfkit";
import {toBlob} from "pdfkit/output";
import {marksOf} from "./sheetMarks.js";
import {sheetPages} from "./sheetLayout.js";
import {SHEET_COLORS, semanticSpans} from "./sheetSemantics.js";

const margin = 6 * 72 / 25.4;
const {ink, muted, headingBg, warn: warnRed, key: keyBlue, code: codeRose, codeBg, mark: markYellow, exampleBg, exampleInk} = SHEET_COLORS;
const scriptChars = "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾";

// All measurements are PDF points. No viewport, browser zoom or print CSS is involved.
export async function createSheetPdf({title, count, rows, columns, size, highlight, pageLimit = 0}, fonts) {
  const doc = new PDFDocument({size:"A4", layout:"landscape", margin:0, font:null, info:{Title:title}});
  const {width,height} = doc.page;
  const gap = 9;
  const colWidth = (width - 2 * margin - (columns - 1) * gap) / columns;
  const faces = fonts.map((bytes,i)=>{
    const name = "face"+i;
    doc.registerFont(name,bytes).font(name);
    return {name, font:doc._font.font};
  });
  const glyphs = new Map();
  function glyph(char) {
    if (glyphs.has(char)) return glyphs.get(char);
    const special = scriptChars.indexOf(char);
    const text = special < 0 ? char : "0123456789+-=()"[special % 15];
    const scale = special < 0 ? 1 : .72;
    const shift = special < 0 ? 0 : special < 15 ? .17 : -.38;
    const face = faces.find(f=>f.font.hasGlyphForCodePoint(text.codePointAt(0)));
    const advance = face ? face.font.glyphForCodePoint(text.codePointAt(0)).advanceWidth / face.font.unitsPerEm : 1;
    const result = {text, face:face?.name, scale, shift, advance:advance * scale};
    glyphs.set(char,result);
    return result;
  }

  // Keep the original UTF-16 offsets so highlights and semantic colors survive wrapping and page breaks.
  function lines(text, size, max, ranges=[], kind="body", semRanges=[]) {
    const output = [];
    let line, offset = 0, range = 0, semIdx = 0;
    function start() {
      line = {kind, size, runs:[], width:0, height:size * 1.32};
      output.push(line);
    }
    start();
    for (const word of text.match(/\r\n|(?:[A-Za-z0-9_]+|.)[，。；！、？：）】》]*/gsu) || []) {
      if (/^[\r\n]/.test(word)) { start(); offset+=word.length; continue; }
      if (word.length>1 && line.width) {
        const length = [...word].reduce((n,c)=>n+glyph(c).advance*size,0);
        if (length <= max && line.width+length>max) start();
      }
      for (const char of word) {
        while (ranges[range]?.[1] <= offset) range++;
        const marked = ranges[range]?.[0] <= offset;
        while (semRanges[semIdx]?.end <= offset) semIdx++;
        const sem = semRanges[semIdx]?.start <= offset ? semRanges[semIdx].kind : "";
        offset += char.length;
        const g = glyph(char==="\t" ? " " : char);
        const w = g.advance*size;
        if (line.width+w>max && line.width) start();
        const last = line.runs.at(-1);
        if (last && g.face && last.face===g.face && last.shift===g.shift && last.marked===marked && last.sem===sem) {
          last.text += g.text;
          last.width += w;
        } else line.runs.push({...g,marked,sem,width:w});
        line.width += w;
      }
    }
    return output;
  }

  function draw(line,x,y,color=ink,bold=false) {
    const {size} = line;
    for (const run of line.runs) {
      if (run.marked) doc.rect(x,y+.09*size,run.width,1.28*size).fill(markYellow);
      else if (run.sem === "code") doc.roundedRect(x-.5,y+.12*size,run.width+1,1.18*size,2).fill(codeBg);
      const runColor = run.sem === "warn" ? warnRed
        : run.sem === "key" ? keyBlue
        : run.sem === "code" ? codeRose
        : color;
      const runBold = bold || run.sem === "warn" || run.sem === "key";
      if (run.face) {
        doc.font(run.face).fontSize(size*run.scale).fillColor(runColor);
        if (runBold) doc.strokeColor(runColor).lineWidth(size*.026);
        doc.text(run.text,x,y+(1.08+run.shift)*size,{baseline:"alphabetic",lineBreak:false,fill:true,stroke:runBold,features:{kern:false,liga:false}});
      } else {
        // Preserve uncommon characters outside the bundled font subsets with the system font.
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 96;
        const ctx = canvas.getContext("2d");
        ctx.font = '76px sans-serif';
        ctx.fillStyle = runColor;
        ctx.fillText(run.text,0,77,80);
        doc.image(canvas.toDataURL(),x,y+.08*size,{width:size*1.2,height:size*1.2});
      }
      x += run.width;
    }
  }

  function layout(body) {
    const label = lines(count,body*.9,width/3)[0];
    const heading = lines(title,body*1.42,width-2*margin-label.width-14);
    const headingHeight = Math.ceil(heading.length*heading[0].height+8);
    const available = Math.floor(height-2*margin);
    const parts = [];
    rows.forEach((row,i)=>{
      const marks = highlight ? marksOf(row) : {};
      const number = lines(String(i+1).padStart(2,"0"),body*.94,colWidth)[0];
      const indent = number.width + body*.5;
      const head = lines(row.title,body*1.1,colWidth-indent,marks.title,"title");
      head[0].number = number;
      for (const line of head) line.indent = indent;
      head.at(-1).height += body*.3;
      const content = [...head,...lines(row.text,body,colWidth,marks.text,"body",semanticSpans(row.text,"text"))];
      if (row.example) {
        content.at(-1).height += body*.5;
        content.push(...lines(row.example,body*.93,colWidth-1.2*body,marks.example,"code"));
      }
      // Only split an entry that cannot fit a whole column, and only between lines.
      let part = {height:body*.55,lines:[]};
      for (const line of content) {
        if (part.height+line.height>available-headingHeight && part.lines.length) {
          parts.push(part);
          part = {height:body*.55,lines:[]};
        }
        part.lines.push(line);
        part.height+=line.height;
      }
      parts.push(part);
    });

    // Hundredths of a point keep the column balancer integral even for very dense sheets.
    const pages = sheetPages(parts.map(p=>Math.ceil(p.height*100)),columns,available*100,headingHeight*100);
    return {pages,parts,heading,headingHeight,label,body};
  }

  let upper = {Small:7.5, Medium:9, Large:11}[size] || 7.5;
  let fit = layout(upper);
  const limit = Number.isInteger(pageLimit) && pageLimit > 0 ? pageLimit : 0;
  if (limit > 0 && fit.pages.length > limit) {
    let lower = upper;
    do {
      upper = lower;
      lower /= 2;
      fit = layout(lower);
    } while (fit.pages.length > limit && lower > 2);
    for (let i = 0; i < 8; i++) {
      const middle = (lower + upper) / 2;
      const candidate = layout(middle);
      if (candidate.pages.length <= limit) { lower = middle; fit = candidate; }
      else upper = middle;
    }
  }
  const {pages, parts, heading, headingHeight, label, body} = fit;
  pages.forEach((groups, pageIndex) => {
    if (pageIndex > 0) doc.addPage({size:"A4", layout:"landscape", margin:0});
    let top = margin;
    if (pageIndex === 0) {
      draw(label, width - margin - label.width, top + body * .35, "#555555");
      for (const line of heading) { draw(line, margin, top, ink, true); top += line.height; }
      doc.rect(margin, top + 2, width - 2 * margin, 1.3).fill(ink);
      top = margin + headingHeight;
    }
    const bottom = top + Math.max(...groups.map(group => group.reduce((sum, j) => sum + parts[j].height, 0)));
    groups.forEach((indices, col) => {
      const x = margin + col * (colWidth + gap);
      if (col) doc.rect(x - gap / 2, top, .6, bottom - top).fill("#dddddd");
      let y = top;
      for (const j of indices) {
        for (const line of parts[j].lines) {
          const isTitle = line.kind === "title";
          const code = line.kind === "code";
          if (isTitle) doc.roundedRect(x, y - body * .05, colWidth, line.height * .92, 2.5).fill(headingBg);
          if (line.number) draw(line.number, x + body * .25, y + body * .12, muted, true);
          if (code) doc.rect(x, y, colWidth, line.height + .1).fill(exampleBg);
          draw(line, x + (code ? body * .6 : isTitle ? (line.indent || 0) + body * .25 : line.indent || 0), y, code ? exampleInk : ink, isTitle);
          y += line.height;
        }
        y += body * .55;
      }
    });
    if (pages.length > 1) {
      const pageNum = lines(`${pageIndex + 1} / ${pages.length}`, Math.max(6.5, body * .85), 80)[0];
      draw(pageNum, width - margin - pageNum.width, height - margin + 2, muted);
    }
  });
  const result = toBlob(doc);
  doc.end();
  return result;
}
