import React, {useEffect, useState} from "react";
import {LoaderCircle} from "lucide-react";
import {useLanguage} from "./language";

export function WorkStatus({children,startedAt,className=""}) {
  const {t}=useLanguage();
  const [start]=useState(()=>startedAt || Date.now());
  const [seconds,setSeconds]=useState(0);
  useEffect(()=>{
    const tick=()=>setSeconds(Math.floor((Date.now()-start)/1000));
    tick();
    const timer=setInterval(tick,1000);
    return ()=>clearInterval(timer);
  },[start]);
  const elapsed = seconds >= 60
    ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
    : t("{n}s", {n: seconds});
  return <span className={"work-status "+className} role="status">
    <LoaderCircle className="task-spinner" size={16} aria-hidden="true"/>
    <span>{children}</span>
    {seconds>0 && <span className="work-status-time" aria-hidden="true">{elapsed}</span>}
  </span>;
}
