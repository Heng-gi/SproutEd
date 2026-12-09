import {WorkStatus} from "./WorkStatus";
import React, {useEffect, useRef, useState} from "react";
import {ArrowRight, BookOpen, Bookmark, MessagesSquare, NotebookPen, Paperclip, Plus, Sparkles, X} from "lucide-react";
import {CourseBuilder, useCourseBuilder} from "./CourseBuilder";
import {MessageMarkdown} from "./MessageMarkdown";
import {useLanguage} from "./language";
import {uid} from "./uid.js";
import "./styles/home-ask.css";

// Keep the home thread across route changes, separate from course Quick Ask.
export function useHomeSession() {
  const builder=useCourseBuilder();
  const [files,setFiles]=useState([]);
  const [draft,setDraft] = useState("");
  const [messages,setMessages] = useState([]);
  const [pending,setPending] = useState(null);
  const [error,setError] = useState(null);
  const request = useRef(null);
  useEffect(()=>()=>request.current?.abort(),[]);

  async function send(ask,modelId,documents) {
    if (request.current || !draft.trim()) return;
    const controller = new AbortController();
    request.current = controller;
    const question = {id:uid(),role:"user",text:draft.trim(),createdAt:Date.now(),...(documents.length && {documents})};
    setPending(question);
    setError(null);
    try {
      const text = await ask([...messages,question],controller.signal);
      if (controller.signal.aborted) return;
      setMessages([...messages,question,{id:uid(),role:"assistant",text,modelId,createdAt:Date.now()}]);
      setDraft("");
      setFiles([]);
    } catch (err) {
      if (!controller.signal.aborted) setError(err);
    } finally {
      if (request.current === controller) {
        request.current=null;
        setPending(null);
      }
    }
  }
  function reset() {
    setMessages([]);
    setDraft("");
    setFiles([]);
    setError(null);
  }
  return {draft,setDraft,messages,pending,error,send,reset,builder,files,setFiles};
}

export function HomeAsk({session,submit,save,modelLink,notice,docs,openSource,children,studio,attach,records}) {
  const {t}=useLanguage();
  const {draft,setDraft,messages,pending,error,builder}=session;
  const building=builder.tab==="build";
  const exam=builder.state.mode==="exam";
  const planning=building && !!builder.state.preview;
  const log=useRef(null);
  const input=useRef(null);
  const active=!building && (messages.length>0 || !!pending);
  useEffect(()=>{
    if (log.current) {
      const lastQuestion=log.current.querySelectorAll(".quick-message.user");
      if(pending)log.current.scrollTop=log.current.scrollHeight;
      else lastQuestion[lastQuestion.length-1]?.scrollIntoView({block:"nearest"});
    }
    if (!pending && (messages.length || error)) input.current?.focus({preventScroll:true});
  },[messages,pending,error,building]);
  const turns=pending ? [...messages,pending] : messages;
  return <div className={"ask-home"+(active||planning?" in-thread":"")}>
    <div className="ask-column">
      <div className="ask-heading">
        <div className="studio-tabs" role="group" aria-label={t("Home")}>
          <button aria-pressed={building} onClick={()=>builder.setTab("build")}><BookOpen size={17}/>{t("Build a course")}</button>
          <button aria-pressed={!building} onClick={()=>builder.setTab("ask")}><MessagesSquare size={17}/>{t("Instant help")}</button>
        </div>
        {active && !!messages.length && <div className="ask-tools">
          <button className="link" disabled={!!pending} onClick={save}><Bookmark size={16}/>{t("Save to course")}</button>
          <button className="link" disabled={!!pending} onClick={session.reset}><Plus size={16}/>{t("New conversation")}</button>
        </div>}
      </div>
      {!active && !planning && <div className="studio-hero">
        <h1><span className="studio-notebook" aria-hidden="true"><NotebookPen/><Sparkles/></span>
          <span>{t(!building?"Let's work through":exam?"Plan your":"Turn your materials into")}</span>
          <span className="studio-underline">{t(!building?"this question":exam?"exam review":"a course")}</span></h1>
        <p>{t(!building?"Ask a question now and save the conversation to a course later.":
          exam?"Plan each day around the exam, starting with missed questions and key topics.":
          "Organize key concepts by chapter and practice as you go.")}</p>
      </div>}
      {building ? <CourseBuilder builder={builder} {...studio} modelLink={modelLink}/> : <>
      {active && <div ref={log} className="ask-log" role="log" aria-label={t("Quick Ask")}>
        {turns.map(m=><div className={"quick-message "+m.role} key={m.id}>
          {m.role==="user" ? <>{m.documents?.map(doc=><small className="studio-file-name" key={doc.id}><Paperclip size={14}/>{doc.name}</small>)}{m.text}</> :
            <MessageMarkdown text={m.text} citationDocs={docs} onOpenSource={openSource}/>}
        </div>)}
        {pending && <WorkStatus startedAt={pending.createdAt}>{t("Waiting for the model…")}</WorkStatus>}
      </div>}
      <div className="ask-bottom">
        {notice}
        {error && <p role="alert">{t(error.message,error.values)}</p>}
        <form className="ask-box" onSubmit={event=>{event.preventDefault();submit();}}>
          {!!records.length && <div className="studio-files">{records.map((record,i)=>
            <button key={record.id} type="button" disabled={!!pending} aria-label={t("Remove {name}",{name:record.name})}
              onClick={()=>session.setFiles(prev=>prev.filter((_,j)=>i!==j))}>
              <Paperclip size={14}/><span>{record.name}</span><X size={15}/></button>)}</div>}
          <textarea ref={input} rows={active?2:3} maxLength={90000} aria-label={t("Quick question")}
            placeholder={t("Ask a question or paste a passage…")} value={pending?"":draft} disabled={!!pending}
            onChange={event=>setDraft(event.target.value)}
            onKeyDown={event=>{
              if (event.key!=="Enter" || event.shiftKey || event.nativeEvent.isComposing || event.keyCode===229) return;
              event.preventDefault();
              if (!event.repeat) submit();
            }}/>
          <div className="ask-actions">
            <button type="button" className="link" onClick={attach} disabled={!!pending}><Paperclip size={17}/>{t("Attach materials")}</button>
            {modelLink}
            <button type="submit" className="btn primary" aria-label={t("Send message")} disabled={!!pending || !draft.trim()}>
              {t("Send")}<ArrowRight size={17} aria-hidden="true"/>
            </button>
          </div>
        </form>
        {active && <p className="ask-temporary">{t("Temporary chat. Save to a course to keep it in your history.")}</p>}
      </div>
      {!active && !draft && <div className="studio-hint"><button onClick={()=>{setDraft(t("How do WHERE and HAVING differ?"));input.current?.focus();}}>
        {t("How do WHERE and HAVING differ?")}<ArrowRight size={15}/></button></div>}
      </>}
      {!active && !(building && builder.state.preview) && children}
    </div>
  </div>;
}
