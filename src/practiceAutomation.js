const normalize = value => value.normalize("NFKC").toLowerCase().replace(/[\s，。！？、；：“”]/gu, "");

function shingles(text) {
  const values = new Set();
  for (let i = 0; i < text.length - 2; i++) values.add(text.slice(i, i + 3));
  return values;
}

export function uniqueExerciseDrafts(drafts, existing = []) {
  const seen = existing.map(row => normalize(row.prompt)).filter(Boolean);
  return drafts.filter(row => {
    const text = normalize(row.prompt);
    if (!text || seen.includes(text)) return false;
    if (text.length >= 30) {
      const parts = shingles(text);
      if (seen.some(old => {
        if (Math.abs(old.length - text.length) > text.length * 0.12) return false;
        // A changed numeric value can make this a valid variant.
        if ((old.match(/\d+/g) || []).join() !== (text.match(/\d+/g) || []).join()) return false;
        const other = shingles(old);
        let common = 0;
        for (const part of parts) if (other.has(part)) common++;
        return common / (parts.size + other.size - common) >= 0.92;
      })) return false;
    }
    seen.push(text);
    return true;
  });
}

export function pageIndex(pages, budget = Infinity) {
  let text = "";
  const starts = [];
  for (const [index, content] of pages.entries()) {
    if (text.length >= budget) break;
    if (!content) continue;
    const available = budget - text.length;
    const slice = (content + "\n\n").slice(0, available).replace(/[\uD800-\uDBFF]$/, "");
    if (!slice) break;
    starts.push({page:index + 1, start:text.length});
    text += slice;
  }
  return {text, pageStarts:starts};
}

export function structureImportedQuestion(row) {
  const lines = row.prompt.split("\n");
  const option = /^\s*([A-F])[.、):：]\s*(\S.*)$/i;
  const first = lines.findIndex(line => option.test(line.normalize("NFKC")));
  if (first < 1) return row;
  const labels = "ABCDEF";
  const choices = lines.slice(first).filter(line => line.trim()).map(line => line.normalize("NFKC").match(option));
  if (choices.length < 2 || choices.length > labels.length ||
    choices.some((match, index) => match?.[1].toUpperCase() !== labels[index])) return row;
  const answer = row.explanation.normalize("NFKC").trim()
    .match(/^(?:(?:答案|参考答案|answer)\s*[:：]\s*)?([A-F])(?=$|[\s.,、:：。)])/i);
  if (!answer) return row;
  // A second choice can be a multiple-answer key; keep the original question for review.
  if (/^\s*(?:[,、/和及]|or|and)\s*[A-F](?![a-z0-9])/i.test(row.explanation.normalize("NFKC").trim().slice(answer[0].length))) return row;
  const options = choices.map(match => match[2].trim());
  const correct = labels.indexOf(answer[1].toUpperCase());
  if (correct >= options.length || new Set(options).size !== options.length) return row;
  return {...row, prompt:lines.slice(0, first).join("\n").trim(), options, answer:correct};
}

export function parseGeneratedExercises(reply, count, kind) {
  const data = typeof reply === "string" ? JSON.parse(reply.trim().replace(/^```(?:json)?\s*|\s*```$/gi, "")) : reply;
  if (!Array.isArray(data)) throw new Error("The model did not return a question list.");
  return data.slice(0, count).flatMap(row => {
    const prompt = typeof row?.prompt === "string" ? row.prompt.trim().slice(0, 6000) : "";
    const explanation = typeof row?.answer === "string" ? row.answer.trim().slice(0, 6000) : "";
    if (!prompt || !explanation) return [];
    if (kind !== "Multiple choice") return [{prompt, explanation, answerOrigin:"generated"}];
    const options = Array.isArray(row.options) ? row.options.map(value => typeof value === "string" ? value.trim().slice(0, 600) : "") : [];
    if (options.length !== 4 || options.some(value => !value) || new Set(options).size !== 4 ||
      !Number.isInteger(row.correctIndex) || row.correctIndex < 0 || row.correctIndex >= options.length) return [];
    return [{prompt, explanation, options, answer:row.correctIndex, answerOrigin:"generated"}];
  });
}
