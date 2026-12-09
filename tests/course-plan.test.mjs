import test from "node:test";
import assert from "node:assert/strict";
import {prepareSeed,project} from "../server/records.ts";
import {workspace} from "../server/workspace.ts";
import {applyWorkspaceChanges, workspaceChanges} from "../src/workspaceChanges.js";
import {purgeItems} from "../src/itemRecovery.js";
import {generateSchedule,localSchedule,linkSchedule,exampleMaterials, generatePlan,localPlan,planContext,readPlanFiles,sprintDays,stageFiles} from "../src/coursePlan.js";

const t=(key,args={})=>key.replace(/\{(\w+)\}/g,(_,name)=>args[name]);
test("independent plans survive a workspace change, projection and reload",()=>{
  const state=prepareSeed();
  const next=structuredClone(state);
  next.courses[0].studyPlans={normal:"Chapter 1",exam:"Day 1"};
  next.folderNames.database.push("Syllabus");
  next.documents[0].folder="Syllabus";
  applyWorkspaceChanges(state,workspaceChanges(state,next));
  const tables=project(state,"learner",Date.now());
  const stored=Object.fromEntries(Object.entries(tables).map(([k,rows])=>[k,[...rows.values()]]));
  const restored=workspace(stored,{});
  assert.deepEqual(restored.courses[0].studyPlans,next.courses[0].studyPlans);
  assert.equal(restored.documents[0].folder,"Syllabus");
  for(const bad of [{normal:" "},{exam:"x".repeat(16001)},{custom:"unexpected"},["x"],null]) {
    state.courses[0].studyPlans=bad;
    assert.throws(()=>project(state,"learner",Date.now()),/学习计划/);
  }
});
test("sprint plans only use mistakes and active material in the chosen course",()=>{
  const state=prepareSeed(),course=state.courses[0];
  state.documents.push({name:"other",course:"other"},{name:"removed",course:course.id,trash:true});
  state.exercises=[{id:"q",course:course.id,topic:"joins",prompt:"join tables"}];
  state.practice=[{course:course.id,results:[{id:"q",score:0}]},{course:"other",results:[{id:"q",score:0}]}];
  const context=planContext(state,course,true);
  assert.equal(context.sources.length,1);
  assert.deepEqual(context.weak,[{name:"joins",question:"join tables",misses:1}]);
  assert.deepEqual(planContext(state,course,false).weak,[]);
  assert.deepEqual(planContext(state,{...course,memoryEnabled:false},true).weak,[]);
  const text=localPlan({...context,exam:true,goal:"还有五天"},t);
  assert.match(text,/Day 1 · joins/);
  assert.match(text,/Day 5/);
  assert.doesNotMatch(text,/Day 6/);
  assert.equal(sprintDays("in 2 days"),2);
  assert.equal(sprintDays("1天"),1);
});
test("preview uses real sample files, bounds source text and separates modes",async()=>{
  const files=exampleMaterials(t);
  files.push({file:new File(["binary"],"lecture.ppt"),group:1});
  const signal=new AbortController().signal;
  const sources=await readPlanFiles(files,f=>f.text(),signal);
  assert.equal(sources[3].text,"");
  assert.match(sources[1].text,/SELECT major/);
  const params={sources,goal:"Study joins",language:"zh",weak:[{name:"missed"}]};
  assert.match(localPlan({...params,example:true},t),/Chapter 2 · SQL queries/);
  for (const exam of [false,true]) {
    const result=await generatePlan({...params,exam},async ([system,user],s)=>{
      assert.equal(s,signal);
      assert.match(system.content,exam?/each day/:/each chapter/);
      const data=JSON.parse(user.content);
      assert.equal(data.weak.length,exam?1:0);
      assert.equal(data.materials[0].category,"Syllabus");
      assert.match(data.materials[1].excerpt,/SELECT/);
      return JSON.stringify({reply:"Draft",units:["first","second","third"]});
    },signal);
    assert.deepEqual(result.units,["first","second","third"]);
  }
  await assert.rejects(generatePlan(params,async()=>"  ",signal),/Could not finish/);
});
test("an interrupted upload removes staged files and keeps a retry possible",async()=>{
  const done=[],controller=new AbortController();
  await assert.rejects(stageFiles([1,2,3],async i=>{if(i===2)throw new Error("upload failed");},i=>done.push(i),controller.signal),/upload failed/);
  assert.deepEqual(done,[1]);
  await assert.rejects(stageFiles([4,5],async()=>controller.abort(),i=>done.push(i),controller.signal),{name:"AbortError"});
  assert.deepEqual(done,[1,4]);
});

