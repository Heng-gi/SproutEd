import {WorkStatus} from "./WorkStatus";
import React, {useEffect, useRef, useState} from "react";
import {Check, FileText, Upload} from "lucide-react";
import {useLanguage} from "./language";
import {createImagePreviewUrl} from "./imagePreview";
import {readLearningDocument} from "./exerciseFiles";
import {documentContext, documentFileTypes, documentType, excerpt, isImageDocument} from "./studyContext";
import {uid} from "./data";

export function AttachmentPicker({courses, courseId, documents, attachments, indexing, files, toggle, addFiles, storeOriginals, close}) {
  const {t, display} = useLanguage();
  const [scope, setScope] = useState(courseId || courses[0]?.id || "");
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const input = useRef(null);
  const job = useRef(null);
  useEffect(() => () => job.current?.abort(), []);
  async function readFiles(selected) {
    if (!selected.length) return;
    if (selected.length + attachments.length > 4) {
      setError(t("Up to four documents can be attached to a message."));
      return;
    }
    const controller = new AbortController();
    job.current = controller;
    setReading({done:0,total:selected.length});
    setError("");
    try {
      const result = [];
      for (const file of selected) {
        const isImg = isImageDocument(documentType(file.name));
        const previewUrl = isImg ? await createImagePreviewUrl(file) : null;
        if (isImg && !previewUrl) {
          if (!controller.signal.aborted) setError(t("Could not process the image. Try a smaller PNG or JPEG."));
          return;
        }
        let text = "";
        try {
          text = await readLearningDocument(file, AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]));
        } catch (err) {
          if (controller.signal.aborted) throw err;
          if (!isImg) throw err;
          text = `[Attached image: ${file.name} (no readable text recognized via OCR)]`;
        }
        result.push({id:uid(), name:file.name, text:excerpt(text, 32000), ...(previewUrl && {previewUrl, isImage:true})});
        setReading({done:result.length,total:selected.length});
      }
      if (storeOriginals) {
        const ids=await storeOriginals(selected,result,scope,controller.signal);
        if (!controller.signal.aborted) addFiles(ids.map((id,i)=>result[i].isImage ? {...result[i],id,course:scope} : id));
      } else if (!controller.signal.aborted) addFiles(result);
    } catch (error) {
      if (!controller.signal.aborted) setError(t(error.message || "Could not read this selection. Try a readable document."));
    } finally {
      if (!controller.signal.aborted) setReading(false);
    }
  }
  const library = documents.filter(item => item.course === scope);
  return <>
    <div className="attachment-picker-head">
      <button className="btn" disabled={!!reading || attachments.length >= 4 || (storeOriginals && !scope)} onClick={() => input.current.click()}>
        <Upload size={16}/>{t("Attach local files")}
      </button>
      <span>{t("{count} of 4 attached", {count:attachments.length})}</span>
      <input ref={input} type="file" hidden multiple accept={documentFileTypes} onChange={e => {
        const selected = Array.from(e.target.files);
        e.target.value = "";
        void readFiles(selected);
      }} />
    </div>
    <p className="attachment-hint">{reading ? <WorkStatus>{t("Read {done}/{total} files",reading)}</WorkStatus> : error || t(storeOriginals ? "Uploads are saved under Uncategorized in the selected course." : "Local files stay with this conversation.")}</p>
    <label className="attachment-course">{t("Course documents")}
      <select disabled={!!reading} value={scope} onChange={e => setScope(e.target.value)}>
        {courses.map(course => <option key={course.id} value={course.id}>{display(course, "name")}</option>)}
      </select>
    </label>
    <div className="menu-list attachment-picker">
      {library.map(record => {
        const active = attachments.some(entry=>(entry?.id || entry)===record.id);
        const available = documentContext(record) || indexing[record.id] || files[record.id];
        return <button key={record.id} type="button" aria-pressed={active}
          disabled={!!reading || (!active && (!available || attachments.length >= 4))} onClick={() => toggle(record, active)}>
          <FileText size={16}/><span>{record.name}{!available && <small>{t("No readable document text is available.")}</small>}</span>
          {active && <Check size={15}/>}
        </button>;
      })}
      {!library.length && <p className="muted">{t("No documents in this course.")}</p>}
    </div>
    <div className="highlight-actions"><button className="btn primary" disabled={!!reading} onClick={close}>{t("Done")}</button></div>
  </>;
}
