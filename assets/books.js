(() => {
  "use strict";
  const C = window.BooksCore;
  const {today, plus, matches, validate} = C;
  const $ = s => document.querySelector(s);
  const content = $("#content"), editor = $("#editor"), toast = $("#toast");
  const storeKey = "personal.books.v1";
  const sessionPath = "/api/books/session";
  // Only a hint to try resuming. The server checks the HttpOnly cookie on every request.
  const resumeKey = "personal.books.resume";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const uid = () => crypto.randomUUID();
  const date = s => s ? new Date(s+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric",year:s.slice(0,4)===today().slice(0,4)?undefined:"numeric"}) : "";
  const btn = (action, text, id="", style="") => `<button type="button" class="${style}" data-do="${action}" data-id="${esc(id)}">${esc(text)}</button>`;
  const options = (items,current) => items.map(v=>`<option ${v===current?"selected":""}>${esc(v)}</option>`).join("");
  const select = (name,label,items,value) => `<label>${label}<select name="${name}">${options(items,value)}</select></label>`;
  const input = (name,label,value="",max=200,hint="",extra="") => `<label>${label}<input name="${name}" value="${esc(value)}" maxlength="${max}" placeholder="${esc(hint)}" ${extra}></label>`;
  const area = (name,label,value="",hint="",max=4000,rows=3,extra="") => `<label>${label}<textarea name="${name}" rows="${rows}" maxlength="${max}" placeholder="${esc(hint)}" ${extra}>${esc(value)}</textarea></label>`;
  const book = id => data.books.find(b=>b.id===id);
  const note = id => data.notes.find(n=>n.id===id);
  const trial = id => data.trials.find(t=>t.id===id);
  const fromBook = id => data.notes.filter(n=>n.bookId===id);
  const forBook = id => data.trials.filter(t=>t.bookId===id);
  const link = id => `<a class="source" href="#book/${id}">${esc(book(id).title)}</a>`;
  const byDate = (a,b) => (a.due||a.next).localeCompare(b.due||b.next);
  const tag = t => `<span class="tag">${esc(t)}</span>`;
  const empty = (title,copy,action="") => `<section class="empty"><h2>${esc(title)}</h2><p>${esc(copy)}</p>${action}</section>`;
  let data, raw, error="", mode="device", key="", revision=0, working=false, messageTimer, filter={};
  let day=today(), resuming=false, sessionNotice="", authVersion=0;
  function notify(message) {
    toast.textContent=message;
    toast.hidden=false;
    clearTimeout(messageTimer);
    messageTimer=setTimeout(()=>toast.hidden=true,3800);
  }
  function loadDevice() {
    key=""; revision=0; mode="device"; error=""; raw=undefined;
    try {
      raw=localStorage.getItem(storeKey);
      data=raw===null ? C.blank() : validate(JSON.parse(raw));
    } catch {
      data=C.blank();
      error="This browser’s saved library could not be opened. Saving is paused to protect it. Check browser storage or download a copy in settings.";
    }
  }
  async function request(token,path="/api/books",method="GET",body) {
    if (!window.isSecureContext) throw Error("Use HTTPS or localhost to connect.");
    const version=authVersion;
    const headers={"X-Books-Client":"1"};
    if(token)headers.Authorization="Bearer "+token;
    if(body)headers["Content-Type"]="application/json";
    const ctrl=new AbortController();
    const timer=setTimeout(()=>ctrl.abort(),path===sessionPath?15000:50000);
    let response,result;
    try {
      response=await fetch(path,{method,headers,cache:"no-store",redirect:"error",
        credentials:token && path!==sessionPath?"omit":"same-origin",signal:ctrl.signal,body:body?JSON.stringify(body):undefined});
      result=await response.json().catch(()=>null);
    } catch { throw Error("Couldn’t reach the private server. Reconnect to check the latest saved copy."); }
    finally { clearTimeout(timer); }
    if(version!==authVersion) throw Error("This browser disconnected from the private library.");
    if(response.status===409) throw Error("The library changed on another device. Copy your edits, then refresh the library before saving.");
    if(response.status===401) throw Object.assign(Error(token?"The key wasn’t accepted. Check your private Books key.":"Your session expired. Reconnect with your Books key."),{status:401});
    if(response.status===413) throw Error("Too much text. Shorten your notes or send fewer of them.");
    if(!response.ok || !result) throw Error((method==="POST" && result?.error) || "Private sync is unavailable here. You can continue using this browser’s library.");
    if(path===sessionPath && method!=="GET" && result.ok!==true)throw Error("Couldn’t update the remembered session.");
    if((method==="GET" || method==="PUT") && (!Number.isSafeInteger(result.revision) || !(result.data || (result.data===null && result.revision===0)))) throw Error("Unexpected private library response.");
    return result;
  }
  function wantsResume() {
    try { return localStorage.getItem(resumeKey)==="1"; }
    catch { return false; }
  }
  function clearResume() {
    try { localStorage.removeItem(resumeKey); } catch { /* Cookies still require a valid server session. */ }
  }
  function openPrivate(snapshot,token="") {
    data=validate(snapshot.data||C.blank());
    revision=snapshot.revision;
    mode="private"; key=token; error=""; sessionNotice=""; filter={};
    editor.close();
  }
  async function remember(token) {
    await request(token,sessionPath,"POST",{remember:true});
    try {
      // Confirm cookies actually work before discarding the in-memory key.
      const snapshot=await request("",sessionPath);
      validate(snapshot.data||C.blank());
      localStorage.setItem(resumeKey,"1");
      return snapshot;
    } catch(e) {
      await request("",sessionPath,"DELETE");
      throw Error("Couldn’t remember this browser. Allow cookies and site storage or connect for this tab only.");
    }
  }
  async function resume() {
    resuming=true;
    $("main").inert=true;
    content.innerHTML='<p role="status">Opening your private library…</p>';
    try {
      openPrivate(await request("",sessionPath));
    } catch(e) {
      loadDevice();
      if(e.status===401) {
        clearResume();
        sessionNotice="Your private session ended. You’re viewing this browser’s library.";
      } else if(wantsResume()) {
        sessionNotice="Couldn’t open the private library. Changes here go only to this browser.";
      }
    } finally {
      resuming=false;
      $("main").inert=false;
      render();
    }
  }
  function returnToDevice() {
    authVersion++;
    loadDevice();sessionNotice="";filter={};editor.close();goto("today");render();
  }
  async function disconnect() {
    if((mode==="private" && !key)||wantsResume()) {
      try { await request("",sessionPath,"DELETE"); }
      catch { throw Error("Couldn’t sign out. Check your connection and try Disconnect again."); }
      clearResume();
    }
    returnToDevice();
    notify("Disconnected from the private library");
  }
  async function save(mutator, message="Saved", restoring=false) {
    const copy=structuredClone(data);
    mutator(copy);
    validate(copy);
    if(mode==="device") {
      if(error && (!restoring || raw===undefined)) throw Error(error);
      try {
        if (localStorage.getItem(storeKey)!==raw) throw Error("stale");
        const serialized=JSON.stringify(copy);
        localStorage.setItem(storeKey,serialized);
        raw=serialized;
        error="";
      } catch(e) {
        throw Error(e.message==="stale" ? "Another tab saved changes. Copy your edits and reload before saving." : "Browser storage is full or disabled. Your last save is unchanged.");
      }
    } else if(mode==="private") {
      const snapshot=await request(key,"/api/books","PUT",{baseRevision:revision,data:copy});
      validate(snapshot.data);
      revision=snapshot.revision;
    }
    data=copy;
    if(editor.open)editor.close();
    render();
    notify(mode==="sample"?"Sample updated for this visit":message);
  }
  function goto(hash) {
    if(location.hash==="#"+hash) render();
    else location.hash=hash;
  }
  function cover(b,size="") {
    const theme=Array.from(b.title).reduce((n,c)=>n+c.codePointAt(0),0)%6;
    return `<div class="cover c${theme} ${size}" aria-hidden="true"><b>${esc(b.title)}</b><span></span><small>${esc(b.author)}</small></div>`;
  }
  function bookCard(b) {
    const count=fromBook(b.id).length;
    return `<a href="#book/${b.id}" class="book-card panel">${cover(b)}
      <div><span class="eyebrow">${esc(b.status)}</span><h3>${esc(b.title)}</h3>
      <p>${esc(b.author||b.category)}</p><div class="meta">${b.ratings.Overall?`<span class="gold">★ ${b.ratings.Overall}/5</span> · `:""}${count} note${count===1?"":"s"}</div></div></a>`;
  }
  function noteCard(n,showBook=true) {
    const hasTrial=data.trials.find(t=>t.noteId===n.id && t.status==="active");
    return `<article class="panel note" id="note-${n.id}">
      <div class="between"><div class="row">${tag(n.area)}<span class="meta">${esc(n.kind)}${n.page?" · "+esc(n.page):""}</span></div>${btn("edit-note","Edit note",n.id,"plain")}</div>
      <p class="text ${n.kind==="Highlight"?"quote":""}">${esc(n.text)}</p>
      ${n.situation?`<p class="situation"><strong>My situation</strong> ${esc(n.situation)}</p>`:""}
      ${n.tags.length?`<p class="meta">${n.tags.map(t=>"#"+esc(t)).join("  ")}</p>`:""}
      ${showBook?link(n.bookId):""}
      <div class="between rule"><span class="meta">${n.next?"Review "+date(n.next):"Reviews complete"}</span>
      <div class="row">${btn("recall","Recall",n.id,"plain")}${hasTrial?btn("check","Check in",hasTrial.id):btn("plan","Try this idea",n.id)}</div></div>
    </article>`;
  }
  function trialCard(t,hideBook=false) {
    const active=t.status==="active", kept=t.status==="kept", last=t.history.at(-1);
    return `<article class="panel trial">
      <div class="between"><span class="eyebrow ${active && t.due<=today()?"due":""}">${active?(t.due<=today()?"Check-in due":"Check in "+date(t.due)):kept?"In my playbook":"Dropped"}</span>${tag(note(t.noteId).area)}</div>
      <h3>${esc(kept?t.principle:t.action)}</h3>
      ${active?`<p class="text">${esc(t.measure)}</p>`:`<p class="text">${esc(last?.result)}</p>`}
      ${!hideBook?link(t.bookId):""}
      <div class="row">${active?btn("check","Check in",t.id,"primary"):""}${btn("history","View details",t.id,"plain")}</div>
    </article>`;
  }
  function firstVisit() {
    return `<section class="welcome">
      <div><div class="eyebrow">Your reading journal</div>
      <h1>Start with a book<br>you remember.</h1>
      <p>What’s one idea you’d like to use this week? Save it, try it, and come back to see how it worked.</p>
      <div class="row">${btn("add-book","Add my first book","","primary")}${mode==="device"?btn("sample","Explore a sample →","","plain"):""}</div></div>
      <div class="drawing" aria-hidden="true">
        <svg viewBox="0 0 350 280" fill="none">
          <circle cx="190" cy="134" r="117" fill="#d8e9dd"/>
          <path d="M92 67h180v167H92z" fill="#9dbcae" transform="rotate(7 92 67)"/>
          <g transform="rotate(-8 170 160)">
            <rect x="72" y="34" width="156" height="207" rx="8" fill="#174e45"/>
            <rect x="78" y="220" width="152" height="17" rx="6" fill="#fff4d8"/>
            <path d="M86 226h144m-144 5h144" stroke="#c7b794"/>
            <rect x="72" y="31" width="164" height="191" rx="7" fill="#246659"/>
            <path d="M88 32v189" stroke="#164b41" stroke-width="4"/>
            <g stroke="#efcb80" stroke-width="1.8"><circle cx="161" cy="115" r="47"/><circle cx="161" cy="115" r="37"/><circle cx="161" cy="115" r="27"/></g>
            <path d="M106 221v33l10-8 10 8v-33" fill="#d36b42"/>
          </g>
          <g transform="rotate(11 232 155)">
            <rect x="165" y="84" width="126" height="153" rx="3" fill="#bca785" opacity=".36"/>
            <rect x="161" y="79" width="126" height="153" rx="3" fill="#fffcf1"/>
            <path d="M178 105h49m-49 24h90m-90 13h72m-72 13h85m-85 13h62" stroke="#95b1a6" stroke-width="3"/>
            <path d="M178 105h47" stroke="#174e45" stroke-width="5"/>
            <path d="M179 194l5 6 11-13" stroke="#c25e36" stroke-width="4"/><path d="M202 196h57" stroke="#95b1a6" stroke-width="3"/>
          </g>
          <path d="M290 38v32M274 54h32m-253 82v22m-11-11h22" stroke="#ae6338" stroke-width="3"/>
        </svg>
      </div></section>
      <div class="intro"><div><span>01</span><h3>Capture an idea</h3><p>A line in your own words is enough.</p></div>
      <div><span>02</span><h3>Put it to work</h3><p>Choose a real situation and a small action.</p></div>
      <div><span>03</span><h3>Keep what helps</h3><p>Build a playbook from your results.</p></div></div>`;
  }
  function todayView() {
    if(!data.books.length) return firstVisit();
    const due=data.notes.filter(n=>n.next && n.next<=today()).sort(byDate);
    const active=data.trials.filter(t=>t.status==="active").sort(byDate);
    const latest=data.books.find(b=>b.status==="Reading")||data.books[0];
    const upcoming=data.notes.filter(n=>n.next>today()).sort(byDate)[0];
    const unused=data.notes.find(n=>!data.trials.some(t=>t.noteId===n.id));
    const history=data.notes.flatMap(n=>n.reviews);
    const countIdeas=trials=>new Set(trials.map(t=>t.noteId)).size;
    const metrics=[[data.books.filter(b=>b.status==="Finished").length,"Books finished"],[data.notes.length,"Notes"],
      [countIdeas(data.trials.filter(C.tested)),"Ideas tested"],[data.trials.filter(t=>t.status==="kept").length,"Practices kept"],
      [history.length?Math.round(history.filter(v=>v.remembered).length*100/history.length)+"%":"—","Recalled unaided"]];
    return `<div class="heading"><div><div class="eyebrow">${new Date().toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"})}</div><h1>Today</h1></div>${btn("capture","＋ Quick note","","primary")}</div>
      <div class="columns"><div class="stack">
        <section class="feature"><div class="eyebrow">${due.length?due.length+" due for recall":"Recall"}</div>
        ${due.length?`<h2>What do you remember from <em>${esc(book(due[0].bookId).title)}</em>?</h2>
          <p>Try to explain the idea before you look at your note.</p>${btn("recall","Review now →",due[0].id,"primary")}`:
          upcoming?`<h2>You’re caught up.</h2><p>Your next review is ${date(upcoming.next)}.</p>${btn("recall","Practice early",upcoming.id)}`:
          `<h2>What’s one idea worth remembering?</h2><p>Write it down while it’s fresh. Your first review is tomorrow.</p>${btn("capture","Capture an idea","","primary")}`}
        </section>
        ${data.notes.length?`<form class="panel" id="find-ideas">
          <label for="challenge">What are you dealing with?</label>
          <div class="row"><input id="challenge" maxlength="500" autocomplete="off" required placeholder="e.g. I keep missing seller callbacks">
          <button type="submit">Find ideas</button></div>
          <p class="meta">Match keywords in your notes, experiments and playbook.</p>
        </form>`:""}
        <div class="between"><h2>In practice</h2><a href="#practice">See all →</a></div>
        ${active.slice(0,3).map(t=>trialCard(t)).join("") || (unused?`<article class="panel stack"><p class="text">${esc(unused.text)}</p>${link(unused.bookId)}<div>${btn("plan","Plan an experiment",unused.id,"primary")}</div></article>`:
          empty("Ready for a new experiment?","Choose an idea from your notes to try this week.",'<a href="#notes">Browse notes →</a>'))}
      </div><div class="stack">
        <h2>On your shelf</h2>${bookCard(latest)}
        <section class="panel"><h3>Your progress</h3>${metrics.map(([n,title])=>`<div class="metric"><span>${title}</span><b>${n}</b></div>`).join("")}</section>
        <section class="panel stack"><h3>Weekly reflection</h3>
        <p>${data.reflections.length?esc(data.reflections[0].text):"What changed this week because of something you read?"}</p>
        <div>${btn("reflect",data.reflections.length?"Review reflections":"Write a reflection")}</div></section>
      </div></div>`;
  }

  function showMatches(query) {
    const found=C.relevant(data,query);
    modal("Ideas for this situation",`<p class="text">${esc(query)}</p>${found.map(({note:n,practice})=>{
      const active=data.trials.find(t=>t.noteId===n.id && t.status==="active");
      return `<section class="stack rule">
        <div class="between"><strong>${esc(book(n.bookId).title)}</strong>${tag(n.area)}</div>
        <p class="text">${esc(n.text)}</p>
        ${practice?`<div class="callout"><b>From my playbook</b><p>${esc(practice.principle)}</p>
          <p>${esc(practice.history.at(-1)?.result)}</p></div>`:""}
        <div class="row">${active?btn("history","View current experiment",active.id):btn("use-match","Apply here",n.id)}
          ${btn("open-book","Open book",n.bookId,"plain")}</div></section>`;
    }).join("") || "<p>No matching ideas yet. Try a topic or a few specific words from your notes.</p>"}`);
    editor.querySelectorAll('[data-do="use-match"]').forEach(b=>{
      b.onclick=e=>{e.stopPropagation(); run(()=>plan(note(b.dataset.id),null,query));};
    });
  }

  function bookView(b) {
    const notes=fromBook(b.id), trials=forBook(b.id);
    const sources=(b.sources||[]).filter(i=>note(i.noteId)?.bookId===b.id);
    return `<div class="heading"><a href="#library">← Library</a>${btn("edit-book","Edit book",b.id)}</div>
      <div class="book-hero">${cover(b,"large")}<div class="stack">
        <div class="row">${tag(b.status)}<span class="meta">${esc(b.category)}</span></div>
        <h1>${esc(b.title)}</h1><p>${esc(b.author)}${b.finished?" · Finished "+date(b.finished):""}</p>
        <div class="row">${b.ratings.Overall?`<span class="gold" aria-label="${b.ratings.Overall} out of 5">${"★".repeat(b.ratings.Overall)+"☆".repeat(5-b.ratings.Overall)}</span>`:""}
        ${btn("rate",b.ratings.Overall?"View ratings":"Rate book",b.id,"plain")}
        ${btn("jump-summary","Summary ↓",b.id,"plain")}</div>
        </div></div>
      <div class="columns"><div class="stack">
        <div class="between"><h2>Notes · ${notes.length}</h2>${btn("add-note","＋ Add note",b.id,"primary")}</div>
        ${notes.map(n=>noteCard(n,false)).join("") || empty("What stayed with you?","Capture a point you agree with, a question, or something to test.",btn("add-note","Write my first note",b.id))}
      </div><div class="stack">
        <section class="panel stack" id="book-summary"><div class="between"><h2>Summary</h2>${btn("summary","Edit summary",b.id,"plain")}</div>
        ${b.summary?`<div class="meta">${esc(b.summarySource||"My summary")}</div><p class="text">${esc(b.summary)}</p>`:"<p>Write a summary or build a draft from your notes.</p>"}
        ${sources.length?`<details><summary>Source notes</summary>${sources.map(i=>`<p>${btn("view-note",i.text,i.noteId,"plain")}</p>`).join("")}</details>`:""}
        ${notes.length?btn("digest","Summarize my notes",b.id):""}</section>
        ${b.review?`<section class="panel stack"><h3>My review</h3><p class="text">${esc(b.review)}</p></section>`:""}
        <h2>Experiments</h2>${trials.map(t=>trialCard(t,true)).join("")||"<p>Choose “Try this idea” on a note to get started.</p>"}
      </div></div>`;
  }
  function listing(page) {
    const titles={library:"My library",notes:"All notes",practice:"Practice",playbook:"My playbook"};
    const categories=[...new Set(data.books.map(b=>b.category).filter(Boolean))].sort();
    const fields=page==="library"?["All statuses",...C.statuses]:page==="practice"?["All experiments","Active","Kept","Dropped"]:["All areas",...C.areas];
    const placeholder={library:"Title, author or category",notes:"Topic, tag, situation or book",practice:"Action, situation or result",playbook:"Find a principle or problem"}[page];
    return `<div class="heading"><h1>${titles[page]}</h1>${page==="notes"&&data.books.length?btn("capture","＋ Quick note","","primary"):page==="practice"?'<a href="#notes">Choose an idea →</a>':""}</div>
      <div id="filters" class="filters">
      <input type="search" id="search" aria-label="Search ${page}" placeholder="${placeholder}" value="${esc(filter.q)}">
      <select aria-label="Filter ${page}" id="scope">${options(fields,filter.scope)}</select>
      ${page==="library"&&categories.length?`<select id="category" aria-label="Category"><option value="">All categories</option>${options(categories,filter.category)}</select>`:""}
      </div><div id="results"></div>`;
  }
  function results(page) {
    const {q="",scope="",category=""}=filter;
    const any=!scope || scope.startsWith("All ");
    let cards=[],fallback;
    if(page==="library") {
      cards=data.books.filter(b=>(any||b.status===scope) && (!category||category===b.category) &&
        matches(q,b.title,b.author,b.category,b.summary,b.review)).map(bookCard);
      fallback=empty("Your shelf is ready.","Start with a favorite or the book you’re reading now.",btn("add-book","Add a book","","primary"));
    } else if(page==="notes") {
      cards=data.notes.filter(n=>{
        const b=book(n.bookId);
        return (any||n.area===scope) && matches(q,b.title,b.author,n.text,n.area,n.situation,n.tags,n.page,n.kind);
      }).map(n=>noteCard(n));
      fallback=empty("Capture your first idea.","Save a passage or put the idea in your own words.",data.books.length?btn("capture","New note"):btn("add-book","Add a book"));
    } else {
      const keep=page==="playbook";
      cards=data.trials.filter(t=>{
        const n=note(t.noteId);
        return (keep?t.status==="kept" && (any||n.area===scope):any||t.status===scope.toLowerCase()) &&
          matches(q,book(t.bookId).title,n.text,n.situation,n.area,n.tags,t.action,t.situation,t.measure,t.principle,t.history.map(h=>h.result));
      }).sort((a,b)=>(a.due||"z").localeCompare(b.due||"z")).map(t=>trialCard(t));
      fallback=keep?empty("What worked for you?","When an experiment helps, select Keep at check-in to save a principle here.",'<a href="#practice">See experiments →</a>'):
        empty("Try one idea this week.","Choose a note and give yourself a chance to test it.",'<a href="#notes">Choose a note →</a>');
    }
    $("#results").innerHTML=cards.length?`<div class="grid ${page}">${cards.join("")}</div>`:
      (q||!any||category)?empty("No matches","Try a shorter search or a different filter.",btn("reset","Clear filters")):fallback;
  }
  function render() {
    if(resuming)return;
    const [requested,id]=(location.hash.slice(1)||"today").split("/");
    const page=["today","library","book","notes","practice","playbook"].includes(requested)?requested:"today";
    $("#account").textContent=mode==="device"?"This browser ⚙":mode==="private"?"Private library ⚙":"Sample ⚙";
    $("#notice").hidden=mode!=="sample"&&!error&&!sessionNotice;
    $("#notice").innerHTML=mode==="sample"?`<span>Sample library · Changes disappear when you leave the sample.</span>${btn("exit","Exit sample")}`:
      esc(error||sessionNotice)+(sessionNotice?(wantsResume()?btn("retry","Retry private library")+btn("disconnect","Disconnect"):btn("connect","Reconnect")):"");
    document.querySelectorAll(".tabs a").forEach(a=>{
      if(a.hash==="#"+(page==="book"?"library":page)) a.setAttribute("aria-current","page");
      else a.removeAttribute("aria-current");
    });
    if(page==="today") {
      content.innerHTML=todayView();
      const finder=$("#find-ideas");
      if(finder)finder.onsubmit=e=>{e.preventDefault();showMatches($("#challenge").value.trim());};
    }
    else if(page==="book") content.innerHTML=book(id)?bookView(book(id)):empty("Book unavailable","It may be in a different library.",'<a href="#library">Go to my library →</a>');
    else {
      content.innerHTML=listing(page);
      const update=()=>{
        filter={q:$("#search").value,scope:$("#scope").value,category:$("#category")?.value||""};
        results(page);
      };
      $("#filters").oninput=update;
      update();
    }
    day=today();
  }
  // A single modal owns the current draft. Failed saves always leave it editable.
  function modal(title,html,submit="",onSave=null) {
    editor.innerHTML=`<form autocomplete="off"><div class="between"><h2 id="dialog-title">${esc(title)}</h2>
      <button type="button" class="close" aria-label="Close" data-do="close">×</button></div>
      ${html}<p role="alert" hidden></p>
      ${submit?`<footer>${btn("close","Cancel","","plain")}<button class="primary" type="submit">${esc(submit)}</button></footer>`:""}
    </form>`;
    const form=editor.querySelector("form");
    form.onsubmit=e=>{
      e.preventDefault();
      const values=Object.fromEntries(Array.from(new FormData(form),([k,v])=>[k,typeof v==="string"?v.trim():v]));
      if(onSave) run(()=>onSave(values,form));
    };
    if(!editor.open) editor.showModal();
    editor.scrollTop=0;
    const focus=form.querySelector("[autofocus]")||form.querySelector("input:not([type=radio]),textarea")||form.querySelector("button");
    focus?.focus({preventScroll:true});
    return form;
  }
  function fail(message) {
    const el=editor.querySelector('[role="alert"]');
    if(!editor.open || !el) return notify(message);
    el.textContent=message; el.hidden=false;
    el.scrollIntoView({block:"nearest"});
  }
  async function run(fn) {
    if(working) return;
    working=true;
    document.body.classList.add("busy");
    const original=editor.firstElementChild;
    if(original)original.inert=true;
    try { await fn(); }
    catch(e) { fail(e.message||"Could not complete this change."); }
    finally {
      working=false;
      document.body.classList.remove("busy");
      if(original)original.inert=false;
    }
  }
  function bookEditor(b) {
    const f=modal(b?"Edit book":"Add a book",`
      ${input("title","Title",b?.title,200,"Book title","required autofocus")}
      <div class="pair">${input("author","Author",b?.author)}${select("status","Status",C.statuses,b?.status)}</div>
      ${input("category","Category",b?.category,100,"e.g. Personal growth")}
      ${!b?area("idea","One idea I remember (optional)","","Even a rough thought is helpful.",4000,3):""}
      <details ${b?"open":""}><summary>Reading dates</summary><div class="pair">
      ${input("started","Started",b?.started,10,"",'type="date"')}${input("finished","Finished",b?.finished,10,"",'type="date"')}</div></details>
      ${b?btn("delete-book","Delete book",b.id,"danger plain"):""}`,b?"Save changes":"Add book",async v=>{
      if(!v.title) throw Error("Enter a book title.");
      if(v.started && v.finished && v.finished<v.started) throw Error("The finish date must follow the start date.");
      const {idea,...updates}=v;
      const id=b?.id||uid();
      await save(d=>{
        if(b)Object.assign(d.books.find(x=>x.id===id),updates);
        else {
          d.books.unshift({id,...updates,ratings:{},summary:"",review:""});
          if(idea)d.notes.unshift(newNote(id,idea));
        }
      },"Book saved");
      goto("book/"+id);
    });
    f.elements.status.onchange=()=>{
      if(f.elements.status.value!=="Finished") f.elements.finished.value="";
    };
    f.elements.finished.onchange=()=>{
      if(f.elements.finished.value)f.elements.status.value="Finished";
    };
  }
  function stars(name,title,current=0) {
    return `<div class="starrow"><span>${esc(title)}</span><div class="stars" role="group" aria-label="${esc(title)}">
      <input type="hidden" name="${esc(name)}" value="${current}">
      ${[1,2,3,4,5].map(n=>`<button data-score="${n}" type="button" aria-label="${n} stars" aria-pressed="${current===n}">${n<=current?"★":"☆"}</button>`).join("")}</div></div>`;
  }
  function rate(b) {
    const tested=forBook(b.id).some(C.tested);
    modal("Rate this book",`<p>${esc(b.title)} · Tap a selected star again to clear.</p>
      <div>${C.ratings.map(name=>name==="Impact"&&!tested?'<div class="starrow"><span>Impact</span><span class="meta">Untested</span></div>':stars(name,name,b.ratings[name])).join("")}</div>
      ${area("review","My review",b.review,"What would I tell someone about this book?")}`,"Save ratings",v=>save(d=>{
      const target=d.books.find(x=>x.id===b.id);
      target.ratings=Object.fromEntries(C.ratings.filter(k=>v[k]).map(k=>[k,Number(v[k])]));
      target.review=v.review;
    },"Ratings saved"));
  }
  function newNote(bookId,text) {
    return {id:uid(),bookId,text,kind:"Idea",page:"",tags:[],area:"Other",situation:"",step:0,next:plus(today(),1),reviews:[]};
  }
  function noteEditor(b,n) {
    const list=`<label>Book<select name="bookId">${data.books.map(o=>`<option value="${o.id}" ${o.id===b?.id?"selected":""}>${esc(o.title)}</option>`).join("")}</select></label>`;
    modal(n?"Edit note":"Capture a note",`${b?`<p>${esc(b.title)}</p>`:list}
      ${area("text","Note",n?.text,"What do you want to remember?",4000,4,"required autofocus")}
      ${area("situation","Where could this help?",n?.situation,"A specific decision, habit or conversation…",2000,2)}
      <div class="pair">${select("kind","Type",C.kinds,n?.kind)}${select("area","Life area",C.areas,n?.area||"Other")}</div>
      <div class="pair">${input("page","Chapter or page",n?.page,100)}${input("tags","Tags",n?.tags.join(", "),300,"Separate with commas")}</div>
      ${n?btn("delete-note","Delete note",n.id,"plain danger"):""}`,"Save note",async v=>{
      if(!v.text)throw Error("Write a note first.");
      const id=b?.id||v.bookId;
      const tags=[...new Set(v.tags.split(/[,，]/).map(t=>t.trim()).filter(Boolean))];
      await save(d=>{
        if(n)Object.assign(d.notes.find(x=>x.id===n.id),v,{tags});
        else d.notes.unshift({...newNote(id,v.text),...v,tags});
      },n?"Note saved":"Note saved · Review tomorrow");
      if(!n && !b)goto("book/"+id);
    });
  }
  function removeRecord(b,n) {
    const trials=n?data.trials.filter(t=>t.noteId===n.id):forBook(b.id);
    if(n && trials.length) throw Error("This note is the source for an experiment. Keep the source or edit its text.");
    const desc=n?"Delete this note and its review history?":`Delete “${b.title}” and all its notes (${fromBook(b.id).length}), experiments and playbook entries (${trials.length})?`;
    modal(n?"Delete note":"Delete book",`<p>${esc(desc)} This cannot be undone.</p>`,"Delete",async()=>{
      await save(d=>{
        if(n) {
          d.notes=d.notes.filter(x=>x.id!==n.id);
          const target=d.books.find(x=>x.id===n.bookId);
          target.sources=(target.sources||[]).filter(i=>i.noteId!==n.id);
        } else {
          d.books=d.books.filter(x=>x.id!==b.id);
          d.notes=d.notes.filter(x=>x.bookId!==b.id);
          d.trials=d.trials.filter(x=>x.bookId!==b.id);
        }
      },"Deleted");
      if(!n)goto("library");
    });
  }

  function summaryEditor(b,draft) {
    const sources=draft?.ideas||b.sources||[];
    const label=draft?(draft.source==="ai"?"AI draft from my notes":"Excerpts from my notes"):"My summary";
    const n=draft?.experiment?.noteId;
    modal(draft?"Review summary":"My summary",`
      <p>${esc(b.title)} · ${label}</p>
      ${area("summary","Book summary",draft?.summary??b.summary,"What is the main argument? What will you remember?",12000,6)}
      ${draft && b.summary?`<details><summary>Saving replaces your previous summary</summary><p class="text">${esc(b.summary)}</p></details>`:""}
      ${draft?.source==="ai"?`<h3>Check the sources</h3>${sources.map(i=>`<details><summary>${esc(i.text)}</summary><p class="text">${esc(note(i.noteId)?.text)}</p></details>`).join("")}`:""}
      ${draft&&n?`<div class="callout"><b>Suggested experiment</b><p>${esc(draft.experiment.action)}</p></div>
      <label class="inline"><input type="checkbox" name="plan"> Review the experiment after saving</label>`:""}`,
      "Save summary",async v=>{
        await save(d=>Object.assign(d.books.find(o=>o.id===b.id),{summary:v.summary,summarySource:label,sources:v.summary?sources:[]}),"Summary saved");
        if(v.plan && n)plan(note(n),draft.experiment,draft.situation);
      });
  }
  function assistantInput(b,notes,situation,profile) {
    return {title:b.title,notes:notes.map(({id,text})=>({id,text})),area:notes[0].area,situation,profile};
  }
  function digest(b,selected,context) {
    const notes=selected?[selected]:fromBook(b.id);
    const f=modal(selected?"Personalize this experiment":"Summarize my notes",`
      <p>${esc(b.title)} · ${notes.length} note${notes.length===1?"":"s"}</p>
      ${area("situation","What are you dealing with?",context??notes[0].situation,"I want to use this idea when…",2000,3)}
      ${data.profile?`<label class="inline"><input type="checkbox" name="personal"> Include my profile</label><details><summary>View profile</summary><p class="text">${esc(data.profile)}</p></details>`:""}
      <p class="meta">The local option picks excerpts from your notes and suggests a practice using templates. It stays in this browser.</p>
      ${mode==="private"?`<div class="callout"><p>“Use AI” sends this title, ${notes.length} note${notes.length===1?"":"s"}, life area, situation and any selected profile to OpenAI through your private server. Review the draft before saving.</p>
        <button type="button" id="ai-draft">Use AI</button></div>`:'<p class="meta">For AI drafting, connect a private library with AI enabled in settings.</p>'}`,
      selected?"Suggest locally":"Draft locally",v=>generate(v,false));
    const ai=f.querySelector("#ai-draft");
    if(ai) ai.onclick=()=>run(()=>generate(Object.fromEntries(new FormData(f)),true));
    async function generate(v,useAI) {
      const payload=assistantInput(b,notes,v.situation.trim(),v.personal?data.profile:"");
      if(selected) payload.noteId=selected.id;
      let output;
      if(useAI) {
        if(notes.length>50 || notes.reduce((n,x)=>n+x.text.length,0)>40000)throw Error("AI accepts 50 notes or 40,000 characters. Use the local draft or try one note.");
        ai.textContent="Drafting…";
        try { output=await request(key,"/api/books/assist","POST",payload); }
        finally { ai.textContent="Use AI"; }
      } else output=window.BooksAssistant.local(payload);
      if(!output.summary || !output.experiment || !notes.some(n=>n.id===output.experiment.noteId))throw Error("No usable draft. Try adding more detail.");
      if(selected) plan(selected,output.experiment,payload.situation);
      else summaryEditor(b,{...output,situation:payload.situation});
    }
  }
  function plan(n,suggestion,situation=n.situation) {
    const existing=data.trials.find(t=>t.noteId===n.id && t.status==="active");
    if(existing)return history(existing);
    const draft=suggestion||window.BooksAssistant.local(assistantInput(book(n.bookId),[n],situation,data.profile)).experiment;
    const active=data.trials.filter(t=>t.status==="active").length;
    modal("Try this idea",`<div class="callout"><p>${esc(n.text)}</p></div>
      ${area("situation","My situation",situation,"Where could I apply this?",2000,2)}
      ${active>=3?'<p>You already have three or more experiments in progress. Consider finishing one before starting another.</p>':""}
      <div class="between"><span class="meta">${suggestion?"Suggested draft":"Local suggestion"} · Edit freely</span>${btn("personalize","Personalize",n.id,"plain")}</div>
      ${area("action","What will I do, and when?",draft.action,"After I…, I will…",2000,3,"required")}
      ${area("measure","How will I know it helped?",draft.measure,"",2000,2,"required")}
      ${area("recall","Question to ask at check-in",draft.recall,"",1000,2,"required")}
      ${input("due","Check-in date",plus(today(),7),10,"",`type="date" min="${today()}" required`)}`,
      "Start experiment",async v=>{
        if(!v.action||!v.measure||!v.recall)throw Error("Enter an action, a measure and a recall question.");
        await save(d=>d.trials.unshift({id:uid(),bookId:n.bookId,noteId:n.id,status:"active",...v,history:[],principle:""}),"Experiment started");
        goto("practice");
      });
  }
  function recall(n) {
    const topic=n.tags[0]||(n.area==="Other"?"":n.area.toLowerCase());
    const prompt=n.situation?"Which idea could help here?":topic?`What do you remember about ${topic} from this book?`:"Which idea did you want to remember from this book?";
    modal("Recall from memory",`<div class="eyebrow">${esc(book(n.bookId).title)} ${esc(n.page)}</div>
      <h3>${esc(prompt)}</h3>${n.situation?`<p>${esc(n.situation)}</p>`:""}
      ${area("memory","Say it aloud or jot it down","","Try before revealing the note. This scratch space isn’t saved.",2000,3)}
      ${btn("reveal","Reveal note",n.id,"primary")}
      <div id="answer" class="stack" hidden><div class="callout text">${esc(n.text)}</div><p>Did you remember the idea unaided?</p>
        <div class="row">${btn("forgot","Review tomorrow",n.id)}${btn("remember","I remembered",n.id,"primary")}</div></div>`);
  }
  function check(t) {
    const f=modal("Check in",`<span class="eyebrow">${esc(book(t.bookId).title)}</span>
      <h3>${esc(t.recall)}</h3><p>Try answering from memory.</p>
      ${btn("reveal","Reveal my plan",t.id,"primary")}
      <div id="answer" class="stack" hidden><div class="callout"><p>${esc(t.action)}</p><p>${esc(t.measure)}</p></div>
      ${select("decision","What happened?",["Keep","Adjust","Drop","No chance yet"])}
      ${area("result","What did you notice?","","A result or an example…",3000,3)}
      ${stars("value","Usefulness")}
      ${area("principle","Save this principle to my playbook",t.action,"",2000,2)}
      ${area("plan","Revised action",t.action,"",2000,2)}
      ${input("next","Next check-in",plus(today(),7),10,"",`type="date" min="${plus(today(),1)}"`)}</div>`,"Save check-in",async v=>{
      if($("#answer").hidden)throw Error("Reveal the plan before recording a result.");
      const decision={"No chance yet":"later",Keep:"keep",Adjust:"adjust",Drop:"drop"}[v.decision];
      if(decision!=="later"&&!v.result)throw Error("Add a short observation so you can remember what happened.");
      const outcome={...v,decision,value:Number(v.value)};
      await save(d=>{
        const i=d.trials.findIndex(x=>x.id===t.id);
        d.trials[i]=C.checkIn(t,outcome,today());
      },decision==="keep"?"Added to playbook":"Check-in saved");
      if(decision==="keep")goto("playbook");
    });
    f.querySelector("footer").hidden=true;
    const field=f.elements.decision;
    field.onchange=()=>{
      f.elements.principle.parentElement.hidden=field.value!=="Keep";
      f.elements.plan.parentElement.hidden=field.value!=="Adjust";
      f.elements.next.parentElement.hidden=!["Adjust","No chance yet"].includes(field.value);
      f.elements.next.disabled=f.elements.next.parentElement.hidden;
      f.querySelector(".starrow").hidden=field.value==="No chance yet";
    };
    field.onchange();
  }
  function history(t) {
    const n=note(t.noteId);
    modal("Experiment details",`${t.principle?`<div class="eyebrow">In my playbook</div><h3>${esc(t.principle)}</h3>`:""}
      <h3>${esc(t.action)}</h3><p>${esc(t.measure)}</p>
      <div class="callout"><strong>${esc(book(t.bookId).title)}</strong><p class="text">${esc(n.text)}</p>${(t.situation??n.situation)?`<p>${esc(t.situation??n.situation)}</p>`:""}</div>
      ${t.history.slice().reverse().map(h=>`<div class="stack rule"><div class="eyebrow">${date(h.date)} · ${esc(h.decision)} ${h.value?` · ★ ${h.value}/5`:""}</div>
      <p>${esc(h.action)}</p><p class="text">${esc(h.result)}</p></div>`).join("")}
      ${t.status==="active"?btn("check","Check in",t.id,"primary"):btn("plan","Try this idea again",t.noteId)}
      <div class="between">${btn("open-book","Open source book",t.bookId,"plain")}
      ${btn("edit-trial","Edit experiment",t.id)}</div>`);
  }
  function editTrial(t) {
    const active=t.status==="active";
    modal("Edit experiment",`
      ${t.status==="kept"?area("principle","My playbook principle",t.principle,"",2000,3,"required"):""}
      ${area("action","Action",t.action,"",2000,3,"required")}
      ${area("measure","How to tell if it helped",t.measure,"",2000,2,"required")}
      ${active?area("recall","Recall question",t.recall,"",1000,2,"required")+input("due","Check-in date",t.due,10,"",'type="date" required'):""}
      ${area("situation","My situation",t.situation??note(t.noteId).situation,"",2000,2)}
      ${btn("delete-trial","Delete experiment",t.id,"danger plain")}`,"Save changes",v=>{
      if(Object.entries(v).some(([k,text])=>k!=="situation" && !text))throw Error("Complete the action and check-in fields.");
      return save(d=>Object.assign(d.trials.find(x=>x.id===t.id),v),"Experiment saved");
    });
  }
  function deleteTrial(t) {
    const lastTest=C.tested(t) && !forBook(t.bookId).some(x=>x.id!==t.id && C.tested(x));
    modal("Delete experiment?",`<p class="text">${esc(t.action)}</p>
      <p>This removes the experiment, including its results and any playbook entry. The source note stays in your library.</p>
      ${lastTest?"<p>This book’s impact rating will return to Untested.</p>":""}`,"Delete",()=>save(d=>{
      d.trials=d.trials.filter(x=>x.id!==t.id);
      if(lastTest)delete d.books.find(b=>b.id===t.bookId).ratings.Impact;
    },"Experiment deleted"));
  }
  function reflect() {
    modal("Weekly reflection",`${area("text","What changed because of something I read?","","What worked? What will I try next week?",4000,4,"required")}
      ${data.reflections.map(r=>`<details><summary>${date(r.date)}</summary><p class="text">${esc(r.text)}</p></details>`).join("")}`,
      "Save reflection",v=>{
        if(!v.text)throw Error("Enter a reflection first.");
        return save(d=>d.reflections.unshift({id:uid(),date:today(),text:v.text}));
      });
  }

  function settings() {
    const privateMode=mode==="private";
    modal("Profile & storage",`${area("profile","My reality",data.profile,"Goals, responsibilities and recurring challenges to consider when suggesting ideas…",2000,4)}
      <p class="meta">AI only receives your profile if you select it when requesting a draft.</p>
      <div class="callout stack">
        <h3>${privateMode?"Private library":mode==="sample"?"Sample library":"This browser"}</h3>
        ${mode==="sample"?btn("exit","Exit sample"):privateMode?
        `<p>${key?"Connected for this tab only. Reloading signs you out.":"This browser will reconnect automatically for up to 30 days. Disconnect to forget it."}</p>
        ${key?btn("remember-browser","Remember this browser for 30 days"):""}
        <div class="row">${btn("refresh","Refresh library")}${btn("disconnect","Disconnect")}</div>`:
        `<p>Notes stay in this browser’s site storage. Anyone using this browser profile can read them. Clearing site data removes them.</p>
        <div class="row">${wantsResume()?btn("retry","Retry private library")+btn("disconnect","Disconnect"):btn("connect","Connect private library")+btn("sample","Explore sample","","plain")}</div>`}
      </div>
      ${mode==="sample"?"":`<div class="row">${btn("backup","Download backup")}${btn("restore","Restore from file","","plain")}</div><p class="meta">Backups contain readable notes. Store them somewhere private.</p>`}`,
      "Save profile",v=>save(d=>d.profile=v.profile,"Profile saved"));
  }
  function connect() {
    modal("Connect private library",`<p>Open the server library without changing your browser copy.</p>
      ${input("token","Books access key","",256,"",'type="password" autocomplete="off" required')}
      <label class="inline"><input type="checkbox" name="remember" checked> Remember this browser for 30 days</label>
      <p class="meta">Anyone using this browser profile can open your private library while it’s remembered. Uncheck on a shared device to connect for this tab only.</p>`,"Connect",async v=>{
      const snapshot=await request(v.token);
      validate(snapshot.data||C.blank());
      async function finish(value) {
        if(v.remember) {
          // The initial copy, if requested, has already succeeded. Never retry that
          // write just because this browser rejected a session cookie.
          try { openPrivate(await remember(v.token)); }
          catch(e) {
            if(!editor.open)throw e;
            openPrivate(value,v.token);
            sessionNotice="Connected for this tab only. Couldn’t remember this browser. Check your connection and allow cookies and site storage.";
          }
        } else openPrivate(value,v.token);
        goto("today");render();
        notify(key?"Connected for this tab only":"Connected · Browser remembered for 30 days");
      }
      if(snapshot.revision===0 && !error && (data.books.length || data.profile || data.reflections.length)) {
        const form=modal("Empty private library",`<p>Your server library is empty. You can copy this browser’s ${data.books.length} books, notes, profile and experiments to it once. Your browser copy stays here.</p>
          <button id="empty-private" type="button">Start with an empty library</button>`,"Copy to private library",async()=>{
          const saved=await request(v.token,"/api/books","PUT",{baseRevision:0,data});
          await finish(saved);
        });
        form.querySelector("#empty-private").onclick=()=>run(()=>finish(snapshot));
      } else await finish(snapshot);
    });
  }
  function backup() {
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([error&&raw?raw:JSON.stringify(data,null,2)],{type:"application/json"}));
    a.download=`books-${mode}-${today()}.json`;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  }
  function restore() {
    modal("Restore a backup",'<label>Books backup<input type="file" name="backup" accept="application/json,.json" required></label>',"Preview backup",async v=>{
      if(v.backup.size>16*1024*1024)throw Error("This backup is too large.");
      let imported;
      try { imported=validate(JSON.parse(await v.backup.text())); }
      catch { throw Error("This isn’t a valid Books in Practice backup. Your library is unchanged."); }
      modal("Replace this library?",`<p>This will replace ${data.books.length} books and all notes, experiments, reflections and profile in your ${mode==="private"?"private":"browser"} library with ${imported.books.length} books and ${imported.notes.length} notes from the backup.</p>
      ${btn("backup","Download current library first")}`,"Replace library",()=>save(d=>{
        for(const k of Object.keys(d))delete d[k];
        for(const k of Object.keys(C.blank()))d[k]=imported[k];
      },"Backup restored",true));
    });
  }
  const actions={
    settings,connect,backup,restore,reflect,disconnect,
    "retry":()=>{editor.close();return resume();},
    "remember-browser":async()=>{
      openPrivate(await remember(key));render();notify("Browser remembered for 30 days");
    },
    "refresh":async()=>{
      const snapshot=await request(key);
      data=validate(snapshot.data||C.blank()); revision=snapshot.revision; editor.close();render();notify("Library refreshed");
    },
    "sample":()=>{data=C.example(today());mode="sample";error="";editor.close();filter={};goto("today");render();},
    "exit":returnToDevice,
    "reset":()=>{filter={};render();},
    "close":()=>editor.close(),
    "open-book":id=>{editor.close();goto("book/"+id);},
    "add-book":()=>bookEditor(),
    "edit-book":id=>bookEditor(book(id)),
    "delete-book":id=>removeRecord(book(id)),
    "rate":id=>rate(book(id)),
    "summary":id=>summaryEditor(book(id)),
    "jump-summary":()=>$("#book-summary").scrollIntoView({block:"center"}),
    "digest":id=>digest(book(id)),
    "personalize":id=>digest(book(note(id).bookId),note(id),editor.querySelector('[name="situation"]').value),
    "capture":()=>noteEditor(),
    "add-note":id=>noteEditor(book(id)),
    "edit-note":id=>noteEditor(book(note(id).bookId),note(id)),
    "delete-note":id=>removeRecord(null,note(id)),
    "view-note":id=>modal("Source note",`<p class="text">${esc(note(id).text)}</p>${btn("plan","Try this idea",id,"primary")}`),
    "recall":id=>recall(note(id)),
    "reveal":()=>{
      $("#answer").hidden=false;
      editor.querySelector('[data-do="reveal"]').hidden=true;
      const foot=editor.querySelector("footer");
      if(foot)foot.hidden=false;
      $("#answer").scrollIntoView({block:"nearest"});
    },
    "plan":id=>plan(note(id)),
    "history":id=>history(trial(id)),
    "edit-trial":id=>editTrial(trial(id)),
    "delete-trial":id=>deleteTrial(trial(id)),
    "check":id=>check(trial(id))
  };
  document.addEventListener("click",e=>{
    const star=e.target.closest("[data-score]");
    if(star){
      const group=star.closest(".stars"), value=group.querySelector("input");
      value.value=value.value===star.dataset.score?"0":star.dataset.score;
      group.querySelectorAll("button").forEach(b=>{
        b.setAttribute("aria-pressed",String(value.value===b.dataset.score));
        b.textContent=Number(b.dataset.score)<=Number(value.value)?"★":"☆";
      });
      return;
    }
    const button=e.target.closest("[data-do]");
    if(!button)return;
    const {do:action,id}=button.dataset;
    run(async()=>{
      if(action==="remember"||action==="forgot"){
        const updated=C.review(note(id),action==="remember",today());
        await save(d=>Object.assign(d.notes.find(n=>n.id===id),updated),updated.next?"Next review "+date(updated.next):"Review series complete");
      } else await actions[action](id);
    });
  });
  window.addEventListener("hashchange",()=>{
    if(!working)editor.close();
    filter={};render();window.scrollTo(0,0);
  });
  editor.addEventListener("cancel",e=>{if(working)e.preventDefault();});
  editor.addEventListener("close",()=>{if(!editor.open)editor.replaceChildren();});
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden && day!==today()&&!editor.open)render();
  });
  window.addEventListener("storage",e=>{
    if((e.key===resumeKey || e.key===null) && !e.newValue && ((mode==="private"&&!key)||resuming)) {
      returnToDevice();
      return;
    }
    if(mode==="device" && e.key===storeKey && !editor.open && !working) {loadDevice();render();}
  });
  window.addEventListener("pageshow",e=>{
    if(e.persisted && mode==="private" && !key) {
      editor.close();
      if(wantsResume())resume();
      else returnToDevice();
    }
  });
  if(wantsResume())resume();
  else { loadDevice();render(); }
})();
