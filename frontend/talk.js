/* SpeakUp, part 3: the voice stage. A lesson (/api/lesson/start, /api/lesson/chat) or free talk
   (/api/greeting, /api/chat): the partner speaks with a word-by-word highlight, the learner answers by
   microphone (recorded, sent to /api/stt) or by typing, and the answer comes back with its corrections.
   Voice loop:  mic --MediaRecorder--> /api/stt --> text --> chat API --> reply + edits --> TTS */
"use strict";

let T = null, actor = null, ring = null, undoT = null;
const busy = { mic: false, tts: false };
SFX.guard = () => busy.mic || busy.tts;
const talkEl = $("#talk");
function alive(tok) { if (!T || T.tok !== tok || S.screen !== "talk") throw CANCEL; }

/* The ring round the mic says whose turn it is; the voice itself is drawn once, by the wave.
   idle: a slow halo in the partner's colour. partner: a thin mint arc fills towards "your turn".
   listening: one mint ring whose weight follows your level. thinking: three dots go round.
   hands-free: the 3-2-1 arc. */
class MicRing {
  constructor(canvas) { this.c = canvas; this.x = canvas.getContext("2d"); this.mode = "idle"; this.lv = 0; this.count = 0; this.turn = 0; this.size = 0; }
  draw(now, level) {
    const c = this.c, x = this.x, dpr = Math.min(devicePixelRatio || 1, 2);
    if (!this.size || this._dpr !== dpr || this.size !== c.clientWidth) { this.size = c.clientWidth || 172; this._dpr = dpr; c.width = c.height = Math.round(this.size * dpr); }
    const W = this.size;
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, W);
    const cx = W / 2, cy = W / 2, R0 = W * 0.385, t = now / 1000, still = calm();
    const day = document.documentElement.dataset.theme === "day";
    const me = day ? "18,35,58" : "243,246,250", mint = day ? "18,150,120" : "91,227,194";
    const pc = this.pc || "#FFB627";
    const dt = Math.min(0.05, (now - (this._t || now)) / 1000); this._t = now;
    const goal = this.mode === "listening" ? level : 0;
    this.lv += (goal - this.lv) * (1 - Math.exp(-dt / (goal > this.lv ? 0.06 : 0.25)));
    x.lineCap = "round";
    if (this.mode === "idle" && this.count <= 0) {
      const b = still ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.6);
      x.beginPath(); x.arc(cx, cy, R0 + 2 + 3 * b, 0, 6.283);
      x.strokeStyle = pc; x.globalAlpha = 0.22 + 0.22 * b; x.lineWidth = 3; x.stroke(); x.globalAlpha = 1;
    }
    if (this.mode === "listening") {
      x.beginPath(); x.arc(cx, cy, R0 + 2 + this.lv * 5, 0, 6.283);
      x.strokeStyle = `rgba(${mint},${0.45 + 0.5 * this.lv})`; x.lineWidth = 2.5 + this.lv * 4; x.stroke();
    }
    if (this.mode === "thinking") {
      for (let k = 0; k < 3; k++) {
        const a = (still ? 0 : t * 2.4) + k * 0.45;
        x.beginPath(); x.arc(cx + Math.cos(a) * (R0 + 2), cy + Math.sin(a) * (R0 + 2), 4 - k, 0, 6.283);
        x.fillStyle = `rgba(${me},${0.9 - k * 0.28})`; x.fill();
      }
    }
    if (this.mode === "partner" && this.turn > 0.001) {
      x.lineWidth = 3;
      x.beginPath(); x.arc(cx, cy, R0 + 2, 0, 6.283); x.strokeStyle = `rgba(${mint},0.16)`; x.stroke();
      x.beginPath(); x.arc(cx, cy, R0 + 2, -Math.PI / 2, -Math.PI / 2 + Math.min(1, this.turn) * Math.PI * 2);
      x.strokeStyle = `rgba(${mint},0.95)`; x.stroke();
    }
    if (this.count > 0) {
      x.beginPath(); x.arc(cx, cy, R0 + 2, -Math.PI / 2, -Math.PI / 2 + this.count * Math.PI * 2);
      x.strokeStyle = pc; x.lineWidth = 5; x.stroke();
    }
  }
}
function placeSources() { if (field) field.resize(); }
addEventListener("resize", () => { if (S.screen === "talk") placeSources(); });

let talkTicker = null;
function startTalkTicker() {
  if (talkTicker) return;
  let lastPeak = 0, prevLv = 0;
  talkTicker = () => {
    const now = performance.now();
    const lv = busy.mic ? rec.level : 0;
    if (ring) ring.draw(now, lv);
    if (busy.mic && actor && lv > 0.7 && prevLv <= 0.7 && now - lastPeak > 450) { actor.nod(lv); lastPeak = now; }
    prevLv = lv;
  };
  gsap.ticker.add(talkTicker);
}
function stopTalkTicker() { if (talkTicker) gsap.ticker.remove(talkTicker); talkTicker = null; }

/* mic states: idle, listening, thinking, partner, blocked, next */
let breathe = null;
function setMic(state, hintOverride) {
  const mic = $("#mic");
  mic.dataset.state = state;
  if (ring) ring.mode = state;
  const ico = mic.querySelector("use");
  const href = state === "blocked" ? "#i-mic-off" : state === "partner" ? "#i-eq" : state === "next" ? "#i-arrow-right" : "#i-mic";
  if (ico.getAttribute("href") !== href) {
    ico.setAttribute("href", href);
    if (!calm()) gsap.fromTo(mic.querySelector(".mic-ico"), { scale: 0.5, rotation: state === "next" ? -40 : 0, opacity: 0 }, { scale: 1, rotation: 0, opacity: 1, duration: 0.3, ease: "back.out(2.4)" });
  }
  if (ring && state !== "partner") ring.turn = 0;
  const name = T ? PERSONAS[T.partner].name : "Emma";
  const labels = {
    idle: [S.handsFree ? `Your turn. Hands-free is on: I listen after ${name} speaks` : "Your turn. Tap to answer", "Answer: start speaking"],
    listening: ["Listening… tap when you're done, or just stop talking", "Stop and send"],
    thinking: [`${name} is thinking…`, "Thinking"],
    writing: ["Writing down what you said…", "Writing down what you said"],
    partner: [`${name} is talking. Tap to cut in and answer`, "Interrupt and answer"],
    blocked: ["Microphone blocked", "Try the microphone again"],
    off: ["Voice answers are off here. Type your answer", "Voice answers are off"],
    next: [T && T.kind === "free" ? "Your turn: tap to answer" : phone() ? "Tap to go on" : "Go on: tap or press Enter", "Go on"]
  };
  const key = state === "thinking" && T && T.writing ? "writing" : state;
  const [hint, aria] = labels[key] || labels.idle;
  $("#micHint").innerHTML = esc(hintOverride || hint) + (state === "idle" && !hintOverride ? ' <span class="hide-phone">or press Space</span>' : "");
  mic.setAttribute("aria-label", aria);
  mic.disabled = state === "thinking" || state === "off";
  if (breathe) { breathe.kill(); breathe = null; gsap.set(mic, { scale: 1 }); }
  if (state === "idle" && !calm()) breathe = gsap.to(mic, { scale: 1.03, duration: 1.2, ease: "sine.inOut", yoyo: true, repeat: -1 });
  if (state === "listening" && !calm()) gsap.fromTo(mic, { scale: 0.94 }, { scale: 1, duration: 0.3, ease: "back.out(3)" });
  $("#blocked").hidden = state !== "blocked";
  talkEl.classList.toggle("is-blocked", state === "blocked");
  if (state === "blocked") { if (actor) actor.set("worried"); if (field) field.setMode("idle"); wobble($("#dock")); SFX.error(); }
  else if (actor && actor.state === "worried") actor.set("idle");
  $("#actorState").textContent = state === "thinking" ? hint : "";
}