test("discussions keep previous constraints and the latest plan, including clarification turns",async()=>{
  const args={exam:true,days:3,goal:"3天复习",language:"zh",sources:[{name:"lecture",text:"group by"}],weak:[],
    units:["a","b","c"],history:[{user:"每天一小时",reply:"好",units:["a","b","c"]},
      {user:"为什么先复习事务",reply:"因为…",units:null}],request:"第二天多练 SQL"};
  assert.equal(sprintDays(args.request,3),3);
  assert.equal(sprintDays("第 2 天改成练习",5),5);
  assert.equal(sprintDays("改成十一天"),11);
  assert.equal(sprintDays("改成 3 天，第 2 天强化 SQL",7),3);
  const revised=await generatePlan(args,async messages=>{
    assert.deepEqual(messages.map(m=>m.role),["system","user","assistant","user","assistant","user"]);
    assert.equal(messages[1].content,"每天一小时");
    const data=JSON.parse(messages.at(-1).content);
    assert.equal(data.request,args.request);
    assert.deepEqual(data.currentPlan,args.units);
    assert.equal(data.materials[0].excerpt,"group by");
    assert.equal(data.days,3);
    return JSON.stringify({reply:"已调整",units:["a","SQL","c"]});
  });
  assert.equal(revised.units[1],"SQL");
  const clarify=await generatePlan(args,async()=>JSON.stringify({reply:"因为…",units:null}));
  assert.equal(clarify.units,null);
  for(const units of [[],["a"],Array(7).fill("a"),["a","b",null]]) {
    await assert.rejects(generatePlan(args,async()=>JSON.stringify({reply:"ok",units})),/Could not finish/);
  }
});
test("confirmed tasks resolve uploads and course questions, reject fabricated references and respect cancellation",async()=>{
  const args={exam:true,units:["SQL","JOIN"],sources:[{name:"new.pdf"},{name:"old",id:"old-id"}],history:[]};
  const q=[{id:"q1",prompt:"SELECT?"}],signal=new AbortController().signal;
  const row={reading:"Read SQL",materials:[2,1],exercises:[1],question:"How?",answer:"Like this."};
  const tasks=await generateSchedule(args,q,async messages=>{
    assert.deepEqual(JSON.parse(messages.at(-1).content).currentPlan,args.units);
    return JSON.stringify({tasks:[row,row]});
  },signal);
  const linked=linkSchedule(tasks,args.sources,[{id:"new-id"}]);
  assert.deepEqual(linked[0].documents,["old-id","new-id"]);
  assert.deepEqual(linked[1].exercises,["q1"]);
  assert.equal(linked[0].done,false);
  for(const invalid of [{materials:[3]},{exercises:[0]},{answer:""},{materials:[]}]) {
    await assert.rejects(generateSchedule(args,q,async()=>JSON.stringify({tasks:[row,{...row,...invalid}]}),signal),/incomplete/);
  }
  await assert.rejects(generateSchedule(args,q,async()=>JSON.stringify({tasks:[row]}),signal),/incomplete/);
  const controller=new AbortController();
  let calls=0;
  await assert.rejects(generateSchedule({...args,units:Array(8).fill("SQL")},q,async()=>{
    calls++;controller.abort();return JSON.stringify({tasks:Array(5).fill(row)});
  },controller.signal),{name:"AbortError"});
  assert.equal(calls,1);
  assert.deepEqual(localSchedule(args,q,t)[1].materials,[1]);
});
test("schedule progress round trips and cross-course links are rejected, purging the original keeps the plan",()=>{
  const state=prepareSeed(),next=structuredClone(state);
  const c=next.courses[0],doc=next.documents[0];
  c.studyPlans={exam:"SQL"};
  c.studySchedules={exam:[{topic:"SQL",reading:"Read",documents:[doc.id],exercises:[],question:"q",answer:"a",done:true}]};
  applyWorkspaceChanges(state,workspaceChanges(state,next));
  const tables=project(state,"learner",Date.now());
  const stored=Object.fromEntries(Object.entries(tables).map(([k,rows])=>[k,[...rows.values()]]));
  const restored=workspace(stored,{});
  assert.deepEqual(restored.courses[0].studySchedules,c.studySchedules);
  restored.courses.push({id:"other",name:"other"});
  restored.documents.push({id:"bad",course:"other",name:"Other"});
  const task=restored.courses[0].studySchedules.exam[0];
  task.documents=["bad"];
  assert.throws(()=>project(restored,"learner",Date.now()),/学习任务/);
  task.documents=[doc.id];
  restored.documents.find(d=>d.id===doc.id).trash=true;
  purgeItems(restored,[{kind:"documents",id:doc.id}]);
  assert.deepEqual(restored.courses[0].studySchedules.exam[0].documents,[]);
  project(restored,"learner",Date.now());
});

