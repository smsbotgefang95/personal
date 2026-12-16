// Local fallback. Extracts the reader's wording and proposes an editable practice.
// No network, persistence, or claims about a book the reader hasn't supplied.
(() => {
  "use strict";

  const clean = value => typeof value === "string" ? value.trim() : "";
  const shorten = (text, size) => {
    const chars = Array.from(text);
    if (chars.length <= size) return text;
    const start = chars.slice(0, size - 1).join("");
    const space = start.lastIndexOf(" ");
    return (space > size * 0.75 ? start.slice(0, space) : start) + "…";
  };

  // Match against the immediate situation first. Broader interests break ties.
  const ignored = new Set("the and for that with this from have they more need want about when will into what how can are you".split(" "));
  const words = text => new Set((text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || [])
    .filter(word => !ignored.has(word)));

  function excerpts({ notes, noteId, situation, profile, area }) {
    const direct = words(clean(situation));
    const background = words([clean(area), clean(profile)].join(" "));
    const ranked = [];
    for (const note of Array.isArray(notes) ? notes : []) {
      const id = clean(note?.id);
      const text = clean(note?.text);
      if (!text || !id) continue;
      const sentences = text.split(/\n+|(?<=[.!?])\s+|(?<=[。！？])/u).map(clean).filter(Boolean);
      let best;
      for (const sentence of sentences) {
        let score = 0;
        for (const word of words(sentence)) {
          if (direct.has(word)) score += 4;
          if (background.has(word)) score += 1;
        }
        if (!best || score > best.score) best = { noteId: id, score, text: shorten(sentence, 220) };
      }
      ranked.push(best);
    }
    ranked.sort((a, b) => Number(b.noteId === noteId) - Number(a.noteId === noteId) || b.score - a.score);
    const seen = new Set();
    const ideas = [];
    for (const item of ranked) {
      const key = item.text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      ideas.push({ noteId: item.noteId, text: item.text });
      if (ideas.length === 5) break;
    }
    return ideas;
  }

  const occasions = {
    Work: "my next work session",
    Habits: "my morning routine",
    Relationships: "my next conversation",
    Health: "tomorrow’s daily routine",
    Money: "my next spending decision",
    Learning: "my next study session",
    Other: "the end of today"
  };

  function practice(idea, { area, situation }) {
    const noteId = idea.noteId;
    const note = idea.text;
    const topic = clean(situation);
    const context = topic || (area === "Other" ? "" : clean(area)) || note;
    const routine = /\b(habit\w*|cue|routine\w*|trigger\w*|reminder\w*|attach\w*|first step|small steps?)\b/i.test(note);
    const calls = /\b(call(?:s|back|backs)?|follow[ -]?ups?|sellers?)\b/i.test(context);
    const reading = /\b(read\w*|study|learning|books?)\b/i.test(context);
    const plan = (action, measure, recall) => ({ noteId, action, measure, recall });

    if (/^(?:(?:when|after|before|if) .{1,120},? )?I(?: will|['’]ll) /i.test(note) && !note.endsWith("…")) {
      return plan(
        note,
        "At my next opportunity, record whether I followed through and what changed.",
        "What did I commit to doing, and when will I have a chance to try it?"
      );
    }
    if (routine && calls) {
      return plan(
        "After I agree to a callback, I’ll set a reminder before starting the next call.",
        "Of my next five promised callbacks, how many got a reminder right away?",
        "A caller wants to hear from me next Tuesday. What did I plan to do before moving on?"
      );
    }
    if ((routine && reading) || /\b(active recall|retrieval practice|self-testing)\b/i.test(note)) {
      return plan(
        "When I close my book, I’ll explain one idea aloud in my own words.",
        "On three mornings, check whether I can explain last night’s idea without looking.",
        "I just finished a chapter. What did I plan to do next to remember it?"
      );
    }
    if (/\b(delegat\w*|hand[ -]?off\w*)\b/i.test(note)) {
      return plan(
        "Before handing off my next task, I’ll agree on the desired result and ask the other person to describe it in their own words.",
        "Did the first attempt meet the agreed result? Note one clarification that would have helped.",
        "I’m about to give someone a task. What should we agree on before I step away?"
      );
    }
    if (/\b(deep work|multitask\w*|distraction\w*|interrupt\w*|task switching)\b/i.test(note)) {
      return plan(
        "Before my next focused session, I’ll name one small deliverable and close unrelated tabs for 20 minutes.",
        "After each of three sessions, record how often I switched tasks and whether I finished the deliverable.",
        "I have 20 minutes before my next commitment. How did I plan to protect my attention?"
      );
    }
    if (/\b(listen\w*|open-ended questions?|paraphras\w*)\b/i.test(note)) {
      return plan(
        "In my next conversation, I’ll summarize what I heard and ask what I missed before offering a solution.",
        "Over three conversations, note how often the other person added or corrected something useful.",
        "Someone has just explained a problem. What comes before my advice?"
      );
    }
    const occasion = Object.hasOwn(occasions, area) ? occasions[area] : occasions.Other;
    const cue = "Before " + occasion;
    return plan(
      cue + ", I’ll choose one small way to apply “" + shorten(note, 150) + "” and try it once.",
      "Write down what I did differently and one result I observed. Would I repeat it?",
      topic ? "Which idea could help with this situation? “" + shorten(topic, 150) + "”"
        : cue + ", which idea could I try and how would I recognize a useful result?"
    );
  }

  function local(input = {}) {
    const ideas = excerpts(input);
    return {
      source: "local",
      summary: ideas.slice(0, 3).map(idea => idea.text).join("\n"),
      ideas,
      experiment: ideas.length ? practice(ideas[0], input) : null
    };
  }

  window.BooksAssistant = Object.freeze({ local });
})();