/* ---------------- starting a session ---------------- */
function leaveSession() {
  if (!T) return true;
  if (T.kind === "lesson" && !T.finished && T.step > 0 && $("#done").hidden) {
    if (!confirm("Leave this lesson? The answers you gave in it will not be saved.")) return false;
  }
  endTalk(false);
  return true;
}
function newSession(kind, partner, extra) {
  T = {
    kind, partner, tok: {}, history: [], step: 0, finished: false, results: [], used: new Set(), vocab: [], goals: [], goalsDone: 0,
    clean: 0, polished: 0, fixesApplied: 0, corrections: 0, qi: -1, ...extra
  };
  beginSessionVoice();
}
function startLesson(id, opts = {}) {
  const l = lessonById(id);
  if (!l) return;
  if (S.screen === "talk" && !leaveSession()) return;
  if (opts.from && opts.from.isConnected) opts.fromRect = opts.from.getBoundingClientRect();
  // lessons are with Emma, or with Jake when he is the chosen partner; Sarah only interviews
  const role = S.partner === "friend" ? "friend" : "teacher";
  newSession("lesson", ROLE_KEY[role], { role, id, L: l, title: l.title, total: l.question_count, vocab: l.vocabulary.map(v => v.word), goals: l.objectives.slice() });
  enterTalk(opts);
}
function startFreeTalk() {
  if (S.screen === "talk" && !leaveSession()) return;
  newSession("free", ROLE_KEY[S.partner], { role: S.partner, id: "free", topic: S.topic, title: `Free talk with ${PERSONAS[ROLE_KEY[S.partner]].name}`, total: 0 });
  enterTalk({ ringing: true });
}

function enterTalk(opts) {
  closePops();
  go("talk", { instant: true, keepPrev: !!(opts.fromRect && opts.fromRect.width && !calm()) });
  const p = PERSONAS[T.partner];
  talkEl.dataset.partner = T.partner;
  document.body.dataset.partner = T.partner;
  $("#talkTitle").textContent = T.title;
  dropActor(actor);
  actor = makeActor($("#actorSlot"), T.partner);
  $("#actorName").innerHTML = `<b>${p.name}</b> <span>your ${p.role}</span>`;
  if (!field) { field = new SpeakUpWave($("#vwave")); field.setTheme(effectiveTheme() === "day"); }
  field.calm = calm();
  field.setPartner(p.color);
  field.setMode("idle"); field.start();
  if (!ring) ring = new MicRing($("#ring"));
  ring.pc = p.color;
  startTalkTicker();
  // the lesson bar: one segment per question (free talk: no bar)
  const prog = $("#prog");
  prog.hidden = T.kind !== "lesson";
  prog.style.setProperty("--n", T.total || 1);
  prog.innerHTML = Array.from({ length: T.total }, () => `<span class="seg"><b></b></span>`).join("") + `<i class="shine"></i>`;
  prog.setAttribute("aria-valuemax", T.total); prog.setAttribute("aria-valuenow", 0);
  $("#streak").textContent = ""; gsap.set("#streak", { opacity: 0, scale: 0 });
  $("#kwBtn").hidden = !T.vocab.length;
  $("#goalsBtn").hidden = !T.goals.length;
  $("#finishFree").hidden = true;
  $("#kwDots").innerHTML = T.vocab.map(() => "<i></i>").join("");
  $("#kwChips").innerHTML = T.kind === "lesson" ? T.L.vocabulary.map(v => `<li data-w="${esc(v.word)}">${esc(v.word)}<span class="kw-m">${esc(v.meaning)}</span><span class="kw-x">“${esc(v.example)}”</span></li>`).join("") : "";
  $("#kwN").textContent = `0/${T.vocab.length}`;
  $("#goalList").innerHTML = T.goals.map(g => `<li><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M7 12.5l3.2 3.2L17 9"/></svg><span>${esc(g)}</span></li>`).join("");
  $("#background").textContent = T.kind === "lesson" ? T.L.notes : "";
  $("#bgH").hidden = T.kind !== "lesson";
  $("#goalsN").textContent = `0/${T.goals.length}`; $("#goalsVis").textContent = `0/${T.goals.length}`;
  $("#goalsBtn").setAttribute("aria-label", `Goals, 0 of ${T.goals.length} done`);
  gsap.set("#goalsRing", { attr: { "stroke-dashoffset": 106.8 } }); gsap.set("#goalsBtn .gdot", { scale: 0 });
  talkEl.classList.remove("tray-open", "actor-big"); $("#undoBtn").hidden = true;
  $("#polishedN").textContent = "0"; $("#polished").classList.remove("has");
  $("#tray").classList.remove("is-polished"); $("#nextQ").classList.remove("nudge");
  setTrayRoom(false);
  $("#convo").innerHTML = ""; $("#partial").innerHTML = "";
  $("#tray").hidden = true; $("#done").hidden = true; $("#goalcard").hidden = true; $("#whisper").hidden = true;
  const typeOnly = !!S.typeOnly || !S.sttOk;
  $("#typeForm").hidden = !typeOnly; $("#dockRow").hidden = typeOnly;
  $("#typeClose").hidden = !S.sttOk; $("#cantSpeak").closest("label").hidden = !S.sttOk;
  $("#handsFree").checked = S.handsFree;
  setMic("partner");
  requestAnimationFrame(placeSources);
  run(runIntro(opts));
}

