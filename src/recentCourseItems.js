// Visits are newest first. A conversation visit can also carry its source
// document ID, but must never turn into a document visit if the chat is gone.
export function recentCourseItems(visits, courseId, docs, chats) {
  const rows = [];
  for (const visit of visits || []) {
    if (courseId != null && visit.course !== courseId) continue;
    const isChat = Boolean(visit.chat);
    const id = isChat ? visit.chat : visit.doc;
    const item = (isChat ? chats : docs).find(entry => entry.id === id && entry.course === visit.course);
    if (!item || item.trash || item.archived || rows.some(row => row.isChat === isChat && row.item.id === id)) continue;
    rows.push({item, isChat});
  }
  return rows;
}
