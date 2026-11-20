import React, {useState} from "react";
import {ChevronRight} from "lucide-react";
import {useLanguage} from "./language";

export function HighlightDetails({marks, choicesById, onOpenChat, onQuote, onBranch, onRemove, onEditNote}) {
  const {t, display} = useLanguage();
  const [selectedId, choose] = useState(marks.length === 1 ? marks[0].id : "");
  const selected = marks.find((mark) => mark.id === selectedId);
  const choices = marks.flatMap((mark) => choicesById.get(mark.id));
  const hasChats = choices.some((choice) => choice.chat);
  const highlighted = selected && (selected.manual !== false || choicesById.get(selected.id)?.some(choice => choice.chat));

  return <>
    {hasChats ? <div className="citation-list">
      {choices.map(({chat, mark}) => <button type="button" key={JSON.stringify([mark.id, chat?.id])}
        onClick={() => chat ? onOpenChat(chat, mark) : choose(mark.id)}>
        <span><strong>{chat ? display(chat, "title") : t(mark.note ? "Passage with a note" : "Highlight without a conversation")}</strong>
          <span className="cited-passage">{mark.text}</span>
        </span>
        <ChevronRight size={17} aria-hidden="true" />
      </button>)}
    </div> : null}
    {marks.length > 1 ? <fieldset className="passage-choices">
      <legend>{t("Choose a passage to quote or change")}</legend>
      {marks.map((part) => <label key={part.id}>
        <input type="radio" name="highlight-passage" checked={part.id === selectedId} onChange={() => choose(part.id)} />
        <span>{part.text}</span>
      </label>)}
    </fieldset> : !hasChats && selected && <blockquote>{selected.text}</blockquote>}
    {selected?.note && <div className="annotation-note"><strong>{t("Note")}</strong><p>{selected.note}</p></div>}
    {selected && <div className="highlight-actions">
      <button className="btn" onClick={() => onEditNote(selected)}>{t(selected.note ? "Edit note" : "Add note")}</button>
      <button className="btn" onClick={() => onQuote(selected)}>{t("Quote")}</button>
      <button className="btn" onClick={() => onBranch(selected)}>{t("New follow-up")}</button>
      {highlighted && <button className="btn" onClick={() => onRemove(selected)}>{t("Remove highlight")}</button>}
    </div>}
  </>;
}