async function runIntro(opts) {
  const tok = T.tok, c = calm();
  gsap.set(["#lbar", "#dock .dock-side", "#actorName"], { opacity: 0 });
  gsap.set(".mic-wrap", { opacity: 0, y: 40 });
  // the opening line is fetched while the stage builds
  const opening = (T.kind === "lesson"
    ? api("/api/lesson/start", { lesson_id: T.id, personality: T.role })
    : api("/api/greeting", { mode: T.topic, personality: T.role }));
  opening.catch(() => {});
  if (opts.ringing) { await ringIn(); alive(tok); }
  else if (opts.fromRect && opts.fromRect.width && !c) await flyFace(opts.fromRect, tok);
  else gsap.from("#actorSlot", { opacity: 0, scale: c ? 1 : 0.85, duration: 0.35, ease: "back.out(1.6)" });
  alive(tok);
  gsap.timeline().to("#lbar", { opacity: 1, duration: 0.3 }, 0).from("#lbar", { y: c ? 0 : -30, duration: 0.35, ease: "power3.out" }, 0)
    .to("#actorName", { opacity: 1, duration: 0.3 }, 0.1);
  if (T.kind === "lesson") { await handGoalCard(); alive(tok); }
  gsap.to(".mic-wrap", { opacity: 1, y: 0, duration: c ? 0.2 : 0.6, ease: "back.out(1.4)", delay: 0.1 });
  gsap.to("#dock .dock-side", { opacity: 1, duration: 0.3, delay: 0.3, stagger: 0.08 });
  setMic("thinking"); showThink(true);
  let res;
  try { res = await opening; }
  catch (err) {
    alive(tok); showThink(false);
    const again = T.kind === "lesson" ? (id => () => startLesson(id))(T.id) : () => startFreeTalk();
    addError(T.kind === "lesson" ? `The lesson couldn't start: ${err.message}` : `Can't reach the server: ${err.message}`, null, () => { endTalk(false); again(); });
    setMic("idle"); return;
  }
  alive(tok); showThink(false);
  const ex = addExchange();
  const m = addPartnerMsg(ex, res.reply);
  if (T.kind === "lesson") {
    T.step = res.step || 0; T.total = res.total || T.total;
    const ul = document.createElement("ul");
    ul.className = "kchips introkw"; ul.setAttribute("aria-label", "Key words in this lesson");
    ul.innerHTML = T.vocab.map(w => `<li data-w="${esc(w)}">${esc(w)}</li>`).join("");
    m.querySelector(".bubble").after(ul);
    if (!calm()) gsap.from($$("li", ul), { y: 8, opacity: 0, duration: 0.3, stagger: 0.05, delay: 0.2, ease: "back.out(2)", clearProps: "transform,opacity" });
    T.history.push({ role: "assistant", content: `${res.reply} ${res.question}` });
    await speak(m, res.reply, { turn: true });
    alive(tok);
    await askQuestion(res.question);
  } else {
    T.history.push({ role: "assistant", content: res.reply });
    T.ex = ex;
    await speak(m, res.reply, { turn: true });
    alive(tok);
    T.qi = 0;
    afterPartner();
  }
}
async function flyFace(fr, tok) {
  // the partner's face on the path grows into the stage while the stage fades in around it
  const slot = $("#actorSlot");
  gsap.set(slot, { opacity: 0 });
  const ghost = document.createElement("div");
  ghost.style.cssText = `position:fixed;z-index:80;left:${fr.left}px;top:${fr.top}px;width:${fr.width}px;height:${fr.height}px;border-radius:50%;overflow:hidden;background:color-mix(in srgb, var(--p) 30%, var(--bg3));box-shadow:0 12px 30px rgba(0,0,0,.25)`;
  ghost.innerHTML = charSvg(T.partner, { mini: true, decorative: true });
  ghost.firstElementChild.style.cssText = "width:100%;height:100%";
  document.body.appendChild(ghost);
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  if (!T || T.tok !== tok) { ghost.remove(); throw CANCEL; }
  const sr = slot.getBoundingClientRect(), size = sr.width * 0.72;
  gsap.to(["#home", "#appbar"], { opacity: 0, duration: 0.35, ease: "power1.in" });
  gsap.fromTo(talkEl, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: "power1.inOut" });
  await new Promise(r => gsap.to(ghost, { left: sr.left + (sr.width - size) / 2, top: sr.top + sr.height * 0.03, width: size, height: size, borderRadius: "40%", duration: 0.55, ease: "power3.inOut", onComplete: r }));
  $$(".screen").forEach(s => s.hidden = s.id !== "talk");
  document.body.classList.remove("keep-prev");
  gsap.set(["#home", "#appbar"], { clearProps: "opacity" });
  gsap.set(talkEl, { clearProps: "opacity" });
  gsap.fromTo(slot, { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.3, ease: "back.out(2)" });
  gsap.to(ghost, { opacity: 0, duration: 0.2, onComplete: () => ghost.remove() });
  if (actor) actor.set("wave");
}
async function ringIn() {
  const r = $("#ringing"), p = PERSONAS[T.partner];
  r.innerHTML = `<div class="ring-in"><div class="ring-face"><i class="ring-pulse"></i><i class="ring-pulse"></i><span class="mini">${charSvg(T.partner, { mini: true, decorative: true })}</span></div><p>Calling ${p.name}…</p></div>`;
  r.hidden = false;
  $("#actorSlot").style.opacity = 0;
  SFX.unlock();
  const tl = gsap.timeline();
  if (!calm()) {
    tl.fromTo($$(".ring-pulse", r), { scale: 1, opacity: 0.9 }, { scale: 1.7, opacity: 0, duration: 0.6, stagger: 0.25, ease: "power2.out", repeat: 1 }, 0);
    tl.fromTo(".ring-face", { scale: 0.6 }, { scale: 1, duration: 0.4, ease: "back.out(2)" }, 0);
  }
  SFX.ring(); gsap.delayedCall(0.6, () => SFX.ring());
  await wait(calm() ? 0.6 : 1.3);
  const face = $(".ring-face", r).getBoundingClientRect(), sr = $("#actorSlot").getBoundingClientRect();
  if (!calm()) await new Promise(res => gsap.to(".ring-face", { x: sr.left + sr.width / 2 - (face.left + face.width / 2), y: sr.top + sr.height * 0.36 - (face.top + face.height / 2), scale: sr.width * 0.7 / face.width, duration: 0.45, ease: "power3.inOut", onComplete: res }));
  r.hidden = true; r.innerHTML = "";
  $("#actorSlot").style.opacity = 1;
  if (actor) actor.set("wave");
}
async function handGoalCard() {
  const g = $("#goalcard");
  g.innerHTML = `<p class="gc-k">Lesson ${lessonIndex(T.id) + 1}, ${esc(T.L.category)}</p><h2>${esc(T.title)}</h2><ul class="kchips">${T.vocab.map(w => `<li>${esc(w)}</li>`).join("")}</ul>
    <p class="gc-goal"><svg class="ico"><use href="#i-target"/></svg>Goal: answer ${T.total} questions</p>`;
  g.hidden = false;
  const ar = $("#actorSlot").getBoundingClientRect(), gr = g.getBoundingClientRect();
  const dx = ar.left + ar.width / 2 - (gr.left + gr.width / 2), dy = ar.top + ar.height / 2 - (gr.top + gr.height / 2);
  if (calm()) { gsap.fromTo(g, { opacity: 0 }, { opacity: 1, duration: 0.2 }); await wait(1.2); }
  else {
    await new Promise(r => gsap.fromTo(g, { x: dx, y: dy, scale: 0.2, rotation: -14, opacity: 0 }, { x: 0, y: 0, scale: 1, rotation: -3, opacity: 1, duration: 0.42, ease: "back.out(1.5)", onComplete: r }));
    gsap.to(g, { rotation: 0, duration: 0.4, ease: "elastic.out(1, .5)" });
    SFX.whoosh();
    await wait(1.1);
  }
  const br = $("#goalsBtn").getBoundingClientRect(), g2 = g.getBoundingClientRect();
  gsap.to(g, { x: br.left + br.width / 2 - (g2.left + g2.width / 2), y: br.top + br.height / 2 - (g2.top + g2.height / 2), scale: 0.08, opacity: 0, rotation: 8, duration: calm() ? 0.15 : 0.5, ease: "power3.in", onComplete: () => {
    g.hidden = true; gsap.set(g, { clearProps: "all" });
    if (!calm()) gsap.fromTo("#goalsBtn", { scale: 1 }, { scale: 1.15, duration: 0.12, yoyo: true, repeat: 1 });
  } });
  await wait(calm() ? 0.1 : 0.25);
}

/* ---------------- conversation pieces ---------------- */
function addExchange() {
  const convo = $("#convo");
  $$(".ex:not(.past)", convo).forEach(p => { p.classList.add("past"); if (!calm()) gsap.fromTo(p, { scale: 1 }, { scale: 0.97, duration: 0.35, ease: "power2.out" }); });
  const ex = document.createElement("div");
  ex.className = "ex";
  convo.appendChild(ex);
  return ex;
}
/* every word in its own span (for the highlight); key words get a soft mark */
function wordsHtml(text, vocab = []) {
  const ranges = [];
  vocab.forEach(w => { const re = new RegExp(kwRegex(w).source, "gi"); let m; while ((m = re.exec(text))) ranges.push([m.index, m.index + m[0].length, w]); });
  ranges.sort((a, b) => a[0] - b[0]);
  let out = "", pos = 0;
  const wordify = (s, base) => { let o = "", at = base; s.split(/(\s+)/).forEach(p => { if (p.trim()) o += `<span class="w" data-c="${at}">${esc(p)}</span>`; else o += p; at += p.length; }); return o; };
  ranges.forEach(([a, b, w]) => {
    if (a < pos) return;
    out += wordify(text.slice(pos, a), pos);
    out += `<button type="button" class="kwd" data-w="${esc(w)}">${wordify(text.slice(a, b), a)}</button>`;
    pos = b;
  });
  out += wordify(text.slice(pos), pos);
  return out;
}
function addPartnerMsg(ex, text, { question = false } = {}) {
  const m = document.createElement("div");
  m.className = "msg pt" + (question ? " q" : "");
  m.innerHTML = `<div class="bubble"><p class="ptext">${wordsHtml(text, T.vocab)}</p></div>
    <div class="msg-tools"><button class="iconbtn" type="button" data-act="replay" aria-label="Hear it again"><svg class="ico"><use href="#i-replay"/></svg></button><button class="iconbtn" type="button" data-act="slow" aria-label="Hear it slower"><svg class="ico"><use href="#i-turtle"/></svg></button></div>`;
  ex.appendChild(m);
  m._text = text;
  if (!calm()) gsap.from(m, { x: 70, opacity: 0, duration: 0.32, ease: "power2.out", clearProps: "transform,opacity" });
  scrollConvo();
  return m;
}
function addError(message, retryText, onRetry) {
  const ex = T && T.ex && T.ex.isConnected ? T.ex : addExchange();
  const m = document.createElement("div");
  m.className = "msg pt err-msg";
  m.innerHTML = `<div class="bubble"><p class="ptext">${esc(message)}</p>${retryText || onRetry ? `<button class="chip retry" type="button">Send again</button>` : ""}</div>`;
  ex.appendChild(m);
  const b = m.querySelector(".retry");
  if (b) b.onclick = () => {
    m.remove();
    if (retryText) { const me = $$(".msg.me", ex).pop(); if (me) me.remove(); sendAnswer(retryText); }
    else if (onRetry) onRetry();
  };
  SFX.error();
  scrollConvo();
}
function scrollConvo() {
  const c = $("#convo");
  gsap.delayedCall(0.02, () => { if (calm()) c.scrollTop = c.scrollHeight; else gsap.to(c, { scrollTop: c.scrollHeight, duration: 0.45, ease: "power2.out" }); });
}

