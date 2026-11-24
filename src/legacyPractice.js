// Early offline workspaces kept these exercises outside the saved course data.
const questions = [
  {
    id: "q1",
    topic: "Collective communication",
    title: "Choosing the right collective",
    prompt:
      "Which operation supports a different number of elements for each destination?",
    options: ["MPI_Alltoall", "MPI_Alltoallv", "MPI_Barrier", "MPI_Bcast"],
    answer: 1,
    explanation:
      "MPI_Alltoallv accepts per-destination counts and displacements. MPI_Alltoall uses a uniform count.",
    source: "6_MPI.pdf · p.32",
    kind: "Multiple choice",
  },
  {
    id: "q2",
    topic: "Process synchronization",
    title: "Participating in a collective",
    prompt:
      "Must a process call MPI_Alltoallv when all its send counts are zero?",
    options: [
      "No, it can skip the call",
      "Yes, all processes in the communicator participate",
      "Only the root process participates",
      "Only when receiving one element",
    ],
    answer: 1,
    explanation:
      "Collective operations involve all processes in the communicator, including processes with zero counts.",
    source: "7_MPI.pdf · p.18",
    kind: "Multiple choice",
  },
  {
    id: "q3",
    topic: "MPI_Alltoallv",
    title: "Explain displacements",
    prompt:
      "In your own words, explain how sendcounts and displacements work together.",
    options: null,
    answer: null,
    explanation:
      "Counts specify how many elements go to each destination; displacements specify the starting offset of each block in the send buffer.",
    source: "6_MPI.pdf · p.32",
    kind: "Written response",
  },
];

export function importLegacyPractice(state) {
  const original = state.documents.some(doc => doc.course === "parallel" && doc.demo && doc.id === "mpi");
  if (!original) return;
  state.exercises ||= [];
  const existing = new Set(state.exercises.map(q => q.id));
  for (const q of questions) {
    if (existing.has(q.id)) continue;
    const [name, page] = q.source.split(" · p.");
    const doc = state.documents.find(d => d.course === "parallel" && d.name === name);
    state.exercises.push({...q, course:"parallel", setId:"examples", setName:"Collective communication",
      ...(doc && {sourceDocumentId:doc.id, sourcePage:Number(page)})});
  }
}
