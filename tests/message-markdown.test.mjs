import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import ReactMarkdown from "react-markdown";
import {renderToStaticMarkup} from "react-dom/server";
import {decorateStudyNote, markMessage, messageRehype, messageRemark, normalizeMathDelimiters} from "../src/messageMarkdownPipeline.js";

function render(source, options = {}) {
  return renderToStaticMarkup(React.createElement(ReactMarkdown, {skipHtml:true, remarkPlugins:messageRemark,
    rehypePlugins:[...messageRehype, [markMessage, {...options, source}]]}, normalizeMathDelimiters(source)));
}

test("assistant Markdown supports tables, highlighted code, formatting and formulas without loading raw HTML", () => {
  const source = [
    "## SQL", "> **复习** `INDEX`", "1. Item", "1. Next", "| a | b |\n| --- | --- |\n| 1 | 2 |",
    "```sql\nSELECT id FROM t;\n```", String.raw`A formula \(x^2\).`, "$$\nx^2\n$$",
    "[safe](https://example.com) [bad](javascript:alert%281%29) <script>hidden</script>",
    "![Diagram](https://example.com/image)",
  ].join("\n\n");
  const html = render(source);
  for (const expected of ["<h2>SQL</h2>", "<blockquote>", "<strong>复习</strong>", "<code>INDEX</code>",
    "<ol>", "<table>", 'class="hljs-keyword">SELECT', "<math", 'display="block"', "https://example.com", "Diagram"]) {
    assert.ok(html.includes(expected), expected);
  }
  assert.doesNotMatch(html, /javascript:|<script|<img/);
  const code = "```\n\\(x\\)\n```";
  assert.equal(normalizeMathDelimiters(code), code);
});

test("legacy anchors on a repeated phrase still mark the correct emphasis and new rendered anchors survive markup", () => {
  const source = "重复。\n\n**重复** 和 `索引`。";
  const old = {id:"old", text:"**重复**", start:3, end:9};
  const fresh = {id:"new", text:"索引", renderedAnchor:true};
  const html = render(source, {highlights:[old, fresh]});
  assert.match(html, /<p>重复。<\/p>/);
  assert.match(html, /<strong><mark[^>]*old[^>]*>重复<\/mark><\/strong>/);
  assert.match(html, /<code><mark[^>]*new[^>]*>索引<\/mark><\/code>/);
});

test("study note decorator styles yellow takeaways, red warnings, and code identifiers", () => {
  const source = "## 架构\n\n- 易错：开启分页后，==CR3 中存放的是物理地址==，加载于 0x7c00。";
  const html = renderToStaticMarkup(React.createElement(ReactMarkdown, {
    skipHtml:true,
    remarkPlugins:messageRemark,
    rehypePlugins:[...messageRehype, decorateStudyNote, [markMessage, {source}]],
  }, normalizeMathDelimiters(source)));
  assert.match(html, /<span class="study-warn">易错：<\/span>/);
  assert.match(html, /<span class="study-hl">CR3 中存放的是物理地址<\/span>/);
  assert.match(html, /<code class="study-auto-code">0x7c00<\/code>/);
});
