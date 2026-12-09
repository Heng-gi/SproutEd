// Offsets refer to each field's plain text (UTF-16, the same units as DOM Range).
const fields = ["title","text","example"];

export function validSheetMarks(row) {
  if (row.marks === undefined) return true;
  if (!row.marks || typeof row.marks !== "object" || Array.isArray(row.marks)) return false;
  return Object.entries(row.marks).every(([key,ranges])=>{
    if (!fields.includes(key) || typeof row[key] !== "string" || !Array.isArray(ranges)) return false;
    let previous = -1;
    for (const pair of ranges) {
      if (!Array.isArray(pair) || pair.length!==2 || !pair.every(Number.isSafeInteger)) return false;
      const [start,end] = pair;
      if (start<=previous || start>=end || end>row[key].length) return false;
      previous=end;
    }
    return true;
  });
}

export function marksOf(row) {
  if (row.marks) return row.marks;
  // Older entries and model responses carry a single quoted phrase.
  const start = row.highlight ? row.text.indexOf(row.highlight) : -1;
  return start<0 ? {} : {text:[[start,start+row.highlight.length]]};
}

export function changeMark(row,field,start,end,erase=false) {
  const marks = {...marksOf(row)};
  const ranges = marks[field] || [];
  if (erase) {
    marks[field] = ranges.flatMap(([a,b])=>{
      if (b<=start || a>=end) return [[a,b]];
      return [...(a<start ? [[a,start]] : []), ...(b>end ? [[end,b]] : [])];
    });
  } else {
    const merged = [];
    for (const [a,b] of [...ranges,[start,end]].sort((a,b)=>a[0]-b[0])) {
      const last=merged.at(-1);
      if (last && a<=last[1]) last[1]=Math.max(last[1],b);
      else merged.push([a,b]);
    }
    marks[field]=merged;
  }
  const {highlight, ...rest} = row;
  return {...rest,marks,manual:true};
}

// Keep marks on unchanged text before/after an edit. Don't jump to a different
// occurrence of the same word when the highlighted passage itself is deleted.
export function editSheetRow(row, draft) {
  const {highlight, ...result} = draft;
  const marks = {};
  for (const [key,ranges] of Object.entries(marksOf(row))) {
    const before = row[key], after = result[key] || "";
    let left=0, right=0;
    while (left<before.length && before[left]===after[left]) left++;
    while (right<Math.min(before.length,after.length)-left && before.at(-1-right)===after.at(-1-right)) right++;
    const shift=after.length-before.length;
    const moved=ranges.flatMap(([a,b])=>{
      if (b<=left) return [[a,b]];
      if (a>=before.length-right) return [[a+shift,b+shift]];
      return [];
    });
    if (moved.length) {
      marks[key]=[];
      for (const pair of moved) {
        const last=marks[key].at(-1);
        if (last && last[1]===pair[0]) last[1]=pair[1];
        else marks[key].push([...pair]);
      }
    }
  }
  return {...result,marks,manual:true};
}
