import React, {useEffect, useRef, useState} from "react";
import {ArrowLeft, ArrowRight, ArrowUpRight, Check, Paperclip, Plus, Presentation, X, Zap} from "lucide-react";
import {useLanguage} from "./language";
import {documentFileTypes, supportedDocument} from "./studyContext";
import {readLearningDocument} from "./exerciseFiles";
import {WorkStatus} from "./WorkStatus";
import {MessageMarkdown} from "./MessageMarkdown";
import {prepareDay,supplementPractice,searchDay} from "./sprintMaterials";
import {categories, exampleMaterials, generatePlan, generateSchedule, formatPlan, localUnits, localSchedule, sprintDays, planContext, plans, readPlanFiles} from "./coursePlan";

const emptyBuilder=()=>({mode:"normal",days:3,resume:null,normal:"",exam:"",files:[],target:"",preview:null,example:false});
export function useCourseBuilder() {
  const [state,set]=useState(emptyBuilder);
  const [tab,setTab]=useState("build");
  return {state,change:patch=>set(old=>({...old,...patch})),reset:()=>set(emptyBuilder()),tab,setTab};
}

const details=["Class schedule","Slides and readings","Assignments and exams"];
export function CourseBuilder({builder,db,courses,ask,save,search,storeFiles,openCourse,modelLink}) {
  const {t,language,display}=useLanguage();
  const {state,change}=builder;
  const {mode,files,target,preview,example}=state;
  const exam=mode==="exam", goal=state[mode];
  const course=courses.find(c=>c.id===target);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState("");
  const job=useRef(null);
  const inputs=useRef([]);
  const log=useRef(null),input=useRef(null);
  const [editing,setEditing]=useState(false);
  useEffect(()=>()=>job.current?.abort(),[]);
  useEffect(()=>{
    const box=log.current;
    if(!box)return;
    const last=box.querySelector(".quick-message:last-child");
    if(last)box.scrollTop=last.offsetTop>box.clientHeight ? last.offsetTop-42 : 0;
    if(!busy)input.current?.focus({preventScroll:true});
  },[preview?.history.length,busy]);

  function add(selected,group) {
    const next=example?[]:[...files];
    if(!selected.length)return;
    for (const file of selected) {
      if (!supportedDocument(file.name)) return setError(t("Choose a supported document file."));
      if(file.size>64*1024*1024)return setError(t("Each file must be 64 MB or smaller."));
      if (!next.some(e=>e.file.name===file.name && e.file.size===file.size && e.file.lastModified===file.lastModified))
        next.push({file,group});
    }
    if(next.length>24)return setError(t("Select up to 24 files at a time."));
    setError("");
    if (!target) {change({files:next,example:false});return;}
    run("Saving…",async signal=>{
      const fresh=next.filter(e=>e.storedCourse!==target);
      const ids=await storeFiles(fresh.map(e=>e.file),fresh.map(e=>({materialCategory:["Syllabus","Course slides","Practice materials"][e.group]})),target,signal);
      const saved=new Map(fresh.map((entry,i)=>[entry,ids[i]]));
      change({files:next.map(entry=>saved.has(entry)?{...entry,id:saved.get(entry),storedCourse:target}:entry),example:false});
    });
  }
  function fillExample() {
    const patch={[mode]:t(exam?"My database exam is in 3 days. Focus on SQL, normalization and transactions, then give me a mock exam.":
      "Follow the database lectures in order. Include a practice question per chapter.")};
    if(exam)patch.days=3;
    if(!files.length && !target)Object.assign(patch,{files:exampleMaterials(t),example:true});
    setError("");
    change(patch);
  }

  async function run(label,action) {
    if(job.current)return;
    const controller=new AbortController();
    job.current=controller;
    setError("");
    setBusy(label);
    try{await action(controller.signal);}
    catch(err){if(!controller.signal.aborted)setError(t(err.message,err.values));}
    finally{job.current=null;setBusy("");}
  }
  const progress=(done,total)=>setBusy(t("Read {done}/{total} files",{done,total}));
  const missingSource=source=>source.id && !db.documents.some(d=>d.id===source.id && d.course===target && !d.trash && !d.archived);
  const resume=state.resume;
  const unchanged=resume && resume.mode===mode && resume.files===files && resume.target===target &&
    resume[mode]===goal && (!exam || resume.days===state.days) &&
    !resume.preview.sources.some(missingSource);
  function build(useAI) {
    if(!exam) {
      if(!files.length && target) {openCourse(target);return;}
      if(!target && !goal.trim()) {setError(t("Enter a course name."));return;}
      run("Saving…",async signal=>{
        await save({target,files:files.filter(f=>!target || f.storedCourse!==target),mode,name:course?.name || goal.trim(),goal:"",sources:[],tasks:[]},signal,progress);
        builder.reset();
      });
      return;
    }
    if(unchanged && useAI===resume.preview.useAI){setError("");change(resume);return;}
    setEditing(false);
    if(target && !course)return setError(t("This course is no longer available."));
    if(!goal.trim() && !files.length && !course)return setError(t("Add materials, choose a course or enter a learning goal."));
    run("Preparing your plan…",async signal=>{
      const context=planContext(db,course,exam);
      const ordered=[...files].sort((a,b)=>Number(!!target && a.storedCourse===target)-Number(!!target && b.storedCourse===target) || a.group-b.group);
      if(ordered.length && useAI)progress(0,ordered.length);
      const added=useAI ? await readPlanFiles(ordered,readLearningDocument,signal,progress) :
        ordered.map(({file,group})=>({name:file.name,group}));
      for(const [i,s] of added.entries()) if(target && ordered[i].storedCourse===target)s.id=ordered[i].id;
      const selectedIds=new Set(added.map(s=>s.id).filter(Boolean));
      const existing=context.sources.filter(s=>!selectedIds.has(s.id));
      const sources=[...added,...existing].slice(0,24);
      const name=course?display(course,"name"):example?t("Database Systems"):
        (files[0]?.file.name.replace(/\.[^.]+$/,"") || goal.trim().split(/[，。,.!?\n]/)[0]).slice(0,100);
      const args={exam,days:state.days,goal:goal.trim(),name,sources,weak:context.weak,language,example};
      setBusy("Preparing your plan…");
      const first=useAI ? await generatePlan(args,ask,signal) : {units:localUnits(args,t),reply:t("Local outline based on your goal and material titles.")};
      signal.throwIfAborted();
      const user=goal.trim() || t(exam?"Plan my exam review.":"Plan a course around these materials.");
      const preview={...args,name:(!course&&!example&&first.name)||name,units:first.units,history:[{user,...first}],draft:"",useAI,ordered,
        extra:added.length+existing.length-sources.length};
      change({preview,resume:null});
    });
  }

  const edit=patch=>change({preview:{...preview,...patch}});
  function send() {
    const request=preview.draft.trim();
    if(!request || !ask || job.current)return;
    if(target && !course)return setError(t("This course is no longer available."));
    if(preview.sources.some(missingSource))return setError(t("Course materials have changed. Go back and start a new plan."));
    run("Discussing your plan…",async signal=>{
      const days=exam?sprintDays(request,preview.days):preview.days;
      let sources=preview.sources;
      if(!preview.useAI) {
        const read=await readPlanFiles(preview.ordered,readLearningDocument,signal,progress);
        sources=preview.sources.map((s,i)=>i<read.length?{...s,...read[i]}:s);
      }
      setBusy("Discussing your plan…");
      const turn=await generatePlan({...preview,language,days,sources,request},ask,signal);
      signal.throwIfAborted();
      setEditing(false);
      edit({days:(turn.units || !preview.units)?days:preview.days,sources,useAI:true,units:turn.units||preview.units,draft:"",
        ...(!target&&!preview.units&&turn.name&&{name:turn.name}),
        history:[...preview.history,{user:request,...turn}]});
    });
  }
  function confirm() {
    if(target && !course)return setError(t("This course is no longer available."));
    if(!preview.units || (preview.useAI && !ask))return;
    if(preview.sources.some(missingSource)) {
      return setError(t("Course materials have changed. Go back and start a new plan."));
    }
    run(exam?"Preparing daily tasks…":"Preparing chapter tasks…",async signal=>{
      const questions=target?(db.exercises||[]).filter(q=>q.course===target&&!q.removedAt&&q.prompt):[];
      const tasks=preview.useAI ? await generateSchedule({...preview,language},questions,ask,signal,
        (done,total)=>setBusy(t("Prepared {done}/{total} tasks",{done,total}))) : localSchedule(preview,questions,t);
      const daily=[];

      if(exam && preview.useAI) {
        for(const [i,task] of tasks.entries()) {
          setBusy(t("Preparing notes and exercises for day {n} of {total}",{n:i+1,total:tasks.length}));
          const web=await searchDay({task,search,ask,signal,language});
          const day=await prepareDay({task,sources:preview.sources,bank:questions,web,ask,language,signal});
          try {
            day.items.push(...await supplementPractice({topic:task.topic,notes:day.sections.map(s=>s.body).join("\n"),
              existing:[...day.refs,...day.items],web,ask,language,signal}));
          } catch {signal.throwIfAborted();day.incomplete=true;}
          daily.push(day);
        }
      }
      signal.throwIfAborted();
      setBusy("Saving…");
      await save({target,files:preview.ordered.filter(f=>!target || f.storedCourse!==target),daily,mode,planKey:preview.planKey,name:preview.name.trim(),text:formatPlan(preview.units,exam,t),
        goal:exam?t("{n}-day sprint",{n:preview.units.length})+" · "+preview.units.join(" / "):preview.units.join(" / "),tasks,sources:preview.sources},signal,
        (done,total)=>setBusy(t("Saved {done}/{total} files",{done,total})));
      builder.reset();
    });
  }
  const waiting=busy && <div className="studio-hint">
    <WorkStatus>{t(busy)}</WorkStatus>
    <button type="button" onClick={()=>job.current?.abort()}>{t("Cancel")}</button>
  </div>;
  if(preview) {
    const latest=preview.history.findLastIndex(turn=>turn.units);
    const unread=preview.useAI?preview.sources.filter(s=>!s.text).map(s=>s.name):[];
    return <section className="studio-preview">
      <div className="plan-title">
        <button type="button" className="link" disabled={!!busy} onClick={()=>{
          setError("");setEditing(false);change({preview:null,days:preview.days,resume:{...state,days:preview.days}});
        }}><ArrowLeft size={16}/>{t("Back")}</button>
        <h2>{t(plans[mode])}{exam && " · "+(preview.days===1?t("1 day"):t("{n} days",{n:preview.days}))}</h2>
        <input aria-label={t("Course name")} placeholder={t("Course name")} maxLength={100} value={preview.name}
          disabled={!!target||!!busy} onChange={e=>edit({name:e.target.value})}/>
      </div>
      <div className="ask-log plan-log" role="log" ref={log} aria-label={t("Plan discussion")}>
        {unread.length>0 && <p>{t("Only file names were available for")+" "+unread.join(", ")}</p>}
        {preview.extra>0 && <p>{t("Only the first 24 materials were used for this draft.")}</p>}
        {preview.history.map(({user,reply,units},i)=><React.Fragment key={i}>
          <div className="quick-message user">{user}</div>
          <div className="quick-message assistant">
            <MessageMarkdown text={reply}/>
            {units && (i!==latest?<details><summary>{t("Previous plan")}</summary>
              <div className="plan-old">{formatPlan(units,exam,t)}</div></details>:
              <div className="plan-units">{preview.units.map((unit,j)=><div key={j}>
                <b>{t(exam?"Day {n}":"Chapter {n}",{n:j+1})}</b>
                {editing?<textarea rows={2} disabled={!!busy} aria-label={t(exam?"Day {n}":"Chapter {n}",{n:j+1})}
                  maxLength={450} value={unit} onChange={e=>edit({units:preview.units.map((v,k)=>k===j?e.target.value:v)})}/>:
                  <span>{unit}</span>}
              </div>)}
              <button className="link" disabled={!!busy} onClick={()=>setEditing(!editing)}>{t(editing?"Done":"Edit plan")}</button>
              </div>)}
          </div>
        </React.Fragment>)}
        {busy && preview.draft.trim() && <div className="quick-message user">{preview.draft}</div>}
      </div>
      {target && exam && Object.keys(course?.studySchedules||{}).some(k=>k.startsWith("exam")) &&
        <label>{t("Save sprint as")} <select disabled={!!busy} value={preview.planKey||"new"} onChange={e=>edit({planKey:e.target.value})}>
          <option value="new">{t("Add another sprint")}</option>
          {Object.keys(course.studySchedules).filter(k=>k.startsWith("exam")).map(k=><option key={k} value={k}>
            {t("Replace plan only")} · {course.studySchedules[k][0]?.topic}</option>)}
        </select></label>}
      {waiting}
      {error && <p role="alert">{error}</p>}
      {ask ? <form className="plan-input" onSubmit={e=>{e.preventDefault();send();}}>
        <textarea ref={input} aria-label={t("Discuss your plan")} rows={2} maxLength={2000}
          placeholder={t(exam?"Make it 3 days, with more SQL on day 2…":"Spend more time on joins and add a practice set…")}
          value={busy?"":preview.draft} disabled={!!busy} onChange={e=>edit({draft:e.target.value})}
          onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.keyCode!==229){
            e.preventDefault();if(!e.repeat)send();
          }}}/>
        <button className="btn primary" disabled={!!busy||!preview.draft.trim()}>{t("Send")}<ArrowRight size={16}/></button>
      </form>:<p>{t("Connect a chat model to discuss this plan.")} {modelLink}</p>}
      {preview.units && <div className="studio-buttons">
        <small>{t(course?.studyPlans?.[mode]?"Confirming replaces this plan and its progress.":exam?"Each day includes reading and practice.":"Each chapter includes reading and practice.")}</small>
        <button className="btn primary" disabled={!!busy || !preview.name.trim() || !!preview.draft.trim() ||
          preview.units.some(v=>!v.trim()) || (preview.useAI&&!ask)} onClick={confirm}>
          {t(!preview.useAI?"Save outline only":target?"Confirm and update course":"Confirm and create course")}<ArrowRight size={17}/></button>
      </div>}
    </section>;
  }

  return <>
    {exam && resume && !resume.preview.sources.some(missingSource) && (!unchanged || !!ask!==resume.preview.useAI) && <div className="studio-hint plan-resume"><button type="button" disabled={!!busy}
      onClick={()=>{setError("");change(state.resume);}}>{t("Resume plan discussion")} · {state.resume.preview.name}<ArrowRight size={16}/></button></div>}
    <div className="studio-composer">
      <div className="studio-materials">
        {categories.map((label,i)=>{
          const count=files.filter(e=>e.group===i).length;
          return <div key={label}>
            <input type="file" hidden multiple aria-label={t(label)} accept={documentFileTypes} ref={node=>inputs.current[i]=node}
              onChange={e=>{add(Array.from(e.target.files),i);e.target.value="";}}/>
            <button type="button" disabled={!!busy} onClick={()=>inputs.current[i].click()}>
              <span className={count?"chosen":""}>{count?<Check size={15}/>:i+1}</span>
              <span><b>{t(label)}</b><small>{count?t("{count} selected",{count}):t(details[i])}</small></span>
              <Plus size={18}/>
            </button>
          </div>;
        })}
      </div>
      <div className="ask-box">
        {!!files.length && <div className="studio-files">{files.map(({file,group},i)=>
          <button key={group+":"+i} type="button" title={file.name} aria-label={t("Remove {name}",{name:file.name})} disabled={!!busy}
            onClick={()=>change({files:files.filter((_,j)=>j!==i),example:false})}>
            <Paperclip size={14}/><span>{file.name}</span><X size={15}/></button>)}</div>}
        <textarea rows={3} maxLength={2000} value={!exam && target ? display(course || {},"name") || "" : goal} readOnly={!exam && !!target} aria-label={t(exam?"Learning goal":"Course name")} disabled={!!busy}
          placeholder={t(exam?"My exam is in 3 days. Focus on SQL, normalization and transactions.":"Course name")}
          onChange={e=>{setError("");const next=e.target.value;change({[mode]:next,...(exam && sprintDays(next,null)!==sprintDays(goal,null)?{days:sprintDays(next,state.days)}:{})});}}/>
        <div className="studio-buttons">
          <button type="button" disabled={!!busy} aria-pressed={!exam} onClick={()=>change({mode:"normal"})}><Presentation size={17}/>{t("Regular classes")}</button>
          <button type="button" disabled={!!busy} aria-pressed={exam} onClick={()=>change({mode:"exam"})}><Zap size={17}/>{t("Exam sprint")}</button>
          {exam && <select className="plan-days" aria-label={t("Sprint length")} disabled={!!busy} value={state.days}
            onChange={e=>change({days:Number(e.target.value)})}>
            {Array.from({length:30},(_,i)=><option key={i} value={i+1}>{i?t("{n} days",{n:i+1}):t("1 day")}</option>)}
          </select>}
          <button type="button" className="btn primary" disabled={!!busy} onClick={()=>build(!!ask)}>
            {t(!exam ? (target?"Open course":"New course") : unchanged && !!ask===resume.preview.useAI?"Resume plan discussion":ask?"Discuss plan":exam?"Preview plan":"Preview course")}<ArrowRight size={17}/></button>
        </div>
      </div>
    </div>
    {waiting}
    {error && <div className="studio-warning" role="alert">{error} {ask && modelLink}</div>}
    <div className="studio-hint">
      {!!courses.length && <select aria-label={t("Save destination")} disabled={!!busy} value={target}
        onChange={e=>{change({target:e.target.value,...(example?{files:[],example:false}:{})});setError("");}}>
        <option value="">{t("New course")}</option>
        {courses.map(c=><option value={c.id} key={c.id}>{display(c,"name")}</option>)}
      </select>}
      {exam && !busy && !goal && <button onClick={fillExample}>
        {t(files.length||target?"Use an example goal":"Try the database example")}<ArrowUpRight size={15}/></button>}
      {exam && !ask && !busy && modelLink}
      {exam && ask && !busy && <button onClick={()=>build(false)}>{t("Use local outline")}</button>}
    </div>
  </>;
}