/* ---------------- speaking: the partner's voice with a word-by-word highlight ----------------
   With a natural voice (an audio file) the highlight follows the audio's own clock and the wave and
   the mouth read the audio through an analyser. With the device voice the highlight follows the
   browser's word boundaries where it reports them, and an estimate where it does not; the wave then
   draws its gentle stand-in. With reading aloud off, the words simply appear. */
function vowelGroups(w) { return Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) || []).length); }
function speak(msgEl, text, { rate = S.rate, gesture = null, after = null, turn = false } = {}) {
  return new Promise(resolve => {
    const words = $$(".w", msgEl);
    const bubble = msgEl.querySelector(".bubble") || msgEl;
    if (T && T.speech) T.speech.finish(true);
    const starts = words.map(w => +w.dataset.c || 0);
    const weight = words.map(w => { const t = w.textContent; return (0.12 + 0.05 * t.replace(/\W/g, "").length) + (/[,.!?;:]$/.test(t) ? 0.22 : 0.03); });
    const amps = words.map((w, i) => 0.6 + 0.4 * Math.abs(Math.sin(i * 12.9898)));
    busy.tts = true;
    setMic("partner");
    if (actor) actor.set("speak", { lean: phone() ? 1.5 : 3, gesture });
    field.setMode("speak");
    bubble.classList.add("speaking");
    if (turn) talkEl.classList.add("actor-big");
    if (ring) ring.turn = turn ? 0.001 : 0;
    words.forEach(w => w.classList.remove("said", "now"));
    let cur = -1, done = false;
    // the piece being spoken: its words, and either an audio clock or an estimated one
    const seg = { from: 0, to: words.length, audio: null, t0: performance.now(), base: 0 };
    const wordAt = c => { let i = 0; while (i < starts.length - 1 && starts[i + 1] <= c) i++; return i; };
    const mark = i => {
      if (i === cur || i < 0) return;
      for (let k = Math.max(0, cur); k < i; k++) { words[k].classList.remove("now"); words[k].classList.add("said"); }
      words[i].classList.add("now"); if (cur >= 0 && cur !== i) words[cur].classList.remove("now");
      cur = i;
      const k = words[i].closest(".kwd"), chip = k && msgEl.querySelector(`.introkw li[data-w="${CSS.escape(k.dataset.w)}"]:not(.hit)`);
      if (chip) { chip.classList.add("hit"); if (!calm()) gsap.fromTo(chip, { scale: 1.25 }, { scale: 1, duration: 0.45, ease: "back.out(3)" }); }
    };
    const tick = () => {
      if (done || seg.audio === undefined) return;
      const now = performance.now();
      let i, p;
      const ws = weight.slice(seg.from, seg.to), total = ws.reduce((a, b) => a + b, 0) || 1;
      if (seg.audio) {
        const d = isFinite(seg.audio.duration) && seg.audio.duration > 0 ? seg.audio.duration : total / rate;
        p = Math.min(1, seg.audio.currentTime / d);
      } else p = Math.min(1, ((now - seg.t0) / 1000) * rate / total + seg.base);
      let acc = 0, j = 0;
      while (j < ws.length - 1 && acc + ws[j] < p * total) { acc += ws[j]; j++; }
      i = seg.from + j;
      mark(i);
      const wp = Math.min(1, (p * total - acc) / Math.max(0.05, ws[j] || 0.1));
      const w = (words[i] ? words[i].textContent : "").replace(/\W/g, "").toLowerCase();
      let lv = wp >= 1 ? 0.04 : Math.pow(Math.abs(Math.sin(wp * vowelGroups(w) * Math.PI)), 0.7) * amps[i];
      if (seg.audio && field.hasAudio) lv = Math.min(1, field.energy * 1.3);
      const letter = w[Math.min(w.length - 1, Math.floor(wp * w.length))] || "";
      if (actor) actor.speakFrame(lv, letter);
      if (!seg.audio) field.setLevel(lv, letter);
      if (turn && ring) ring.turn = (i + wp) / Math.max(1, words.length);
    };
    seg.audio = undefined; // nothing playing yet: the bubble waits for the voice
    gsap.ticker.add(tick);
    const finish = (cut) => {
      if (done) return; done = true;
      gsap.ticker.remove(tick);
      if (seg.audio && field) field.detachMedia(seg.audio);
      bubble.classList.remove("speaking");
      words.forEach(w => { w.classList.remove("now"); w.classList.add("said"); });
      busy.tts = false;
      if (T && T.speech === ctl) T.speech = null;
      if (cut) stopVoice();
      const a = typeof after === "function" ? after() : after;
      if (actor) { actor.setMouth("rest"); if (a) actor.set(a, { hold: 5 }); else actor.set("idle"); }
      if (field) { field.setMode("idle"); field.setLevel(0); }
      resolve();
    };
    const ctl = { finish };
    if (T) T.speech = ctl;
    speakVoice(text, {
      rate,
      onChunk(audio, chunk, offset) {
        seg.from = wordAt(offset); seg.to = Math.max(seg.from + 1, wordAt(offset + chunk.length - 1) + 1);
        seg.t0 = performance.now(); seg.base = 0;
        if (audio) { seg.audio = audio; field.attachMedia(audio); } else seg.audio = null;
      },
      onBoundary(c) {
        // the device voice reached a word: jump there and keep estimating from it
        const i = wordAt(c);
        if (i < seg.from || i >= seg.to) return;
        const ws = weight.slice(seg.from, seg.to), total = ws.reduce((a, b) => a + b, 0) || 1;
        seg.base = ws.slice(0, i - seg.from).reduce((a, b) => a + b, 0) / total; seg.t0 = performance.now();
      }
    }).then(r => {
      if (done) return;
      if (r && r.spoken) return finish(false);
      // nothing was read aloud: the words appear, then the turn moves on
      seg.audio = null; seg.from = 0; seg.to = words.length; seg.base = 0; seg.t0 = performance.now();
      gsap.delayedCall(calm() ? 0.1 : Math.min(1.2, 0.25 + words.length * 0.03), () => finish(false));
    });
  });
}
function stopSpeech() {
  if (T && T.speech) T.speech.finish(true);
  stopVoice();
  if (field && field.media) field.detachMedia();
}

/* ---------------- questions and turns ---------------- */
async function askQuestion(q) {
  const tok = T.tok;
  T.qi = T.step;
  const ex = addExchange(); ex.dataset.q = T.step;
  T.ex = ex;
  const m = addPartnerMsg(ex, q, { question: true });
  const label = document.createElement("span");
  label.className = "q-n"; label.textContent = `Question ${T.step + 1} of ${T.total}`;
  m.querySelector(".bubble").prepend(label);
  await wait(0.2); alive(tok);
  await speak(m, q, { turn: true });
  alive(tok);
  afterPartner();
}
function afterPartner() {
  if (busy.mic || !T || T.qi < 0) return; // the learner already opened the mic
  if (!S.sttOk) { setMic("off"); openType(); return; }
  if (!calm()) gsap.fromTo("#mic", { scale: 1.14 }, { scale: 1, duration: 0.5, ease: "elastic.out(1, .45)" });
  SFX.bong();
  setMic("idle");
  if (S.typeOnly) { $("#typeIn").focus({ preventScroll: true }); return; }
  if (S.handsFree) countdown();
}
/* hands-free: a 3-2-1 arc around the mic, then it opens by itself */
function countdown() {
  const tok = T.tok, cd = $("#cd"), mic = $("#mic");
  ring.count = 0.001;
  mic.classList.add("counting");
  $("#micHint").innerHTML = `Your turn in… <span class="hide-phone">Space starts now</span><span class="show-phone-inline">tap to start now</span>`;
  const beat = calm() ? 0.6 : 0.8;
  const tl = gsap.timeline({ onComplete: () => {
    ring.count = 0; cd.textContent = ""; mic.classList.remove("counting");
    if (T && T.tok === tok && mic.dataset.state === "idle") run(listen());
  } });
  tl.to(ring, { count: 1, duration: beat * 3, ease: "none" }, 0);
  [3, 2, 1].forEach((n, i) => tl.add(() => {
    cd.textContent = n; SFX.tap();
    if (!calm()) gsap.fromTo(cd, { scale: 1.8, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.3, ease: "back.out(2.5)" });
  }, i * beat));
  T.cd = tl;
}
function cancelCountdown() { if (T && T.cd) { T.cd.kill(); T.cd = null; } if (ring) ring.count = 0; $("#cd").textContent = ""; $("#mic").classList.remove("counting"); }

