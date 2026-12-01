import test from "node:test";
import assert from "node:assert/strict";
import {gradeWrittenAnswer, requestPractice} from "../src/practiceAssistant.js";

test("written grading preserves Markdown, leaves uncertainty unscored, and rejects malformed verdicts", async () => {
  const input = {question:{prompt:"Explain SELECT", explanation:"Projection"}, answer:"It chooses columns.", language:"en"};
  assert.deepEqual(await gradeWrittenAnswer({...input, ask:async messages => {
    assert.equal(JSON.parse(messages[1].content).answer, input.answer);
    return '{"verdict":"partial","feedback":"**Projection** controls columns."}';
  }}), {score:50, feedback:"**Projection** controls columns."});
  assert.equal((await gradeWrittenAnswer({...input, ask:async () => '{"verdict":"unclear","feedback":"Missing figure."}'})).score, null);
  await assert.rejects(gradeWrittenAnswer({...input, ask:async () => '{"verdict":"maybe","feedback":""}'}), /unreadable/);
});

const source = {url:"https://ocw.mit.edu/exams", title:"Database exams", publisher:"MIT OpenCourseWare", snippet:"Practice on SQL"};
const defaults = {course:"数据库", language:"zh", questions:[], concepts:[], memory:[]};

test("a natural-language generation request returns mixed formats without calling web search", async () => {
  const result = await requestPractice({...defaults, prompt:"不要联网，出两道 SQL 题，一道单选、一道写查询", questions:[{id:"q1",prompt:"已有题"}],
    ask:async messages => {
      assert.match(messages[0].content, /Web search is unavailable/);
      return JSON.stringify({action:"generate", title:"SQL 练习", referenceIndices:[0, 8], questions:[
        {kind:"Multiple choice", prompt:"哪种连接返回未匹配的左表行？", answer:"左连接", options:["左","内","交叉","右"], correctIndex:0},
        {kind:"SQL exercise", prompt:"查询每位学生选修的课程数量。", answer:"使用聚合与左连接。", difficulty:"Hard"},
      ]});
    }, search:async () => assert.fail("an ordinary request must not search")});
  assert.deepEqual(result.items.map(row => row.kind), ["Multiple choice", "SQL exercise"]);
  assert.equal(result.items[0].answer, 0);
  assert.equal(result.items[1].difficulty, "Hard");
  assert.deepEqual(result.referenceIds, ["q1"]);
});

test("asking for official sources returns links from the search provider without generating substitute questions", async () => {
  let calls = 0;
  const result = await requestPractice({...defaults, prompt:"找一下麻省理工的数据库真题",
    ask:async () => {
      calls++;
      return JSON.stringify({action:"search", query:"MIT database exams"});
    },
    search:async query => {
      assert.equal(query, "MIT database exams");
      return [source];
    }});
  assert.equal(calls, 1);
  assert.deepEqual(result, {items:[], sources:[source], searched:true});
});

test("search and generation records only actual sources selected from search results", async () => {
  let calls = 0;
  const result = await requestPractice({...defaults, prompt:"搜官方题源，然后参考这些题原创两道 SQL 练习",
    ask:async messages => {
      if (!calls++) return JSON.stringify({action:"searchAndGenerate", query:"MIT SQL practice"});
      const data = JSON.parse(messages[1].content);
      assert.equal(data.sources[0].publisher, source.publisher);
      return JSON.stringify({questions:[
        {prompt:"从学生表统计每个专业的人数。", answer:"按专业分组。", sourceIndex:0},
        {prompt:"检索无主修专业的学生。", answer:"使用 IS NULL。", sourceIndex:33},
      ]});
    }, search:async () => [source]});
  assert.equal(calls, 2);
  assert.equal(result.items[0].source.url, source.url);
  assert.equal(result.items[1].source, undefined);
});

test("personalized practice includes learner preferences and course notes in model input", async () => {
  const seen = [];
  const ask = async messages => {
    seen.push(JSON.parse(messages[1].content));
    return JSON.stringify({action:"generate", title:"练习", questions:[{prompt:"测试题", answer:"参考答案"}]});
  };
  await requestPractice({...defaults, prompt:"出两道数据库题", profile:{preferences:"先推公式"}, learningNotes:"重点考关系代数", ask});
  await requestPractice({...defaults, prompt:"出两道数据库题", profile:{preferences:"只给生活例子"}, learningNotes:"重点考关系代数", ask});
  assert.equal(seen[0].learnerProfile.preferences, "先推公式");
  assert.equal(seen[1].learnerProfile.preferences, "只给生活例子");
  assert.equal(seen[0].courseNotes, "重点考关系代数");
  assert.notDeepEqual(seen[0], seen[1]);
});
