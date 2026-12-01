import React, {useState} from "react";
import ReactMarkdown from "react-markdown";
import {Check, Copy} from "lucide-react";
import {useLanguage} from "./language";
import {markMessage, messageRehype, messageRemark, normalizeMathDelimiters} from "./messageMarkdownPipeline.js";

function CodeBlock({node, children}) {
  const {t} = useLanguage();
  const [copied, setCopied] = useState(false);
  const code = node.children.find(child => child.tagName === "code");
  const language = code?.properties.className?.find(name => name.startsWith("language-"))?.slice(9);
  function textOf(item) {
    return item.type === "text" ? item.value : (item.children || []).map(textOf).join("");
  }
  return <div className="message-code">
    <div className="message-code-bar" data-language={language || "Text"}>
      <button type="button" className="icon-btn" aria-label={t(copied ? "Copied" : "Copy code")}
        title={t(copied ? "Copied" : "Copy code")} onClick={async event => {
          try {
            await navigator.clipboard.writeText(textOf(code || node).replace(/\n$/, ""));
            setCopied(true);
          } catch {
            setCopied(false);
          }
        }}>{copied ? <Check size={16}/> : <Copy size={16}/>}</button>
    </div>
    <pre tabIndex={0}>{children}</pre>
  </div>;
}

export function MessageMarkdown({text, highlights, choicesById, onOpenHighlight, onMouseUp, onKeyUp, preserveLineBreaks}) {
  const {t} = useLanguage();
  return <div className="message-body message-markdown" data-line-breaks={preserveLineBreaks || undefined} onMouseUp={onMouseUp} onKeyUp={onKeyUp}>
    <ReactMarkdown skipHtml remarkPlugins={messageRemark} rehypePlugins={[...messageRehype, [markMessage, {highlights, choicesById, source:text}]]}
      components={{
        pre:CodeBlock,
        table:({node, ...props}) => <div className="message-table" tabIndex={0} role="region" aria-label={t("Message table")}><table {...props}/></div>,
        a:({node, ...props}) => <a {...props} target="_blank" rel="noopener noreferrer"/>,
        mark:({children, ...props}) => {
          const ids = JSON.parse(props["data-highlight-ids"]);
          const count = props["data-highlight-count"];
          return <mark tabIndex={0} aria-haspopup="dialog" data-highlight-ids={JSON.stringify(ids)}
            data-highlight-id={ids[0]} data-annotation={props["data-annotation"]}
            onClick={event => {
              if (window.getSelection()?.toString().trim()) return;
              event.preventDefault();
              onOpenHighlight(ids);
            }}
            onKeyDown={event => {
              if (event.target === event.currentTarget && ["Enter", " "].includes(event.key)) {
                event.preventDefault();
                onOpenHighlight(ids);
              }
            }}>
            {children}{count && <i className="highlight-count-anchor"><button type="button" className="highlight-count"
              data-count={count} aria-haspopup="dialog" aria-label={t("View {count} highlights", {count})}
              onClick={event => {event.preventDefault(); event.stopPropagation(); onOpenHighlight(ids);}}/></i>}
          </mark>;
        },
      }}>{normalizeMathDelimiters(text)}</ReactMarkdown>
  </div>;
}
