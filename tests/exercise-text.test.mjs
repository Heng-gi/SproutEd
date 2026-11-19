import test from "node:test";
import assert from "node:assert/strict";
import {organizeExerciseText, parseExerciseText} from "../src/exerciseText.js";

test("a numbered worksheet retains its context, answer, and decimal values", () => {
  const input = "Read the example first.\r\n1. What does 1.5 mean?\r\n\r\n参考答案：A decimal.\r\n2、How do you round it?";
  assert.deepEqual(parseExerciseText(organizeExerciseText(input)), [
    {prompt:"Read the example first.\n1. What does 1.5 mean?", explanation:"A decimal."},
    {prompt:"2、How do you round it?", explanation:""},
  ]);
});

test("unnumbered manual entries remain separate and accept answer keys", () => {
  const input = "What is a thread?\nAnswer: A unit of execution.\n\nWhat does a process own?";
  assert.deepEqual(parseExerciseText(organizeExerciseText(input)), [
    {prompt:"What is a thread?", explanation:"A unit of execution."},
    {prompt:"What does a process own?", explanation:""},
  ]);
});