test("AI can ask for the missing subject before offering a plan",async()=>{
  const args={exam:true,days:3,goal:"我只有三天时间",weak:[],sources:[]};
  const first=await generatePlan(args,async()=>JSON.stringify({reply:"复习哪门课？",units:null}));
  assert.equal(first.units,null);
  const next=await generatePlan({...args,history:[{user:args.goal,...first}],request:"数据库"},async messages=>{
    assert.match(messages[2].content,/复习哪门课/);
    return JSON.stringify({name:"数据库",reply:"可以。",units:["SQL","事务","范式"]});
  });
  assert.equal(next.name,"数据库");
  assert.equal(next.units.length,3);
});

test("long plans use measured batches in order",async()=>{
  const args={exam:true,units:Array.from({length:12},(_,i)=>"task "+i),sources:[]};
  const progress=[];
  const tasks=await generateSchedule(args,[],async messages=>{
    const data=JSON.parse(messages.at(-1).content);
    assert.equal(data.days,12);
    assert.ok(data.requestedItems.length<=5);
    return JSON.stringify({tasks:data.requestedItems.map(reading=>({reading,materials:[],exercises:[],question:"Q",answer:"A"}))});
  },new AbortController().signal,(done,total)=>progress.push([done,total]));
  assert.deepEqual(progress,[[5,12],[10,12],[12,12]]);
  assert.deepEqual(tasks.map(task=>task.reading),args.units);
});

test("a three-day plan with a fenced reply, and a real day-count mismatch",async()=>{
  const params={exam:true,days:3,language:"zh",sources:[],weak:[]};
  const run=units=>generatePlan(params,async()=>"这是计划：\n```json\n"+JSON.stringify({units})+"\n```\n以上。");
  assert.deepEqual((await run(["a","b","c"])).units,["a","b","c"]);
  for(const previous of [["a"],["a","b","c","d"]]) {
    let calls=0;
    const plan=await generatePlan(params,async messages=>{
      if(++calls===1) return JSON.stringify({units:previous});
      assert.deepEqual(JSON.parse(messages.at(-2).content).units,previous);
      assert.ok(messages.at(-1).content.includes("exactly 3 days"));
      return JSON.stringify({units:["a","b","c"]});
    });
    assert.equal(calls,2);
    assert.equal(plan.units.length,3);
  }
  let attempts=0;
  await assert.rejects(generatePlan(params,async()=>{attempts++;return "{}";}),/Could not finish/);
  assert.equal(attempts,3);
  const controller=new AbortController();
  let calls=0;
  await assert.rejects(generatePlan(params,async()=>{calls++;controller.abort();return "{}";},controller.signal),{name:"AbortError"});
  assert.equal(calls,1);
});

test("daily notes require an actual quote and public exercises require an answer on the cited page",async()=>{
  const {prepareDay}=await import("../src/sprintMaterials.js");
  const input={task:{materials:[0],exercises:[],topic:"SQL"},bank:[],sources:[{name:"slides",text:"COUNT counts rows."}],
    web:[{url:"https://example.edu/test",title:"Practice",text:"Count the records. There are five records."}],language:"en"};
  const sections=[{heading:"COUNT",body:"Use COUNT.",quote:"counts rows",source:1}];
  const items=[{prompt:"Count the records.",answer:"There are five records.",quote:"Count the records.",original:true,source:2},
    {prompt:"Unsupported",answer:"Six records",quote:"Count the records.",original:true,source:2}];
  const result=await prepareDay({...input,ask:async()=>JSON.stringify({sections,items})});
  assert.equal(result.items.length,1);
  assert.equal(result.items[0].url,input.web[0].url);
  assert.equal(result.sections[0].source,0);
  await assert.rejects(prepareDay({...input,ask:async()=>JSON.stringify({sections:[{...sections[0],quote:"invented evidence"}]})}),/matching course passage/);
});

