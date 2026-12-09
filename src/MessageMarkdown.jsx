import React, {useMemo, useState} from "react";
import ReactMarkdown from "react-markdown";
import {BookOpen, Check, ChevronRight, Copy, FileText} from "lucide-react";
import {useLanguage} from "./language";
import {decorateStudyNote, markMessage, messageRehype, messageRemark, normalizeMathDelimiters} from "./messageMarkdownPipeline.js";
import {extractInlineCitations} from "./citations.js";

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

export function MessageMarkdown({
  text,
  highlights,
  choicesById,
  onOpenHighlight,
  onMouseUp,
  onKeyUp,
  preserveLineBreaks,
  studyStyle,
  citationDocs,
  defaultDocId,
  onOpenSource,
}) {
  const {t} = useLanguage();
  const {renderedText, citations} = useMemo(() => {
    if (!onOpenSource || !citationDocs?.length) {
      return {renderedText: text, citations: []};
    }
    const parsed = extractInlineCitations(text, citationDocs, defaultDocId);
    return {renderedText: parsed.text, citations: parsed.citations};
  }, [text, citationDocs, defaultDocId, onOpenSource]);

  const rehypePlugins = [
    ...messageRehype,
    ...(studyStyle ? [decorateStudyNote] : []),
    [markMessage, {highlights, choicesById, source:renderedText}],
  ];

  return <div className={"message-body message-markdown" + (studyStyle ? " study-note-md" : "")} data-line-breaks={preserveLineBreaks || undefined} onMouseUp={onMouseUp} onKeyUp={onKeyUp}>
    <ReactMarkdown skipHtml remarkPlugins={messageRemark} rehypePlugins={rehypePlugins}
      components={{
        pre:CodeBlock,
        table:({node, ...props}) => <div className="message-table" tabIndex={0} role="region" aria-label={t("Message table")}><table {...props}/></div>,
        a:({node, href, children, ...props}) => {
          if (href && href.startsWith("#ail-cite-") && onOpenSource) {
            const idx = Number(href.slice("#ail-cite-".length));
            const cite = citations[idx];
            if (cite) {
              const tip = `${cite.docName} · ${t("Page {page}", {page: cite.page})}`;
              return <sup className="cite-sup"><button type="button" className="cite-badge" title={tip} aria-label={tip}
                onClick={event => {
                  event.preventDefault();
                  event.stopPropagation();
                  onOpenSource(cite.docId, cite.page);
                }}>{cite.index}</button></sup>;
            }
          }
          return <a {...props} href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
        },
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
      }}>{normalizeMathDelimiters(renderedText)}</ReactMarkdown>
    {citations.length > 0 && onOpenSource && (
      <details className="cite-sources-drawer">
        <summary>
          <BookOpen size={13} aria-hidden="true"/>
          <span>{t("Sources ({count})", {count: citations.length})}</span>
          <ChevronRight size={13} className="cite-sources-chevron" aria-hidden="true"/>
        </summary>
        <div className="cite-sources-list">
          {citations.map(cite => (
            <button key={`${cite.docId}:${cite.page}`} type="button" className="cite-source-chip"
              onClick={() => onOpenSource(cite.docId, cite.page)}>
              <span className="cite-source-num">{cite.index}</span>
              <FileText size={13} aria-hidden="true"/>
              <span className="cite-source-name">{cite.docName}</span>
              <span className="cite-source-page">{t("Page {page}", {page: cite.page})}</span>
            </button>
          ))}
        </div>
      </details>
    )}
  </div>;
}