/* ---------------- recording ---------------- */
const SILENCE_STOP_MS = 1400;   // stop this long after the learner goes quiet
const NO_SPEECH_STOP_MS = 8000; // give up if nothing is said
const MAX_ANSWER_MS = 60000;
const rec = { stream: null, recorder: null, ctx: null, source: null, analyser: null, buffer: null, chunks: [], startedAt: 0, lastVoiceAt: 0, heard: false, cancelled: false, floor: 0, floorSamples: 0, level: 0, shown: -1, tick: null };
function pickMime() {
  if (!window.MediaRecorder) return null;
  for (const type of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) if (MediaRecorder.isTypeSupported(type)) return type;
  return "";
}
const fmtTime = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
async function listen() {
  if (!T || busy.mic || T.qi < 0 || T.finished) return;
  if (!S.sttOk) { openType(); return; }
  const tok = T.tok;
  stopSpeech(); cancelCountdown(); closePops(); hideWhisper();
  SFX.unlock();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || pickMime() === null) {
    snack("This browser can't record audio. Type your answer instead.", { ms: 4000 }); openType(); return;
  }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (err) {
    if (!T || T.tok !== tok) return;
    if (err && (err.name === "NotAllowedError" || err.name === "SecurityError")) { setMic("blocked"); return; }
    snack("No microphone was found. Plug one in, or type your answer instead.", { ms: 5000 });
    setMic("idle"); return;
  }
  if (!T || T.tok !== tok || busy.mic) { stream.getTracks().forEach(t => t.stop()); return; }
  const mime = pickMime();
  rec.stream = stream;
  rec.recorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 48000 } : undefined);
  rec.chunks = []; rec.cancelled = false;
  rec.recorder.ondataavailable = e => { if (e.data && e.data.size) rec.chunks.push(e.data); };
  rec.recorder.onstop = onRecordingStopped;
  try {
    rec.ctx = rec.ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (rec.ctx.state === "suspended") await rec.ctx.resume();
    rec.source = rec.ctx.createMediaStreamSource(stream);
    rec.analyser = rec.ctx.createAnalyser();
    rec.analyser.fftSize = 2048; rec.analyser.smoothingTimeConstant = 0.8; rec.analyser.minDecibels = -100; rec.analyser.maxDecibels = -20;
    rec.buffer = new Float32Array(rec.analyser.fftSize);
    rec.source.connect(rec.analyser);
    field.attachAnalyser(rec.analyser);
  } catch (e) { rec.analyser = null; } // recording still works; only the wave and the auto-stop are missing
  rec.startedAt = performance.now(); rec.lastVoiceAt = rec.startedAt;
  rec.heard = !rec.analyser; rec.floor = 0; rec.floorSamples = 0; rec.level = 0; rec.shown = -1;
  rec.recorder.start(250);
  busy.mic = true;
  SFX.micOpen(); SFX.vibrate(15);
  setMic("listening");
  talkEl.classList.remove("actor-big");
  if (actor) actor.set("listen", { lean: phone() ? 1.5 : 4 });
  field.setMode("listen");
  live("Listening.");
  const partial = $("#partial");
  partial.innerHTML = `<small>You</small><span class="pw">Listening · 0:00</span>`;
  if (!calm()) gsap.fromTo(partial, { y: 12, opacity: 0, scale: 0.96 }, { y: 0, opacity: 1, scale: 1, duration: 0.3, ease: "back.out(2)" });
  rec.tick = () => listenFrame(tok);
  gsap.ticker.add(rec.tick);
}
function listenFrame(tok) {
  if (!busy.mic || !T || T.tok !== tok) return;
  const now = performance.now(), elapsed = now - rec.startedAt;
  if (rec.analyser) {
    rec.analyser.getFloatTimeDomainData(rec.buffer);
    let sum = 0; for (let i = 0; i < rec.buffer.length; i++) sum += rec.buffer[i] * rec.buffer[i];
    const rms = Math.sqrt(sum / rec.buffer.length);
    rec.level = Math.min(1, rms * 7);
    if (elapsed < 350) { rec.floor = (rec.floor * rec.floorSamples + rms) / (rec.floorSamples + 1); rec.floorSamples++; } // learn the room first
    const threshold = Math.max(0.012, rec.floor * 2.6);
    if (elapsed >= 350 && rms > threshold) { rec.heard = true; rec.lastVoiceAt = now; }
    if (rec.heard && now - rec.lastVoiceAt > SILENCE_STOP_MS) return stopListening();
    if (!rec.heard && elapsed > NO_SPEECH_STOP_MS) return stopListening();
  }
  if (elapsed > MAX_ANSWER_MS) return stopListening();
  const s = Math.floor(elapsed / 1000);
  if (s !== rec.shown) { rec.shown = s; const pw = $("#partial .pw"); if (pw) pw.textContent = `Listening · ${fmtTime(s)}`; }
}
function releaseMic() {
  if (rec.tick) { gsap.ticker.remove(rec.tick); rec.tick = null; }
  if (field && rec.analyser) field.detachAnalyser(rec.analyser);
  try { rec.source && rec.source.disconnect(); } catch (e) {}
  rec.source = null;
  if (rec.stream) rec.stream.getTracks().forEach(t => t.stop());
  rec.stream = null; rec.level = 0;
}
function stopListening(cancel = false) {
  if (!busy.mic) return;
  busy.mic = false;
  rec.cancelled = cancel;
  releaseMic();
  if (rec.recorder && rec.recorder.state !== "inactive") rec.recorder.stop();
  SFX.micClose();
  field.setLevel(0);
  if (cancel) {
    $("#partial").innerHTML = ""; setMic("idle"); if (actor) actor.set("idle"); field.setMode("idle");
    live("Stopped listening.");
  } else { T.writing = true; setMic("thinking"); if (actor) actor.react("nod"); field.setMode("think"); }
}
function micProblem(label, meta) {
  if (!T) return;
  T.writing = false;
  $("#partial").innerHTML = `<small>${esc(label)}</small><span class="pw">${esc(meta)}</span>`;
  setMic("idle"); if (actor) actor.set("worried", { hold: 2 }); field.setMode("idle");
  live(`${label} ${meta}`);
}
async function onRecordingStopped() {
  const recorder = rec.recorder; rec.recorder = null;
  if (rec.cancelled || !T) return;
  const tok = T.tok;
  if (!rec.heard) return micProblem("I didn't hear anything.", "Tap and try again, a little closer to the microphone.");
  const blob = new Blob(rec.chunks, { type: (recorder && recorder.mimeType) || "audio/webm" });
  rec.chunks = [];
  if (blob.size < 1200) return micProblem("That was too short to hear.", "Tap and say your whole answer.");
  T.lastBlob = blob;
  $("#partial .pw") && ($("#partial .pw").textContent = "Writing down what you said…");
  showThink(true);
  let text = "";
  try {
    const res = await fetch("/api/stt", { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
    if (res.status === 401) { location.href = "/login"; return; }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : `error ${res.status}`);
    text = (data.text || "").trim();
  } catch (err) {
    if (!T || T.tok !== tok) return;
    showThink(false);
    return micProblem("I couldn't write that down.", `${err.message} Tap to try again.`);
  }
  if (!T || T.tok !== tok) return;
  T.writing = false;
  if (!text) { showThink(false); return micProblem("I couldn't make out any words.", "Tap and try again."); }
  sendAnswer(text, { fromPartial: true });
}
function showThink(on) {
  const b = $("#thinkBub");
  if (T && T.thinkTl) { T.thinkTl.kill(); T.thinkTl = null; }
  if (on) {
    gsap.to(b, { opacity: 1, scale: 1, duration: 0.3, ease: "back.out(2)", overwrite: true });
    if (!calm() && T) T.thinkTl = gsap.to($$("i", b), { y: -5, duration: 0.3, stagger: 0.12, yoyo: true, repeat: -1, ease: "sine.inOut" });
    if (actor && actor.state !== "listen") actor.set("think");
  } else gsap.to(b, { opacity: 0, scale: 0.4, duration: 0.2, overwrite: true });
}

/* ---------------- an answer goes to the partner ---------------- */
function canAnswer() { return T && !T.finished && T.qi >= 0 && !busy.mic && !T.sending && $("#tray").hidden; }
async function sendAnswer(text, { fromPartial = false } = {}) {
  text = text.trim();
  if (!text || !T || T.finished || T.sending) return;
  const tok = T.tok;
  stopSpeech(); cancelCountdown(); hideWhisper();
  T.sending = true;
  setMic("thinking"); showThink(true); field.setMode("think");
  if (!T.ex || !T.ex.isConnected) T.ex = addExchange();
  const me = addMeMsg(T.ex, text, { fromPartial });
  await wait(0.25);
  if (!T || T.tok !== tok) return;
  flyKeywords(me);
  let res;
  try {
    res = T.kind === "lesson"
      ? await api("/api/lesson/chat", { lesson_id: T.id, step: T.step, message: text, history: T.history, level: S.level, personality: T.role })
      : await api("/api/chat", { message: text, history: T.history.slice(), mode: T.topic, level: S.level, personality: T.role });
  } catch (err) {
    if (!T || T.tok !== tok) return;
    T.sending = false; showThink(false);
    addError(`${PERSONAS[T.partner].name} couldn't answer: ${err.message}`, text);
    setMic("idle"); if (actor) actor.set("worried", { hold: 2 }); field.setMode("idle");
    return;
  }
  if (!T || T.tok !== tok) return;
  T.sending = false;
  await showResult(me, res);
}
/* the learner's own sentence, with room for inline edits */
function addMeMsg(ex, text, { fromPartial } = {}) {
  const m = document.createElement("div");
  m.className = "msg me";
  m.innerHTML = `<div class="bubble"><svg class="marks" aria-hidden="true"></svg><p class="said">${esc(text)}</p></div><div class="me-tools"></div>`;
  m._text = text; m._edits = [];
  ex.appendChild(m);
  const p = $("#partial");
  if (fromPartial && !calm() && p.textContent.trim()) {
    const pr = p.getBoundingClientRect(), mr = m.getBoundingClientRect();
    gsap.from(m, { y: pr.top - mr.top, x: (pr.left + pr.width / 2) - (mr.left + mr.width / 2), scale: 0.92, opacity: 0.4, duration: 0.45, ease: "power3.out", clearProps: "transform,opacity" });
  } else if (!calm()) gsap.from(m, { y: 20, opacity: 0, duration: 0.3, clearProps: "transform,opacity" });
  p.innerHTML = "";
  markKeywords(m);
  scrollConvo();
  return m;
}
function markKeywords(m) {
  const said = m.querySelector(".said"), text = m._text, ranges = [];
  T.vocab.forEach(w => { const mm = kwRegex(w).exec(text); if (mm) ranges.push({ a: mm.index, b: mm.index + mm[0].length, kind: "kw", w }); });
  (m._edits || []).forEach((e, i) => ranges.push({ a: e.a, b: e.b, kind: "ed", i, e }));
  ranges.sort((x, y) => x.a - y.a || (x.kind === "ed" ? -1 : 1));
  let out = "", pos = 0;
  ranges.forEach(r => {
    if (r.a < pos) return;
    out += esc(text.slice(pos, r.a));
    if (r.kind === "kw") out += `<span class="kw" data-w="${esc(r.w)}">${esc(text.slice(r.a, r.b))}</span>`;
    else out += `<span class="ed" data-i="${r.i}" data-t="${esc(r.e.type)}" tabindex="0" role="button" aria-label="Suggested change: ${esc(r.e.from)} to ${esc(r.e.to || "remove it")}, ${esc(r.e.type)}"><span class="old">${esc(text.slice(r.a, r.b))}</span></span>`;
    pos = r.b;
  });
  out += esc(text.slice(pos));
  said.innerHTML = out;
}
/* key words said in the answer fly to the key words counter */
function flyKeywords(me) {
  let k = 0;
  $$(".said .kw", me).forEach(span => {
    const w = span.dataset.w;
    if (T.used.has(w)) return;
    T.used.add(w);
    const delay = k++ * 0.22;
    gsap.delayedCall(delay, () => {
      if (!T) return;
      const r = span.getBoundingClientRect();
      if (delay === 0 && actor) actor.react("kw");
      flyTo(w, r, $("#kwBtn"), "", to => {
        if (!T) return;
        SFX.keyword(T.used.size);
        const dot = $$("#kwDots i")[T.vocab.indexOf(w)];
        if (dot) {
          dot.classList.add("on");
          const dr = dot.getBoundingClientRect();
          burstAt(dr.left + dr.width / 2, dr.top + dr.height / 2, PERSONAS[T.partner].color);
          if (!calm()) gsap.fromTo(dot, { scale: 3.2 }, { scale: 1, duration: 0.5, ease: "back.out(3)" });
        }
        const chip = $(`#kwChips li[data-w="${CSS.escape(w)}"]`); if (chip) chip.classList.add("on");
        $("#kwN").textContent = `${T.used.size}/${T.vocab.length}`;
        if (!calm()) gsap.fromTo("#kwBtn", { scale: 1 }, { scale: 1.12, duration: 0.12, yoyo: true, repeat: 1 });
        sparkleAt(to.left + to.width / 2, to.top + to.height / 2, PERSONAS[T.partner].color, 150);
      });
    });
  });
}
/* the server's edits, checked against the sentence they belong to */
function toEdits(text, res) {
  const list = Array.isArray(res.edits) ? res.edits : [];
  const out = [];
  let last = -1;
  list.slice().sort((a, b) => a.start - b.start).forEach(e => {
    if (!(e.end > e.start) || e.end > text.length || e.start < last) return;
    out.push({ from: text.slice(e.start, e.end), to: e.replacement || "", type: e.type || "grammar", why: e.why || "", a: e.start, b: e.end, state: "open" });
    last = e.end;
  });
  return out;
}

async function showResult(me, res) {
  const tok = T.tok;
  showThink(false);
  me._edits = toEdits(me._text, res);
  me._res = res;
  const n = me._edits.length;
  if (n || (res.corrected && res.corrected.trim() && res.corrected.trim() !== me._text)) T.corrections++;
  T.results.push({ text: me._text, edits: me._edits, me });
  // free talk has no last question: after the first answer it can be finished by hand
  if (T.kind === "free") $("#finishFree").hidden = false;
  const isLesson = T.kind === "lesson";
  const prevStep = T.step;
  if (isLesson) { T.step = res.step; T.finished = !!res.finished; if (res.total) T.total = res.total; }
  const replyText = isLesson && res.finished && res.closing ? `${res.reply} ${res.closing}` : res.reply;
  T.history.push({ role: "user", content: me._text }, { role: "assistant", content: [replyText, res.question].filter(Boolean).join(" ") });
  T.pendingQ = isLesson && !res.finished ? res.question || "" : "";
  T.summary = res.summary || "";
  // the tray comes first, with its sound, before the partner talks
  const tray = $("#tray"); tray.hidden = false;
  tray.classList.toggle("is-fix", n > 0);
  if (n === 0) {
    T.clean++;
    $("#trayIco").innerHTML = `<svg viewBox="0 0 32 32"><path d="M7 16.5l6 6L25.5 10"/></svg>`;
    $("#trayH").textContent = ["Clear answer!", "Nicely said!", "That works!", "Good one!"][(T.results.length + T.clean) % 4];
    $("#trayP").textContent = T.clean >= 2 ? `${T.clean} clean answers in a row.` : "No changes needed.";
    SFX.clean(T.clean); SFX.vibrate([12, 40, 12]);
    thump($("#convo"));
  } else {
    T.clean = 0;
    $("#trayIco").innerHTML = `<svg viewBox="0 0 32 32"><path d="M8 24l3-1 12-12-2-2L9 21zM19 9l4 4"/></svg>`;
    $("#trayH").textContent = n === 1 ? "1 small fix" : `${n} small fixes`;
    $("#trayP").textContent = "Tap an underlined word, or apply them all.";
    SFX.fixes(); SFX.vibrate(30);
  }
  updateStreak();
  $("#applyAll").hidden = n < 2;
  $("#applyAll .b3-front").innerHTML = trl(phone() ? "Apply all" : `Apply all (${n})`, "Hepsini uygula");
  $("#reviewBtn").hidden = n === 0;
  $("#reviewBtn .b3-front").textContent = `Review ${n}`;
  $("#undoBtn").hidden = true;
  talkEl.classList.add("tray-open");
  talkEl.classList.remove("actor-big");
  $("#nextQ .b3-front").innerHTML = !isLesson ? trl("Your turn", "Sıra sende")
    : T.finished ? trl(phone() ? "Finish" : "Finish the lesson", "Bitir")
    : T.pendingQ ? trl(phone() ? "Next" : "Next question", "Sonraki soru") : trl("Try again", "Tekrar dene");
  setTrayRoom(true);
  gsap.fromTo(tray.querySelector(".tray-in"), { yPercent: 105 }, { yPercent: 0, duration: calm() ? 0.15 : 0.36, ease: "power3.out", delay: calm() ? 0 : 0.08 });
  if (!calm()) gsap.fromTo("#trayIco", { scale: 0.2, rotation: -30 }, { scale: 1, rotation: 0, duration: 0.45, ease: "back.out(2.5)", delay: 0.15 });
  if (actor) actor.set(n === 0 ? "good" : "fix", { hold: n === 0 ? 2.2 : 3.2 });
  if (T.finished && window.prepDone) gsap.delayedCall(0.6, prepDone);
  setMic("partner");
  markKeywords(me);
  await wait(0.5); alive(tok);
  if (!n) addLegacyFix(me, res);
  const reply = addPartnerMsg(T.ex, replyText);
  if (n) addFixList(me);
  drawMarks(me, true);
  wireMe(me);
  if (n) { const c = $("#convo"); gsap.delayedCall(0.05, () => { const top = Math.max(0, me.offsetTop - 10); if (calm()) c.scrollTop = top; else gsap.to(c, { scrollTop: top, duration: 0.45, ease: "power2.out", overwrite: true }); }); }
  if (isLesson && (res.answered || T.step > prevStep || T.finished)) { fillProgress(prevStep); tickGoal(); }
  await speak(reply, replyText, { gesture: n ? "fix" : "good", after: () => n && $("#tray").classList.contains("is-fix") ? "fix" : n && me._edits.some(e => e.state === "applied") ? "clap" : null });
  alive(tok);
  setMic("next");
  if (S.handsFree && n === 0) T.auto = gsap.delayedCall(2.2, () => { if (T && T.tok === tok && !$("#tray").hidden) run(nextQuestion()); });
}
/* older answers with no word positions: "a better way to say it", shown under the sentence */
function addLegacyFix(me, res) {
  const corrected = (res.corrected || "").trim(), why = (res.explanation || res.correction || "").trim();
  if (!corrected || corrected === me._text) return;
  const p = document.createElement("p");
  p.className = "legacy-fix";
  p.innerHTML = `<b>A better way to say it:</b> ${esc(corrected)}${why ? `<span>${esc(why)}</span>` : ""}`;
  me.querySelector(".bubble").after(p);
}
/* an English label with a small Turkish line under it, for beginners or when Turkish labels are on */
function trl(en, tr) { return `<span class="trl-w"><span>${esc(en)}</span><small class="trl" lang="tr">${esc(tr)}</small></span>`; }
/* while the tray is up, the dock keeps room above it for the voice wave, so the tray never covers it */
function setTrayRoom(on) {
  const dock = $("#dock");
  if (!on) { dock.style.minHeight = ""; return; }
  requestAnimationFrame(() => {
    const need = $("#tray .tray-in").offsetHeight + $("#vband").offsetHeight + 10;
    if (dock.offsetHeight < need) dock.style.minHeight = need + "px";
    placeSources();
  });
}
function updateStreak() {
  const s = $("#streak");
  if (T.clean >= 2) {
    s.textContent = `${T.clean} clean in a row`;
    gsap.fromTo(s, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.4, ease: "back.out(2.6)" });
    $("#prog").classList.add("hot");
    if (!calm()) gsap.fromTo("#prog .shine", { xPercent: -120 }, { xPercent: 320, duration: 0.9, ease: "power2.inOut" });
  } else { gsap.to(s, { scale: 0, opacity: 0, duration: 0.2 }); $("#prog").classList.remove("hot"); }
}
function fillProgress(i) {
  const seg = $$("#prog .seg b")[i];
  if (!seg) return;
  gsap.to(seg, { scaleX: 1, duration: calm() ? 0.2 : 0.55, ease: calm() ? "power1.out" : "back.out(1.6)" });
  $("#prog").setAttribute("aria-valuenow", i + 1);
}
/* goals tick off as the questions are answered */
function tickGoal() {
  const n = T.goals.length, q = T.total || 1;
  const target = Math.min(n, Math.ceil((Math.min(T.step, q) / q) * n) + (T.finished ? n : 0));
  while (T.goalsDone < Math.min(n, target)) {
    const li = $$("#goalList li")[T.goalsDone];
    li.classList.add("ok");
    gsap.to(li.querySelector("path"), { strokeDashoffset: 0, duration: 0.4, ease: "power2.out", delay: 0.1 });
    T.goalsDone++;
    $("#goalsN").textContent = `${T.goalsDone}/${n}`; $("#goalsVis").textContent = `${T.goalsDone}/${n}`;
    $("#goalsBtn").setAttribute("aria-label", `Goals, ${T.goalsDone} of ${n} done`);
    gsap.to("#goalsRing", { attr: { "stroke-dashoffset": 106.8 * (1 - T.goalsDone / n) }, duration: calm() ? 0.01 : 0.6, ease: "power2.out" });
    if (!calm()) { gsap.fromTo("#goalsBtn .gdot", { scale: 0 }, { scale: 1, duration: 0.35, ease: "back.out(3)" }); gsap.fromTo("#goalsBtn", { scale: 1 }, { scale: 1.12, duration: 0.12, yoyo: true, repeat: 1 }); }
    else gsap.set("#goalsBtn .gdot", { scale: 1 });
  }
}
async function closeTray() {
  const trayIn = $("#tray .tray-in");
  if (undoT) { undoT.kill(); undoT = null; }
  await new Promise(r => gsap.to(trayIn, { yPercent: 105, duration: calm() ? 0.1 : 0.22, ease: "power2.in", onComplete: r }));
  $("#tray").hidden = true;
  $("#tray").classList.remove("is-polished"); $("#nextQ").classList.remove("nudge");
  talkEl.classList.remove("tray-open");
  setTrayRoom(false);
}
/* the tray's main button: the next question, the finish, or (free talk) your turn again */
async function nextQuestion() {
  if (!T || $("#tray").hidden) return;
  const tok = T.tok;
  if (T.auto) T.auto.kill();
  stopSpeech(); closePops();
  setMic(T.kind === "lesson" && (T.finished || T.pendingQ) ? "partner" : "idle");
  await closeTray();
  alive(tok);
  if (T.kind === "lesson" && T.finished) return finishSession();
  if (T.kind === "lesson" && T.pendingQ) { const q = T.pendingQ; T.pendingQ = ""; return askQuestion(q); }
  afterPartner();
}

