import test from "node:test";
import assert from "node:assert/strict";
import {recentCourseItems} from "../src/recentCourseItems.js";

test("recent sidebar keeps older visits available for scrolling in the current course", () => {
  const docs = ["one","two","three"].map(id => ({id,course:"a"}));
  const chat = {id:"one",course:"a"};
  const visits = [
    {course:"b",doc:"other"},
    {course:"a",doc:"two"},
    {course:"a",chat:"one",doc:"one"},
    {course:"a",doc:"two"},
    {course:"a",doc:"one"},
    {course:"a",doc:"three"},
  ];
  assert.deepEqual(recentCourseItems(visits,"a",docs,[chat]),[
    {item:docs[1],isChat:false}, {item:chat,isChat:true}, {item:docs[0],isChat:false},{item:docs[2],isChat:false},
  ]);
});

test("hidden or missing conversations do not reopen their source as a recent document", () => {
  const docs = [{course:"a",id:"doc"},{course:"a",id:"gone",trash:true},{course:"b",id:"other"}];
  const visits = [{chat:"archived",doc:"doc"},{chat:"missing",doc:"doc"},{doc:"gone"},{doc:"other"}]
    .map(visit=>({...visit,course:"a"}));
  assert.deepEqual(recentCourseItems(visits,"a",docs,[{course:"a",id:"archived",archived:true}]),[]);
  assert.deepEqual(recentCourseItems(undefined,"a",docs,[]),[]);
});

test("home and course list show the latest active items across courses, without mismatched links", () => {
  const doc={id:"doc",course:"a"}, chat={id:"chat",course:"b"};
  const visits=[{course:"a",chat:"chat"},{course:"b",chat:"chat"},{course:"a",doc:"doc"}];
  assert.deepEqual(recentCourseItems(visits,null,[doc],[chat]),[
    {item:chat,isChat:true},{item:doc,isChat:false},
  ]);
});
