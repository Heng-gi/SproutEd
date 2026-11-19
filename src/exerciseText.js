// Keep hand-entered paragraphs, and split extracted worksheets on numbered questions.
const questionStart = /^(?:#{1,6}\s*)?(?:第\s*\d+\s*题|[一二三四五六七八九十]+[、．.]|\d+[、)）]|\d+[.．](?!\d)|[（(]\d+[)）]|(?:Question|Q)\s*\d+\b)/i;
const answerStart = /^\s*(?:参考答案|答案|Answer(?: key)?)\s*[:：]\s*/im;

export function organizeExerciseText(text) {
  const lines = text.replace(/\r\n?/g, "\n").trim().split("\n");
  const questions = [];
  let current = [];
  let numbered = false;
  for (const line of lines) {
    if (questionStart.test(line.trim())) {
      if (numbered) {
        questions.push(current.filter(line => line.trim()).join("\n"));
        current = [];
      }
      numbered = true;
    }
    current.push(line);
  }
  if (!numbered) return lines.join("\n");
  questions.push(current.filter(line => line.trim()).join("\n"));
  return questions.join("\n\n");
}

export function parseExerciseText(text) {
  return text.trim().split(/\n\s*\n/).map(block => block.trim()).filter(Boolean).map(block => {
    const match = answerStart.exec(block);
    if (!match) return {prompt: block, explanation: ""};
    return {
      prompt: block.slice(0, match.index).trim(),
      explanation: block.slice(match.index + match[0].length).trim(),
    };
  });
}