/* ---------------- dock controls ---------------- */
$("#mic").onclick = () => {
  if (!T) return;
  const st = $("#mic").dataset.state;
  pressFx($("#mic"));
  if (st === "listening") return stopListening();
  if (st === "blocked") { setMic("idle"); return run(listen()); }
  if (!$("#tray").hidden) return run(nextQuestion());
  if (T.qi < 0) { stopSpeech(); return; } // during the opening the mic only skips ahead
  if (st === "partner") stopSpeech();
  if (T.sending) return;
  run(listen());
};
$("#blockedRetry").onclick = () => { setMic("idle"); run(listen()); };
$("#blockedType").onclick = () => { setMic("idle"); openType(); };
$("#typeBtn").onclick = () => openType();
$("#typeClose").onclick = () => {
  if (!S.sttOk) return;
  S.typeOnly = false; $("#cantSpeak").checked = false; $("#typeForm").hidden = true; $("#dockRow").hidden = false; $("#typeBtn").setAttribute("aria-expanded", "false");
};
function openType() {
  const f = $("#typeForm");
  f.hidden = false; $("#dockRow").hidden = true; $("#typeBtn").setAttribute("aria-expanded", "true");
  $("#typeClose").hidden = !S.sttOk; $("#cantSpeak").closest("label").hidden = !S.sttOk;
  if (!calm()) gsap.from(f, { y: 20, opacity: 0, duration: 0.25 });
  $("#typeIn").focus({ preventScroll: true });
}
// a plain timer, not gsap.delayedCall: gsap's clock stops while the tab is hidden, so the 15 minutes would too
let typeOnlyTimer = 0;
$("#cantSpeak").onchange = e => {
  S.typeOnly = e.target.checked; clearTimeout(typeOnlyTimer);
  if (!S.typeOnly) return;
  snack("The mic stays off for 15 minutes. Type your answers.", { ms: 3500 });
  typeOnlyTimer = setTimeout(() => { S.typeOnly = false; $("#cantSpeak").checked = false; }, 15 * 60 * 1000);
};
$("#typeForm").onsubmit = e => {
  e.preventDefault();
  if (!T || !$("#tray").hidden || T.sending || busy.mic || T.finished) return;
  const text = $("#typeIn").value.trim();
  if (!text) { $("#typeIn").focus(); return; }
  if (T.qi < 0) { stopSpeech(); return; }
  $("#typeIn").value = "";
  if (!S.typeOnly && S.sttOk) { $("#typeForm").hidden = true; $("#dockRow").hidden = false; }
  sendAnswer(text);
};
$("#handsFree").onchange = e => { S.handsFree = e.target.checked; saveSettings(); if (S.handsFree && T && $("#mic").dataset.state === "idle" && $("#tray").hidden) countdown(); else if (!S.handsFree) { cancelCountdown(); if ($("#mic").dataset.state === "idle") setMic("idle"); } };
$("#helpBtn").onclick = () => {
  if (!T) return;
  const unused = T.vocab.find(w => !T.used.has(w)) || "";
  const starter = unused ? `I think ${unused} is …` : "I think … because …";
  const w = $("#whisper");
  const html = T.vocab.length ? esc(starter).replace(new RegExp("\\b(" + T.vocab.map(reMeta).join("|") + ")\\w*", "i"), m => `<span class="kw">${m}</span>`) : esc(starter);
  w.innerHTML = `<small>${PERSONAS[T.partner].name} whispers</small>${html}`;
  w.hidden = false;
  if (!calm()) gsap.fromTo(w, { y: 16, opacity: 0, scale: 0.95 }, { y: 0, opacity: 1, scale: 1, duration: 0.3, ease: "back.out(1.8)" });
  if (T.whisperT) T.whisperT.kill();
  T.whisperT = gsap.delayedCall(7, hideWhisper);
};
function hideWhisper() { const w = $("#whisper"); if (!w.hidden) gsap.to(w, { opacity: 0, y: 10, duration: 0.18, onComplete: () => { w.hidden = true; gsap.set(w, { clearProps: "all" }); } }); }
$("#goalsBtn").onclick = () => togglePop($("#goals"), $("#goalsBtn"));
$("#kwBtn").onclick = () => togglePop($("#kwTray"), $("#kwBtn"));
function togglePop(p, b) {
  const open = p.hidden;
  closePops(open ? p : null);
  p.hidden = !open; b.setAttribute("aria-expanded", String(open));
  if (open && !calm()) gsap.fromTo(p, { y: -8, opacity: 0, scale: 0.97, transformOrigin: "90% 0" }, { y: 0, opacity: 1, scale: 1, duration: 0.2, ease: "power2.out" });
}
/* message tools: hear it again, slower */
$("#convo").addEventListener("click", e => {
  const b = e.target.closest("[data-act]");
  const kwd = e.target.closest(".kwd");
  if (kwd) return showGloss(kwd);
  if (!b || !T) return;
  const msg = b.closest(".msg"), act = b.dataset.act;
  if ((act === "replay" || act === "slow") && !busy.mic) {
    pressFx(b);
    const wasIdle = $("#mic").dataset.state;
    speak(msg, msg._text, { rate: act === "slow" ? Math.max(0.6, S.rate * 0.75) : S.rate }).then(() => { if (T && !busy.mic && !T.sending) setMic($("#tray").hidden ? (wasIdle === "next" ? "next" : T.qi >= 0 ? "idle" : "partner") : "next"); });
  }
});
function showGloss(kwd) {
  $$(".tip").forEach(t => t.remove());
  const w = kwd.dataset.w, v = T.L && T.L.vocabulary.find(x => x.word === w);
  if (!v) return;
  const tip = document.createElement("div"); tip.className = "tip"; tip.setAttribute("role", "tooltip");
  tip.innerHTML = `<b>${esc(w)}</b><br>${esc(v.meaning)}`;
  $("#popLayer").appendChild(tip);
  const r = kwd.getBoundingClientRect();
  tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, r.left)) + "px";
  tip.style.top = scrollY + r.bottom + 8 + "px";
  gsap.fromTo(tip, { opacity: 0, y: -4 }, { opacity: 1, y: 0, duration: 0.15 });
}
$("#finishFree").onclick = () => { if (T && T.kind === "free" && T.results.length) finishSession(); };
$("#closeTalk").onclick = () => { if (leaveSession()) go("home"); };
function endTalk(navigate = true) {
  if (!T) { if (navigate) go("home"); return; }
  stopSpeech();
  if (busy.mic) stopListening(true);
  busy.mic = false; busy.tts = false;
  if (T.auto) T.auto.kill();
  cancelCountdown();
  T.tok = {};
  if (actor) actor.set("idle");
  T = null;
  S.sessionVoice = null; buildVoicePick();
  if (navigate) go("home");
}
SCREEN_LEAVE.talk = () => { if (typeof confettiFx !== "undefined") confettiFx.clear(); field && field.stop(); stopTalkTicker(); $("#done").hidden = true; document.body.dataset.partner = ""; dropActor(actor); actor = null; };