test("fill only missing practice and reject empty model answers",async()=>{
  const {supplementPractice,searchDay}=await import("../src/sprintMaterials.js");
  const opts={topic:"SQL",notes:"COUNT counts records.",existing:[{prompt:"one"}],language:"en"};
  const rows=await supplementPractice({...opts,ask:async()=>JSON.stringify({items:["one","two","three","four"].map(prompt=>({prompt,answer:"worked answer"}))})});
  assert.deepEqual(rows.map(q=>q.prompt),["two","three","four"]);
  assert.ok(rows.every(q=>q.generated));
  await assert.rejects(supplementPractice({...opts,ask:async()=>'{"items":[]}'}),/complete exercise set/);
  assert.deepEqual(await searchDay({task:{searchTerms:"COUNT SQL"},search:async()=>{throw Error("offline");}}),[]);
});

test("exam sprint generation recovers from prose-wrapped JSON, PDF-spaced Chinese quotes, repair retries, and goal-only sprints",async()=>{
  const {prepareDay}=await import("../src/sprintMaterials.js");
  // 1. scheduleBatch recovers on repair turn & tolerates omitted exercises
  let schedCalls=0;
  const sched=await generateSchedule({exam:true,units:["SQL","事务"],sources:[{name:"ch1.pdf"}],history:[]},[],async()=>{
    schedCalls++;
    if(schedCalls===1) return "好的，这是安排：\n```json\n{\"tasks\":[{\"reading\":\"读 SQL\"}]}\n```";
    return "已修正：\n```json\n{\"tasks\":[{\"reading\":\"复习 SQL\",\"materials\":[\"1\"],\"question\":\"Q1\",\"answer\":\"A1\"},{\"reading\":\"复习事务\",\"materials\":[1],\"question\":\"Q2\",\"answer\":\"A2\"}]}\n```";
  },new AbortController().signal);
  assert.equal(schedCalls,2);
  assert.equal(sched.length,2);
  assert.deepEqual(sched[0].materials,[0]);
  assert.deepEqual(sched[0].exercises,[]);

  // 2. prepareDay matches PDF-extracted CJK text with inserted spaces & fullwidth punctuation
  let dayCalls=0;
  const dayRes=await prepareDay({
    task:{materials:[0],exercises:[],topic:"事务隔离级别",reading:"复习脏读"},
    sources:[{name:"db.pdf",text:"数 据 库 事 务 的 隔 离 级 别 ， 包 括 读 未 提 交 和 读 已 提 交 。"}],
    bank:[],web:[],language:"zh",
    ask:async()=>{
      dayCalls++;
      if(dayCalls===1) return "not json at all";
      return "以下是今天的笔记：\n```json\n"+JSON.stringify({
        sections:[{heading:"事务隔离",body:"掌握四种隔离级别。",source:"1",quote:"数据库事务的隔离级别,包括读未提交"}],
        items:[{prompt:"什么是脏读？",answer:"读取了未提交事务修改的数据。",source:1,quote:"读未提交和读已提交",original:false}],
      })+"\n```";
    }
  });
  assert.equal(dayCalls,2);
  assert.equal(dayRes.sections.length,1);
  assert.equal(dayRes.sections[0].source,0);
  assert.equal(dayRes.items.length,1);

  // 3. prepareDay works cleanly for goal-only sprints with no uploaded readable files
  const goalOnly=await prepareDay({
    task:{materials:[],exercises:[],topic:"SQL 连接",reading:"练习 LEFT JOIN"},
    sources:[],bank:[],web:[],language:"zh",
    ask:async()=>JSON.stringify({
      sections:[{heading:"LEFT JOIN 用法",body:"保留左表所有行。"}],
      items:[{prompt:"写出左连接查询",answer:"SELECT * FROM A LEFT JOIN B ON A.id=B.id"}],
    })
  });
  assert.equal(goalOnly.sections.length,1);
  assert.equal(goalOnly.sections[0].source,null);
  assert.equal(goalOnly.items.length,1);
  assert.equal(goalOnly.items[0].generated,true);

  // 4. formatNoteMarkdown upgrades legacy plain-text study notes into structured Markdown
  const {formatNoteMarkdown}=await import("../src/sprintMaterials.js");
  const legacyNote=formatNoteMarkdown({
    materialCategory:"Study notes",
    text:"事务隔离级别\n脏读是指读取了未提交的数据。\nlecture1.pdf · 脏读读到了未提交的数据"
  });
  assert.match(legacyNote,/^## 事务隔离级别/m);
  assert.match(legacyNote,/> \*\*原文依据\*\* · `lecture1\.pdf`：脏读读到了未提交的数据/);
  const existingMd=formatNoteMarkdown({materialCategory:"Study notes",text:"# 第 1 天\n\n## SQL\n\n**SELECT**"});
  assert.equal(existingMd,"# 第 1 天\n\n## SQL\n\n**SELECT**");
});
