/* Domain logic shared by the Personal site and its offline regression tests. */
(function (root) {
  "use strict";
  const areas = ["Work", "Habits", "Relationships", "Health", "Money", "Learning", "Other"];
  const statuses = ["Reading", "Finished", "Want to read", "Paused"];
  const kinds = ["Idea", "Highlight", "Question", "Reflection"];
  const ratings = ["Overall", "Insight", "Relevance", "Practicality", "Impact", "Reread value"];
  const intervals = [1, 6, 23, 60, 90]; // On-time reviews land on days 1, 7, 30, 90 and 180.
  const blank = () => ({ schema: 1, profile: "", books: [], notes: [], trials: [], reflections: [] });
  const dateKey = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
  const today = () => dateKey(new Date());
  function plus(date, days) {
    const d = new Date(date + "T12:00:00");
    d.setDate(d.getDate()+days);
    return dateKey(d);
  }
  const validDate = s => typeof s === "string" && /^[1-9]\d{3}-\d\d-\d\d$/.test(s) && plus(s,0) === s;
  function review(note, remembered, date) {
    if (!validDate(date) || typeof remembered !== "boolean") throw Error("Check your review date and answer.");
    const reviews = [...note.reviews, {date, remembered}];
    // Optional practice can record recall without consuming a future scheduled review.
    if (remembered && date < note.next) return {...note, reviews};
    const step = remembered ? Math.min(note.step+1, intervals.length) : 0;
    return {...note, step, next: step === intervals.length ? "" : plus(date, intervals[step]), reviews};
  }
  const outcomes = new Map([["keep","kept"], ["drop","dropped"], ["adjust","active"], ["later","active"]]);
  const nonblank = s => typeof s === "string" && s.trim().length > 0;
  function checkIn(trial, outcome, date) {
    const {decision, result, value, plan, next, principle} = outcome;
    const status = outcomes.get(decision);
    if (!status || !validDate(date)) throw Error("Check your decision and review date.");
    if (decision === "keep" && !nonblank(principle)) throw Error("Enter a principle for your playbook.");
    if (decision === "adjust" && !nonblank(plan)) throw Error("Enter the revised action.");
    if (status === "active" && (!validDate(next) || next <= date)) throw Error("Choose a future check-in date.");
    const history = [...trial.history, {date, decision, result, action:trial.action, value:decision === "later" ? 0 : value}];
    return {...trial, history, status, action:decision === "adjust" ? plan : trial.action,
      due:status === "active" ? next : "", principle:decision === "keep" ? principle : ""};
  }
  const tested = trial => trial.history.some(h=>h.decision !== "later");
  const normalize = s => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
  function matches(query, ...fields) {
    const haystack = normalize(fields.flat().filter(Boolean).join(" "));
    return normalize(query).trim().split(/\s+/).every(w=>haystack.includes(w));
  }

  // Local retrieval favours an actual use case or a successful practice over a topic label.
  const stop = new Set(("the and for are that with what how when from this about want can will have need "+
    "but not into our you your they their does still would could help keep more should").split(" "));
  function terms(text) {
    return new Set((normalize(text).match(/[\p{L}\p{N}]+/gu)||[])
      .filter(w=>!stop.has(w) && (w.length>=3 || /\p{Script=Han}/u.test(w)))
      .map(w=>w.replace(/([^s])s$/,"$1")));
  }
  function relevant(data, query) {
    const wanted=terms(query);
    const score=(...values)=>{
      const words=terms(values.flat().filter(Boolean).join(" "));
      let hits=0;
      for(const w of wanted)if(words.has(w)) hits++;
      return hits;
    };
    const trials=new Map();
    for(const t of data.trials){
      if(!trials.has(t.noteId))trials.set(t.noteId,[]);
      trials.get(t.noteId).push(t);
    }
    return data.notes.map(n=>{
      const uses=trials.get(n.id)||[];
      const practice=uses.find(t=>t.status==="kept");
      const rank=4*score(n.situation,n.tags) + 2*score(n.text) + score(n.area) +
        Math.max(0,...uses.map(t=>3*score(t.situation,t.principle,t.action,t.history.map(h=>h.result))));
      return {note:n,practice,rank};
    }).filter(r=>r.rank>0).sort((a,b)=>b.rank-a.rank || Number(!!b.practice)-Number(!!a.practice)).slice(0,5);
  }

  // Treat backups and server responses as untrusted. Never overwrite a library with a partial restore.
  function validate(data) {
    const ensure = ok => { if (!ok) throw Error("This library is incomplete or in an unsupported format."); };
    const str = (s,max=50000) => typeof s === "string" && s.length <= max;
    const obj = o => o && typeof o === "object" && !Array.isArray(o);
    const optionalDate = s => s === "" || validDate(s);
    const score = s => Number.isInteger(s) && s >= 0 && s <= 5;
    ensure(obj(data) && data.schema===1 && str(data.profile,2000));
    if (data.reflections === undefined) data.reflections=[];
    for (const collection of [data.books,data.notes,data.trials,data.reflections]) {
      ensure(Array.isArray(collection));
      const seen = new Set();
      for (const record of collection) {
        ensure(obj(record) && str(record.id,128) && /^[a-zA-Z0-9_-]+$/.test(record.id) && !seen.has(record.id));
        seen.add(record.id);
      }
    }
    const books = new Set(data.books.map(b=>b.id));
    const notes = new Map(data.notes.map(n=>[n.id,n.bookId]));
    for (const b of data.books) {
      ensure(str(b.title,200) && b.title.trim() && str(b.author,200) && str(b.category,100) && statuses.includes(b.status)
        && optionalDate(b.started) && optionalDate(b.finished) && (!b.started || !b.finished || b.started <= b.finished)
        && str(b.review) && str(b.summary) && (b.summarySource === undefined || str(b.summarySource,100))
        && obj(b.ratings) && Object.values(b.ratings).every(score));
      ensure(b.sources === undefined || (Array.isArray(b.sources)
        && b.sources.every(i=>obj(i) && str(i.text) && notes.get(i.noteId) === b.id)));
    }
    for (const n of data.notes) {
      ensure(books.has(n.bookId) && str(n.text,4000) && n.text.trim() && str(n.page,100) && str(n.situation,2000)
        && kinds.includes(n.kind) && areas.includes(n.area) && Array.isArray(n.tags) && n.tags.every(x=>str(x,300))
        && Number.isInteger(n.step) && n.step >= 0 && n.step <= intervals.length
        && (n.step === intervals.length ? n.next === "" : validDate(n.next))
        && Array.isArray(n.reviews) && n.reviews.every(v=>obj(v) && validDate(v.date) && typeof v.remembered==="boolean"));
    }
    for (const t of data.trials) {
      ensure(books.has(t.bookId) && notes.get(t.noteId) === t.bookId && str(t.action) && t.action.trim()
        && (t.situation === undefined || str(t.situation,2000))
        && str(t.measure) && str(t.recall) && str(t.principle) && ["active","kept","dropped"].includes(t.status)
        && (t.status === "kept" ? nonblank(t.principle) : t.principle === "")
        && (t.status === "active" ? validDate(t.due) : t.due === "") && Array.isArray(t.history)
        && t.history.every(h=>obj(h) && validDate(h.date) && outcomes.has(h.decision)
          && str(h.result) && str(h.action) && score(h.value) && (h.decision !== "later" || h.value === 0)));
    }
    for(const r of data.reflections) ensure(validDate(r.date) && str(r.text,4000));
    return data;
  }

  function example(date) {
    const d = blank();
    d.profile = "Make follow-ups reliable. Retain more of what I read.";
    d.books.push({id:"atomic", title:"Atomic Habits", author:"James Clear", category:"Habits", status:"Finished",
      started:plus(date,-24), finished:plus(date,-9), ratings:{Overall:4,Relevance:5}, review:"",
      summary:"Use a routine I already have as a reminder for a small new action.", sources:[]});
    d.notes.push({id:"cue", bookId:"atomic", text:"Attach the action I keep forgetting to the end of something I already do.",
      kind:"Idea", area:"Work", page:"Chapter 5", tags:["follow-up","habits"], situation:"I need to remember every seller callback.",
      step:1, next:date, reviews:[{date:plus(date,-6),remembered:true}]},
      {id:"tiny", bookId:"atomic", text:"Make the first step small enough to repeat even on a busy day.", kind:"Reflection", area:"Learning",
      page:"", tags:["reading"], situation:"I tend to forget yesterday’s reading.", step:1, next:plus(date,2),
      reviews:[{date:plus(date,-4),remembered:true}]});
    d.trials.push({id:"calls",bookId:"atomic",noteId:"cue",status:"active",action:"After agreeing on a callback, set a reminder before opening another lead.",
      measure:"How many of the next five callbacks got a reminder immediately?", recall:"What will I do before moving on to another lead?",
      due:date,history:[],principle:""},
      {id:"sentence",bookId:"atomic",noteId:"tiny",status:"kept",action:"After closing my book, say one idea from memory.",
      measure:"Can I still explain the idea tomorrow?",recall:"What do I do after closing a book?",due:"",
      history:[{date:plus(date,-1),decision:"keep",action:"After closing my book, say one idea from memory.",result:"I could explain the idea at breakfast on four of five mornings.",value:4}],
      principle:"Finish each reading session with one sentence from memory."});
    return d;
  }
  const api={areas,statuses,kinds,ratings,blank,today,plus,review,checkIn,tested,matches,relevant,validate,example};
  if (typeof module !== "undefined") module.exports=api;
  else root.BooksCore=api;
})(globalThis);