/* ---------------- keyboard: Space answers, Enter goes on, Esc stops ---------------- */
document.addEventListener("keydown", e => {
  if ($("#settings").open) return;
  const tag = (e.target.tagName || "").toLowerCase();
  const typing = tag === "input" || tag === "textarea" || tag === "select" || e.target.isContentEditable;
  if (e.key === "Escape") {
    if ($(".pcard") || $(".npop") || !$("#goals").hidden || !$("#kwTray").hidden) { closePops(); return; }
    if (busy.mic) { stopListening(true); return; }
    if (busy.tts) { stopSpeech(); return; }
    return;
  }
  if (S.screen !== "talk" || !T || typing || !$("#done").hidden) return;
  const onButton = tag === "button" || tag === "a" || tag === "summary";
  if ((e.key === "Enter" || e.code === "Space") && !$("#tray").hidden && !onButton && !e.repeat) { e.preventDefault(); if (!$(".pcard")) run(nextQuestion()); return; }
  if (e.code === "Space" && !onButton && !e.repeat) {
    e.preventDefault();
    if ($("#mic").disabled || $("#dockRow").hidden) return;
    $("#mic").classList.add("is-pressed");
    $("#mic").click();
  }
});
document.addEventListener("keyup", e => { if (e.code === "Space") $("#mic").classList.remove("is-pressed"); });
