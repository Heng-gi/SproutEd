import test from "node:test";
import assert from "node:assert/strict";
import {extractExercises} from "../src/exerciseAI.js";
import {supportedDocument} from "../src/studyContext.js";

const filler = "Table row\n".repeat(1200);
const answer = (number, answer) => ({number, answer});

test("exercise extraction pairs separated answer keys and preserves original question pages", async () => {
  const pages = ["1. Explain the diagram.\n" + filler, "2. Compare the rows.\n" + filler, "Answers: 1. First key; 2. Second key\n" + filler];
  const calls = [];
  const items = await extractExercises(pages, async messages => {
    const source = JSON.parse(messages[1].content);
    const page = source[0].page;
    calls.push(page);
    const questions = page === 3 ? [{prompt:"Wrong source page", page:99}] :
      [{number:String(page), prompt:page === 1 ? "Explain the diagram." : "Compare the rows.", page}];
    return JSON.stringify({questions, unmatchedAnswers:page === 3 ? [answer("１", "First key"), answer("2", "Second key")] : []});
  }, new AbortController().signal, () => {});
  assert.deepEqual(calls, [1, 2, 3]);
  assert.deepEqual(items, [
    {prompt:"Explain the diagram.", sourcePage:1, explanation:"First key"},
    {prompt:"Compare the rows.", sourcePage:2, explanation:"Second key"},
  ]);
});

test("common exercise formats are accepted without treating unsupported files as images", () => {
  for (const extension of ["PDF", "PPT", "PPTX", "DOC", "DOCX", "TXT", "md", "markdown", "JPG", "JPEG", "PNG"])
    assert.equal(supportedDocument("fixture." + extension), true, extension);
  assert.equal(supportedDocument("fixture.svg"), false);
  assert.equal(supportedDocument("pptx"), false);
});
