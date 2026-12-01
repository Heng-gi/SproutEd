const active = item => item && !item.trash && !item.archived;

export function branchAncestors(chats, conversation) {
  const byId = new Map(chats.map(chat => [chat.id, chat]));
  const seen = new Set([conversation.id]);
  const result = [];
  let id = conversation.parent;
  while (id && !seen.has(id)) {
    const parent = byId.get(id);
    if (!active(parent) || parent.course !== conversation.course) break;
    result.push(parent);
    seen.add(id);
    id = parent.parent;
  }
  return result;
}

export function recentTranscript(chat, count = 6, perMessage = 600) {
  return chat.messages.slice(-count).map(message => ({
    role: message.role, text: message.text.slice(0, perMessage),
  }));
}

export function branchContext(ancestors) {
  const [parent, ...earlier] = ancestors;
  if (!parent) return null;
  let budget = 3000;
  return {
    parent: {title:parent.title, summary:parent.branchSummary?.count === parent.messages.length
      ? parent.branchSummary.text : recentTranscript(parent, 4, 450)},
    earlier: earlier.slice(0, 24).map(chat => {
      const summary = chat.branchSummary?.count === chat.messages.length
        ? chat.branchSummary.text.slice(0, 420) : recentTranscript(chat, 2, 140);
      const include = budget > 0;
      budget -= JSON.stringify(summary).length;
      return {title:chat.title?.slice(0, 80), ...(include && {summary})};
    }),
    ...(earlier.length > 24 && {omittedAncestors:earlier.length - 24}),
  };
}

export function courseDocumentIds(conversation, turns, documents) {
  const ids = new Set([conversation.doc, ...turns.flatMap(turn =>
    (turn.documents || []).filter(ref => !ref.text).map(ref => ref.id))]);
  return documents.filter(doc => active(doc) && doc.course === conversation.course && ids.has(doc.id)).map(doc => doc.id);
}

export function weaknessCandidates(state, courseId) {
  const questions = new Map(state.exercises.filter(q => q.course === courseId && !q.removedAt).map(q => [q.id, q]));
  const concepts = new Map(state.knowledge.filter(k => active(k) && k.course === courseId && !k.merged).map(k => [k.id, k.name]));
  const byTopic = new Map();
  const seen = new Set();
  const sessions = state.practice.filter(p => p.course === courseId && active(p))
    .sort((a, b) => (b.updatedAt || b.startedAt || 0) - (a.updatedAt || a.startedAt || 0)).slice(0, 20);
  for (const session of sessions) {
    for (const result of [...session.results].reverse()) {
      const q = questions.get(result.id);
      if (!q || !Number.isFinite(result.score)) continue;
      const topics = (q.knowledgeIds || []).filter(id => concepts.has(id)).map(id => [id, concepts.get(id)]);
      if (!topics.length && (q.topic || q.setName)) topics.push(["topic:" + (q.topic || q.setName), q.topic || q.setName]);
      for (const [key, label] of topics) {
        if (!byTopic.has(key)) byTopic.set(key, {key, label, attempts:0, misses:0, evidence:[]});
        const entry = byTopic.get(key);
        entry.attempts++;
        const first = !seen.has(q.id);
        if (result.score < 70) {
          entry.misses++;
          if (first && entry.evidence.length < 3) entry.evidence.push({session:session.id, question:q.id, prompt:q.prompt.slice(0, 120)});
        }
      }
      seen.add(q.id);
    }
  }
  return [...byTopic.values()].filter(row => row.evidence.length)
    .sort((a, b) => b.misses - a.misses).slice(0, 12);
}

export function courseMemory(state, course) {
  if (!active(course) || course.memoryEnabled === false) return [];
  return weaknessCandidates(state, course.id).filter(row => course.memoryDecisions?.[row.key] === "accepted");
}
