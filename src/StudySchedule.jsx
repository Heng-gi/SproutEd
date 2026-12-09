import React, {useState} from "react";
import {BookOpen, Check, FileText} from "lucide-react";
import {useLanguage} from "./language";
import {MessageMarkdown} from "./MessageMarkdown";
import {plans} from "./coursePlan";

export function StudySchedule({mode,plan,tasks,docs,questions,openDoc,practice,retry,toggle}) {
  const {t}=useLanguage();
  const exam=mode.startsWith("exam");
  const completed=tasks.filter(item=>item.done).length;
  const [index,setIndex]=useState(()=>Math.max(0,tasks.findIndex(item=>!item.done)));
  const current=tasks[index] || tasks[0];
  const materials=current.documents.map(id=>docs.find(d=>d.id===id)).filter(Boolean);
  const exercises=current.exercises.map(id=>questions.find(q=>q.id===id)).filter(Boolean);
  return <section className="study-schedule">
    <div className="section-title">
      <h2>{t(plans[exam?"exam":mode])}</h2>
      <span>{t("{done}/{total} complete",{done:completed,total:tasks.length})}</span>
    </div>
    <div className="study-units">
      {tasks.map((task,i)=><button key={i} aria-pressed={task===current} onClick={()=>setIndex(i)}>
        {task.done && <Check size={15} aria-label={t("Completed")}/>}
        {t(exam?"Day {n}":"Chapter {n}",{n:i+1})}
      </button>)}
    </div>
    <div className="study-task" key={index}>
      <h3>{current.topic}</h3>
      <p>{current.reading}</p>
      {materials.map(doc=><button className="link" key={doc.id} onClick={()=>openDoc(doc.id)}>
        <FileText size={16}/>{doc.name}</button>)}
      {current.documents.length>materials.length && <small>{t("Some materials are no longer available.")}</small>}
      {exercises.length>0 && <button className="link" onClick={()=>practice(exercises)}>
        <BookOpen size={16}/>{t("Practice assigned questions ({n})",{n:exercises.length})}</button>}
      {retry?.(tasks.indexOf(current))}
      {current.question && <div className="study-quiz">
        <b>{t("Self-test")}</b>
        <MessageMarkdown text={current.question}/>
        <details><summary>{t("Reference answer")}</summary><MessageMarkdown text={current.answer}/></details>
      </div>}
      <label className="check-label"><input type="checkbox" checked={current.done}
        onChange={()=>toggle(tasks.indexOf(current))}/>{t("Mark as complete")}</label>
    </div>
    <details className="course-study-plan">
      <summary>{t("Full plan")}</summary>
      <div>{plan}</div>
    </details>
  </section>;
}
