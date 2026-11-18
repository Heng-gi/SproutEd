import React from 'react';
import { resolveHighlights } from './highlights';

function plainText(children) {
  return React.Children.toArray(children).map(child => {
    if (typeof child === 'string' || typeof child === 'number') return String(child);
    return React.isValidElement(child) ? plainText(child.props.children) : '';
  }).join('');
}

export function HighlightedDocument({ children, highlights, onOpenHighlight, ...props }) {
  const ranges = resolveHighlights(plainText(children), highlights);
  let offset = 0;
  function render(nodes) {
    return React.Children.map(nodes, node => {
      if (typeof node === 'string' || typeof node === 'number') {
        const text = String(node), start = offset, end = start + text.length;
        offset = end;
        const overlapping = ranges.filter(range => range.start < end && range.end > start);
        if (!overlapping.length) return node;
        const boundaries = [...new Set([start, end, ...overlapping.flatMap(range => [Math.max(start, range.start), Math.min(end, range.end)])])].sort((a,b) => a-b);
        return boundaries.slice(0,-1).map((from,index) => {
          const to = boundaries[index+1], value = text.slice(from-start,to-start);
          const active = overlapping.filter(range => range.start < to && range.end > from);
          return active.length ? <mark key={from} data-highlight-id={active.at(-1).id}
            onClick={() => { if (!window.getSelection()?.toString().trim()) onOpenHighlight(active.at(-1).id); }}>{value}</mark> : value;
        });
      }
      return React.isValidElement(node) && node.props.children !== undefined
        ? React.cloneElement(node, {}, render(node.props.children)) : node;
    });
  }
  return <article {...props}>{render(children)}</article>;
}
