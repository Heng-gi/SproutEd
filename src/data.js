export { uid } from "./uid.js";

export const seed = {
  courses: [{
    id: "database", name: "Database Systems · Example", icon: "Database",
    description: "Try a SQL query and open the example conversation linked to the handout.",
  }],
  documents: [{
    id: "sql", course: "database", name: "示例讲义 · 用 SQL 查询学生.txt",
    type: "TXT", pages: 1, page: 1, folder: "Uncategorized", demo: true,
    text: [
      "学生表 Student 有三列：学号 id、姓名 name、专业 major。现在想查出计算机专业学生的姓名。",
      "SELECT name FROM Student WHERE major = '计算机';",
      "WHERE 决定保留哪些行，SELECT 后面的列名决定显示哪些列。比如小林是计算机专业，小陈是数学专业，这条查询只会返回小林的姓名。",
    ].join("\n\n"),
  }],
  chats: [{
    id: "database-example-chat", course: "database", doc: "sql", parent: null,
    title: "Example · Which rows and columns does this query return?",
    messages: [
      {role: "user", text: "如果把 SELECT name 改成 SELECT id, name，查到的学生会变吗？"},
      {role: "assistant", text: "学生还是同一批。WHERE major = '计算机' 选出了计算机专业的学生。改动 SELECT 后，每位学生会多显示一列学号。", sources: [{doc: "sql", page: 1}]},
    ],
  }],
  knowledge: [{
    id: "k6", course: "database", name: "Selection and projection",
    description: "Selection filters rows. Projection chooses columns.",
    docs: ["sql"], chats: ["database-example-chat"], related: [], note: "",
  }],
  highlights: [], summaries: {}, exercises: [], practice: [], questions: [], folders: [], recent: [],
  settings: {theme: "light", fontSize: 17, model: "Demo assistant", language: "English"},
};
