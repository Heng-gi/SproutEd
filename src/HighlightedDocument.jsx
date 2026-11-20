import React from 'react';
import { resolveHighlights, highlightSegments } from './highlights';
import {useLanguage} from './language';

function plainText(children) {
  return React.Children.toArray(children).map(child => {
    if (typeof child === 'string' || typeof child === 'number') return String(child);
    return React.isValidElement(child) ? plainText(child.props.children) : '';
  }).join('');
}

export function HighlightedDocument({ as: Element = 'article', children, highlights, choicesById, onOpenHighlight, ...props }) {
  const {t} = useLanguage();
  const ranges = resolveHighlights(plainText(children), highlights);
  let offset = 0;
  function render(nodes) {
    return React.Children.map(nodes, node => {
      if (typeof node === 'string' || typeof node === 'number') {
        const text = String(node), start = offset, end = start + text.length;
        offset = end;
        return highlightSegments(text, start, ranges, choicesById).map((part, i) => part.ids.length
          ? <mark key={i} tabIndex={0} aria-haspopup="dialog" data-highlight-id={part.ids[0]}
              data-highlight-ids={JSON.stringify(part.ids)} data-annotation={part.annotation} aria-label={part.annotation ? t("Passage with a note") + " · " + part.text : undefined}
              onClick={() => { if (!window.getSelection()?.toString().trim()) onOpenHighlight(part.ids); }}
              onKeyDown={(e) => {if (e.target === e.currentTarget && ["Enter", " "].includes(e.key)) {e.preventDefault(); onOpenHighlight(part.ids);}}}>
              {part.text}{part.count && <i className="highlight-count-anchor">
                <button type="button" className="highlight-count" data-count={part.count} aria-haspopup="dialog"
                  aria-label={t("View {count} highlights", {count: part.count})}
                  onClick={(e) => {e.stopPropagation(); onOpenHighlight(part.ids);}} />
              </i>}</mark>
          : part.text);
      }
      return React.isValidElement(node) && node.props.children !== undefined
        ? React.cloneElement(node, {}, render(node.props.children)) : node;
    });
  }
  return <Element {...props}>{render(children)}</Element>;
}
