import assert from "node:assert/strict";
import test from "node:test";
import {sameAnchor, resolveHighlights, highlightSegments, highlightChoicesById, conversationSubtree} from "../src/highlights.js";

test("a shared passage returns both quotes only where their text overlaps", () => {
  const text = "alpha beta gamma";
  const ranges = resolveHighlights(text, [
    {id: "A", text}, {id: "B", text: "beta", start: 6, end: 10},
  ]);
  assert.deepEqual(highlightSegments(text.slice(0, 8), 0, ranges), [
    {text: "alpha ", ids: ["A"]}, {text: "be", ids: ["A", "B"]},
  ]);
  assert.deepEqual(highlightSegments(text.slice(8), 8, ranges), [
    {text: "ta", ids: ["A", "B"], count: 2}, {text: " gamma", ids: ["A"]},
  ]);
});

test("the same selection links to multiple chats without merging separate occurrences", () => {
  const mark = {id: "h", doc: "pdf", page: 1, text: "same", start: 0, chats: ["first"]};
  assert.ok(sameAnchor(mark, {...mark}));
  assert.ok(!sameAnchor(mark, {...mark, start: 5}));
  assert.ok(!sameAnchor(mark, {...mark, page: 2}));
  assert.ok(!sameAnchor({...mark, chat: "A", messageIndex: 0}, {...mark, chat: "A", messageIndex: 1}));
  const chats = [
    {id: "first", messages: [{refs: [{id: "h"}]}]},
    {id: "second", messages: [{refs: [{id: "h"}]}, {refs: [{id: "h"}]}]},
    {id: "discarded", trash: true, messages: [{refs: [{id: "h"}]}]},
  ];
  const choices = highlightChoicesById([mark], chats);
  assert.deepEqual(choices.get("h").map((x) => x.chat.id), ["first", "second"]);
  const ranges = resolveHighlights("same", [mark]);
  assert.equal(highlightSegments("same", 0, ranges, choices)[0].count, 2);
  chats[1].trash = true;
  assert.equal(highlightSegments("same", 0, ranges, highlightChoicesById([mark], chats))[0].count, undefined);
});

test("each contiguous set of choices has one number, even across PDF or HTML text nodes", () => {
  const text = "abcdef";
  const marks = [
    {id: "full", text, chats: ["one", "two"]},
    {id: "middle", text: "cd", chats: ["one"]},
    {id: "last", text: "d"},
  ];
  const ranges = resolveHighlights(text, marks);
  const choices = highlightChoicesById(marks, [{id: "one", messages: []}, {id: "two", messages: []}]);
  const parts = [...text].map((letter, i) => highlightSegments(letter, i, ranges, choices)[0]);
  assert.deepEqual(parts.map((p) => p.count || 0), [0, 2, 3, 4, 0, 2]);
  assert.deepEqual(parts[3].ids, ["full", "middle", "last"]);
  assert.equal(parts.map((p) => p.text).join(""), text);
  assert.deepEqual(choices.get("last"), [{chat: null, mark: marks[2]}]);
  assert.ok(highlightSegments("ab", 0, [{id: "A", start: 0, end: 1}, {id: "B", start: 1, end: 2}])
    .every((p) => p.count === undefined));
});

test("cascade includes direct roots and all descendants once, leaving other branches alone", () => {
  const chats = [
    {id: "root", parent: null}, {id: "child", parent: "root"}, {id: "grandchild", parent: "child"},
    {id: "sibling", parent: "root"}, {id: "unrelated", parent: null},
  ];
  assert.deepEqual([...conversationSubtree(chats, ["child"])].sort(), ["child", "grandchild"]);
  assert.deepEqual([...conversationSubtree(chats, ["root", "child"])].sort(), ["child", "grandchild", "root", "sibling"]);
});
