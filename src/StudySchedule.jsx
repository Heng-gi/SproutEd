import React, {useState} from "react";
import {ArrowRight, BookOpen, Check, CheckCircle2, ChevronDown, Circle, ClipboardCheck, FileText, NotebookPen, Play} from "lucide-react";
import {useLanguage} from "./language";
import {MessageMarkdown} from "./MessageMarkdown";
import {plans} from "./coursePlan";

function sortMaterials(materials) {
  const rank = doc => doc.materialCategory === "Study notes" ? 0
    : doc.materialCategory === "Practice materials" ? 1
    : doc.materialCategory === "Course slides" ? 2 : 3;
  return [...materials].sort((a, b) => rank(a) - rank(b));
}

export function StudySchedule({mode,tasks,docs,questions,practiceHistory=[],openDoc,practice,practiceSelfTest,retry,toggle}) {
  const {t}=useLanguage();
  const exam=mode.startsWith("exam");
  const completed=tasks.filter(item=>item.done).length;
  const percent=tasks.length ? Math.round((completed/tasks.length)*100) : 0;
  const nextPending=tasks.findIndex(item=>!item.done);
  const [showAll,setShowAll]=useState(false);
  const [selectedIndex,setSelectedIndex]=useState(()=>nextPending>=0 ? nextPending : 0);
  const [expanded,setExpanded]=useState(()=>nextPending>=0 ? nextPending : 0);

  const activeIndex=Math.min(Math.max(0, selectedIndex), Math.max(0, tasks.length - 1));

  // Build latest practice attempt map for exercises in this course so each schedule row shows real progress.
  const attemptedIds=new Set();
  const latestScore=new Map();
  for(const session of practiceHistory) {
    for(const result of [...(session.results||[])].reverse()) {
      attemptedIds.add(result.id);
      if(result.score!=null && !latestScore.has(result.id)) latestScore.set(result.id,result.score);
    }
  }

  function renderRow(task, i, forceOpen = false) {
    const isOpen = forceOpen || expanded === i;
    const isNext = !task.done && i === nextPending;
    const materials = sortMaterials((task.documents||[]).map(id=>docs.find(d=>d.id===id)).filter(Boolean));
    const exercises = (task.exercises||[]).map(id=>questions.find(q=>q.id===id)).filter(Boolean);
    const practicedCount = exercises.filter(q=>attemptedIds.has(q.id)).length;
    const hasPractice = exercises.length>0;
    const hasSelfTest = !!task.question;
    const retryControl = retry?.(i);

    return <article key={i} className={"schedule-row"+(task.done?" is-done":"")+(isOpen?" is-open":"")+(isNext?" is-next":"")}>
      <div className="schedule-row-head">
        <button type="button" className="schedule-row-trigger" aria-expanded={isOpen}
          onClick={()=>{ if (!forceOpen) setExpanded(isOpen ? -1 : i); }}>
          <span className="schedule-unit-badge">{t(exam?"Day {n}":"Chapter {n}",{n:i+1})}</span>
          <span className="schedule-row-info">
            <strong className="schedule-row-topic">{task.topic}</strong>
            <span className="schedule-row-chips">
              {materials.length>0 && <span><FileText size={13}/>{t("{count} materials",{count:materials.length})}</span>}
              {hasPractice && <span className={practicedCount===exercises.length?"is-practiced":""}>
                <ClipboardCheck size={13}/>
                {practicedCount>0
                  ? t("{done}/{total} practiced",{done:practicedCount,total:exercises.length})
                  : t("{count} exercises",{count:exercises.length})}
              </span>}
              {!hasPractice && hasSelfTest && <span><ClipboardCheck size={13}/>{t("Includes self-test")}</span>}
            </span>
          </span>
        </button>

        <div className="schedule-row-actions">
          {(hasPractice || hasSelfTest) && (
            <button type="button" className="schedule-quiz-btn" onClick={()=>{
              if(hasPractice) practice(exercises);
              else practiceSelfTest?.(task,i);
            }}>
              <Play size={13}/>
              <span>{hasPractice ? t("Start practice") : t("Start self-test")}</span>
            </button>
          )}
          <button type="button" className={"schedule-status-pill"+(task.done?" is-done":isNext?" is-active":"")}
            aria-pressed={task.done}
            onClick={()=>toggle(i)}>
            {task.done ? <CheckCircle2 size={15}/> : <Circle size={15}/>}
            <span>{t(task.done ? "Completed" : isNext ? "In progress" : "To do")}</span>
          </button>
          {!forceOpen && <button type="button" className="icon-btn schedule-expand-btn" aria-label={t(isOpen ? "Collapse details" : "Expand details")}
            aria-expanded={isOpen} onClick={()=>setExpanded(isOpen ? -1 : i)}>
            <ChevronDown size={16}/>
          </button>}
        </div>
      </div>

      {isOpen && <div className="schedule-row-body">
        {task.reading && <p className="schedule-reading">{task.reading}</p>}

        {(materials.length>0 || (task.documents||[]).length>materials.length) && (
          <div className="schedule-subsection">
            <span className="schedule-sublabel">{t("Study materials")}</span>
            <div className="schedule-doc-list">
              {materials.map(doc=>{
                const isPracticeDoc=doc.materialCategory==="Practice materials";
                const isNoteDoc=doc.materialCategory==="Study notes";
                return <button type="button" className={"schedule-doc-chip"+(isNoteDoc?" is-note":"")} key={doc.id} onClick={()=>openDoc(doc.id)}>
                  {isNoteDoc ? <NotebookPen size={15}/> : isPracticeDoc ? <ClipboardCheck size={15}/> : <FileText size={15}/>}
                  <span>{doc.name}</span>
                  {isNoteDoc && <em className="schedule-doc-tag">{t("Study notes")}</em>}
                </button>;
              })}
            </div>
            {(task.documents||[]).length>materials.length && <small className="schedule-missing">{t("Some materials are no longer available.")}</small>}
          </div>
        )}

        {(hasPractice || hasSelfTest || retryControl) && (
          <div className="schedule-practice-panel">
            <div className="schedule-practice-top">
              <div className="schedule-practice-heading">
                <BookOpen size={16}/>
                <strong>{t(hasPractice ? "Unit practice" : "Self-test")}</strong>
                {hasPractice && <span className="schedule-practice-stat">
                  {practicedCount>0
                    ? t("{done}/{total} practiced",{done:practicedCount,total:exercises.length})
                    : t("{count} exercise questions",{count:exercises.length})}
                </span>}
              </div>
              <div className="schedule-practice-btns">
                {retryControl}
                {hasPractice && <button type="button" className="btn primary schedule-practice-cta" onClick={()=>practice(exercises)}>
                  {t(practicedCount>0 ? "Practice again ({n})" : "Practice assigned questions ({n})",{n:exercises.length})}
                  <ArrowRight size={15}/>
                </button>}
              </div>
            </div>

            {hasSelfTest && <div className="study-quiz">
              <div className="study-quiz-prompt">
                <MessageMarkdown text={task.question}/>
              </div>
              <div className="study-quiz-actions">
                <button type="button" className="btn primary" onClick={()=>practiceSelfTest?.(task,i)}>
                  <Play size={14}/>{t("Answer self-test")}<ArrowRight size={15}/>
                </button>
                {task.answer && <details className="study-quiz-answer">
                  <summary>{t("Reference answer")}</summary>
                  <div className="study-quiz-answer-body"><MessageMarkdown text={task.answer}/></div>
                </details>}
              </div>
            </div>}
          </div>
        )}
      </div>}
    </article>;
  }

  return <section className={"study-schedule"+(showAll?" is-expanded":" is-single")} aria-label={t(plans[exam?"exam":mode])}>
    <div className="schedule-header">
      <div className="schedule-header-top">
        <div className="schedule-header-title">
          <h2>{t(plans[exam?"exam":mode])}</h2>
          <span className="schedule-count-pill">
            {exam ? (tasks.length===1 ? t("1 day") : t("{n} days",{n:tasks.length})) : t("{n} chapters",{n:tasks.length})}
          </span>
        </div>
        <div className="schedule-header-right">
          <div className="schedule-progress-meta">
            <span>{t("{done}/{total} complete",{done:completed,total:tasks.length})}</span>
            <strong>{percent}%</strong>
          </div>
          {tasks.length > 1 && (
            <button type="button" className="schedule-collapse-pill" aria-expanded={showAll} onClick={()=>setShowAll(v=>!v)}>
              <span>{t(showAll ? "Show current only" : "Expand all ({n})",{n:tasks.length})}</span>
              <ChevronDown size={15}/>
            </button>
          )}
        </div>
      </div>
      <div className="schedule-progress-track" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <span style={{width:percent+"%"}}/>
      </div>
      {!showAll && tasks.length > 1 && (
        <div className="schedule-day-switcher" role="tablist" aria-label={t(plans[exam?"exam":mode])}>
          {tasks.map((task,i)=>(
            <button key={i} type="button" role="tab" aria-selected={activeIndex===i}
              className={"schedule-day-pill"+(activeIndex===i?" is-selected":"")+(task.done?" is-done":"")}
              onClick={()=>setSelectedIndex(i)}>
              {task.done && <Check size={12} aria-hidden="true"/>}
              <span>{t(exam?"Day {n}":"Chapter {n}",{n:i+1})}</span>
            </button>
          ))}
        </div>
      )}
    </div>

    <div className="schedule-list">
      {showAll
        ? tasks.map((task,i)=>renderRow(task,i,false))
        : tasks[activeIndex] && renderRow(tasks[activeIndex],activeIndex,true)}
    </div>
  </section>;
}
