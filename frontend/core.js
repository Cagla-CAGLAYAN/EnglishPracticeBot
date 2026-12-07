/* SpeakUp, part 1: shared state, storage, the API, colours and motion, screens, small effects,
   voices (device, Groq, Kokoro, Supertonic) and Settings.
   Scripts load in order: core.js, home.js, talk.js, fixes.js, boot.js. They share the page's
   global scope on purpose (no build step), so names here are used by the others. */
"use strict";
gsap.registerPlugin(MotionPathPlugin, CustomEase);
CustomEase.create("pop", "M0,0 C0.34,1.56 0.64,1 1,1");

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const wait = s => new Promise(r => gsap.delayedCall(s, r));
const CANCEL = { cancelled: true };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const reMeta = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const phone = () => innerWidth < 760;
const calm = () => document.documentElement.hasAttribute("data-calm");
const run = p => { if (p && p.catch) p.catch(e => { if (e !== CANCEL) console.error(e); }); return p; };
addEventListener("unhandledrejection", e => { if (e.reason === CANCEL) e.preventDefault(); });
const live = t => { const el = $("#live"); el.textContent = ""; gsap.delayedCall(0.05, () => el.textContent = t); };

const { Actor, svg: charSvg, PERSONAS } = window.SpeakUpChars;
const SFX = window.SpeakUpSfx;
const STAGE_C = [null, ["var(--s1)", "var(--s1-lip)", "var(--s1-ink)"], ["var(--s2)", "var(--s2-lip)", "var(--s2-ink)"], ["var(--s3)", "var(--s3-lip)", "var(--s3-ink)"], ["var(--s4)", "var(--s4-lip)", "var(--s4-ink)"]];
const STAGE_HEX = [null, "#FFB627", "#3AA8F5", "#F0628A", "#2EC4A0"];
/* the API names partners by role; the stage draws them by name */
const ROLE_KEY = { teacher: "emma", friend: "jake", interviewer: "sarah" };
const KEY_ROLE = { emma: "teacher", jake: "friend", sarah: "interviewer" };
const MODES = [["free_talk", "Anything"], ["grammar", "Grammar focus"], ["vocabulary", "New words"], ["travel", "Travel"], ["business", "Work and business"]];
const LEVELS = [["beginner", "Beginner", "A1–A2"], ["intermediate", "Intermediate", "B1–B2"], ["advanced", "Advanced", "C1–C2"]];

/* ---------------- storage: the same keys as before, so nobody loses their progress ---------------- */
const SETTINGS_KEY = "epb-settings", PROGRESS_KEY = "epb-progress", THEME_KEY = "epb-theme";
function loadJson(key) { try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch (e) { return {}; } }
const saved = loadJson(SETTINGS_KEY);
const S = {
  screen: "boot",
  level: ["beginner", "intermediate", "advanced"].includes(saved.level) ? saved.level : "intermediate",
  partner: ROLE_KEY[saved.partner] ? saved.partner : "teacher",
  topic: MODES.some(m => m[0] === saved.topic) ? saved.topic : "free_talk",
  rate: Number(saved.rate) > 0 ? Number(saved.rate) : 1,
  ttsEngine: saved.ttsEngine || "",
  voices: { ...(saved.voices || {}) },
  autoSpeak: saved.autoSpeak != null ? !!saved.autoSpeak : true,
  handsFree: !!saved.handsFree,
  randomVoice: !!saved.randomVoice,
  sfx: saved.sfx != null ? !!saved.sfx : true,
  anim: saved.anim != null ? !!saved.anim : true,
  vibe: !!saved.vibe,
  trHelp: !!saved.trHelp,
  curriculum: null, options: null, sttOk: true, sessionVoice: null
};
function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      level: S.level, partner: S.partner, topic: S.topic, rate: String(S.rate), ttsEngine: S.ttsEngine, voices: S.voices,
      autoSpeak: S.autoSpeak, handsFree: S.handsFree, randomVoice: S.randomVoice, sfx: S.sfx, anim: S.anim, vibe: S.vibe, trHelp: S.trHelp
    }));
  } catch (e) {}
}
const progress = () => loadJson(PROGRESS_KEY);
function saveLessonResult(id, result) {
  const p = progress(); p[id] = result;
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)); } catch (e) {}
}

/* ---------------- the API ---------------- */
async function api(path, body) {
  const res = await fetch(path, body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (res.status === 401) { location.href = "/login"; throw new Error("Please log in again."); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : `Server error (${res.status})`);
  return data;
}

/* ---------------- curriculum helpers ---------------- */
function lessonOrder() {
  const c = S.curriculum; if (!c) return [];
  const order = new Map(c.stages.map((s, i) => [s.id, i]));
  return [...c.lessons].sort((a, b) => order.get(a.stage) - order.get(b.stage));
}
const lessonById = id => S.curriculum && S.curriculum.lessons.find(l => l.id === id);
const lessonIndex = id => lessonOrder().findIndex(l => l.id === id);
const stageNo = l => S.curriculum.stages.findIndex(s => s.id === l.stage) + 1;
function nextLesson() { const done = progress(); return lessonOrder().find(l => !done[l.id]) || null; }
const wordsUsedTotal = () => Object.values(progress()).reduce((n, r) => n + (Number(r && r.wordsUsed) || 0), 0);
const kwRegex = w => new RegExp("\\b" + w.split(/\s+/).map(p => reMeta(p.length >= 4 ? p.replace(/[ey]$/, "") : p) + "[a-z]*").join("\\s+"), "i");

/* ---------------- colours and motion ---------------- */
const systemNight = matchMedia("(prefers-color-scheme: dark)");
const themePref = () => { const t = localStorage.getItem(THEME_KEY); return t === "day" || t === "night" ? t : "system"; };
const effectiveTheme = () => document.documentElement.dataset.theme === "day" ? "day" : "night";
let field = null;
function applyTheme(pref, animate) {
  try { if (pref === "day" || pref === "night") localStorage.setItem(THEME_KEY, pref); else localStorage.removeItem(THEME_KEY); } catch (e) {}
  const t = pref === "system" ? (systemNight.matches ? "night" : "day") : pref;
  const doIt = () => {
    document.documentElement.dataset.theme = t;
    $('meta[name="theme-color"]').content = t === "day" ? "#E8F0F8" : "#0E1B2C";
    if (field) field.setTheme(t === "day");
    const b = $("#themeBtn");
    b.querySelector("use").setAttribute("href", t === "day" ? "#i-moon" : "#i-sun");
    b.setAttribute("aria-label", t === "day" ? "Switch to night colours" : "Switch to day colours");
    $$("#themeSeg [role=radio]").forEach(x => x.setAttribute("aria-checked", String(x.dataset.k === themePref())));
  };
  if (animate && document.startViewTransition && !calm()) {
    const r = $("#themeBtn").getBoundingClientRect();
    document.documentElement.style.setProperty("--vx", r.left + r.width / 2 + "px");
    document.documentElement.style.setProperty("--vy", r.top + r.height / 2 + "px");
    document.startViewTransition(doIt);
  } else doIt();
}
systemNight.addEventListener("change", () => { if (themePref() === "system") applyTheme("system"); });
function applyTr() { document.documentElement.toggleAttribute("data-tr", S.level === "beginner" || !!S.trHelp); }
const actors = new Set();
function applyMotion() {
  const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches || !S.anim;
  document.documentElement.toggleAttribute("data-calm", isCalm);
  if (field) field.calm = isCalm;
  actors.forEach(a => a.setCalm(isCalm));
}
function makeActor(el, key, opts = {}) { const a = new Actor(el, key, { ...opts, calm: calm() }); actors.add(a); return a; }
function dropActor(a) { if (!a) return; a.destroy(); actors.delete(a); }

/* ---------------- screens ---------------- */
const SCREEN_ENTER = {}, SCREEN_LEAVE = {};
function go(name, opts = {}) {
  const prev = S.screen;
  if (prev === name && !opts.force) return;
  closePops();
  const out = prev && $("#" + prev);
  const show = () => {
    if (SCREEN_LEAVE[prev]) SCREEN_LEAVE[prev]();
    $$(".screen").forEach(s => { if (opts.keepPrev && s.id === prev) return; s.hidden = s.id !== name; });
    document.body.classList.toggle("keep-prev", !!opts.keepPrev);
    document.body.dataset.screen = name;
    S.screen = name;
    $("#appbar").hidden = !["home", "free"].includes(name);
    $$(".tab").forEach(t => { if (t.dataset.go === name) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current"); });
    placeVoicePick();
    if (!opts.keepScroll && !opts.keepPrev) scrollTo(0, 0);
    const el = $("#" + name);
    if (SCREEN_ENTER[name]) SCREEN_ENTER[name](opts);
    if (!opts.instant && el && name !== "talk") gsap.fromTo(el, { opacity: 0, y: calm() ? 0 : 14 }, { opacity: 1, y: 0, duration: calm() ? 0.2 : 0.35, ease: "power3.out", clearProps: "transform,opacity" });
  };
  if (out && !out.hidden && !opts.instant && prev !== "talk") {
    gsap.to(out, { opacity: 0, y: calm() ? 0 : -8, duration: calm() ? 0.1 : 0.18, ease: "power2.in", onComplete: () => { gsap.set(out, { clearProps: "opacity,transform" }); show(); } });
  } else show();
}

/* ---------------- small effects ---------------- */
let sparkleData = null;
fetch("assets/sparkle.json").then(r => r.ok ? r.json() : null).then(d => { sparkleData = d; }).catch(() => {});
function sparkleAt(x, y, hex = "#FFB627", size = 200) {
  if (calm() || !window.lottie || !sparkleData) return;
  const box = document.createElement("div");
  box.className = "sparkle";
  box.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:${size}px;height:${size}px;margin:${-size / 2}px 0 0 ${-size / 2}px`;
  $("#flyers").appendChild(box);
  const n = parseInt(hex.slice(1), 16), col = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1];
  const data = JSON.parse(JSON.stringify(sparkleData), (k, v) => (k === "c" && v && Array.isArray(v.k) && v.k[0] === 1 && Math.abs(v.k[1] - 0.714) < 0.01) ? { a: 0, k: col } : v);
  const anim = lottie.loadAnimation({ container: box, renderer: "svg", loop: false, autoplay: true, animationData: data });
  anim.addEventListener("complete", () => { anim.destroy(); box.remove(); });
}
function snack(text, { action, onAction, ms = 5000 } = {}) {
  const el = $("#snack");
  el.innerHTML = `<span>${esc(text)}</span>${action ? `<button type="button"><svg class="ico sm"><use href="#i-undo"/></svg>${esc(action)}</button>` : ""}<i class="bar"></i>`;
  el.hidden = false;
  if (snack.t) snack.t.kill();
  gsap.fromTo(el, { y: 30, opacity: 0, xPercent: -50, x: 0 }, { y: 0, opacity: 1, duration: calm() ? 0.1 : 0.3, ease: "back.out(1.6)" });
  gsap.fromTo(el.querySelector(".bar"), { scaleX: 1 }, { scaleX: 0, duration: ms / 1000, ease: "none" });
  const hide = () => gsap.to(el, { y: 30, opacity: 0, duration: 0.2, onComplete: () => el.hidden = true });
  snack.t = gsap.delayedCall(ms / 1000, hide);
  if (action) el.querySelector("button").onclick = () => { snack.t.kill(); hide(); onAction && onAction(); };
}
function burstAt(x, y, color) {
  if (calm()) return;
  const ring = document.createElement("i"); ring.className = "burst";
  ring.style.left = x + "px"; ring.style.top = y + "px"; ring.style.borderColor = color;
  $("#flyers").appendChild(ring);
  gsap.fromTo(ring, { scale: 0.4, opacity: 1 }, { scale: 4.2, opacity: 0, duration: 0.55, ease: "power2.out", onComplete: () => ring.remove() });
  for (let i = 0; i < 8; i++) {
    const d = document.createElement("i"); d.className = "burst dot"; d.style.background = color;
    d.style.left = x + "px"; d.style.top = y + "px";
    $("#flyers").appendChild(d);
    const a = (i / 8) * Math.PI * 2;
    gsap.to(d, { x: Math.cos(a) * 34, y: Math.sin(a) * 34, opacity: 0, scale: 0.4, duration: 0.5, ease: "power2.out", onComplete: () => d.remove() });
  }
}
function wobble(el) {
  if (calm()) return gsap.fromTo(el, { opacity: 0.6 }, { opacity: 1, duration: 0.3 });
  gsap.timeline().to(el, { x: -6, duration: 0.07 }).to(el, { x: 6, duration: 0.07 }).to(el, { x: -3, duration: 0.07 }).to(el, { x: 0, duration: 0.07 });
}
function thump(el) { if (!calm()) gsap.timeline().to(el, { y: 2, duration: 0.06 }).to(el, { y: 0, duration: 0.06 }); }
function pressFx(btn) { btn.classList.add("is-pressed"); gsap.delayedCall(0.12, () => btn.classList.remove("is-pressed")); }
function closePops(except) {
  $$(".npop, .pcard, .tip, .scrim").forEach(p => { if (p !== except) p.remove(); });
  ["#goals", "#kwTray"].forEach(s => { const el = $(s); if (el && el !== except && !el.hidden) el.hidden = true; });
  $("#goalsBtn").setAttribute("aria-expanded", "false"); $("#kwBtn").setAttribute("aria-expanded", "false");
  $$(".ed.focus").forEach(e => e.classList.remove("focus"));
}
function flyTo(text, fromRect, toEl, cls = "", onLand) {
  const to = toEl.getBoundingClientRect();
  const f = document.createElement("span");
  f.className = "flyer " + cls; f.textContent = text;
  $("#flyers").appendChild(f);
  const sx = fromRect.left, sy = fromRect.top, ex = to.left + to.width / 2 - 20, ey = to.top + to.height / 2 - 14;
  if (calm()) { f.remove(); onLand && onLand(to); return; }
  gsap.set(f, { x: sx, y: sy, scale: 0.8, transformOrigin: "50% 50%" });
  gsap.timeline({ onComplete: () => { f.remove(); onLand && onLand(to); } })
    .to(f, { motionPath: { path: [{ x: sx, y: sy }, { x: (sx + ex) / 2, y: Math.min(sy, ey) - 120 }, { x: ex, y: ey }], curviness: 1.2 }, duration: 0.62, ease: "power3.inOut" }, 0)
    .to(f, { scale: cls === "sent" ? 1.05 : 1.45, rotation: -6, duration: 0.3, ease: "power2.out" }, 0)
    .to(f, { scale: 0.45, rotation: 0, opacity: 0.25, duration: 0.2, ease: "power2.in" }, 0.44);
}
/* the app bar counts what really happened: lessons done and key words used in answers */
function syncHud() {
  const all = lessonOrder(), done = progress();
  $("#lessonsN").textContent = all.filter(l => done[l.id]).length;
  $("#lessonsOf").textContent = "/" + (all.length || 12);
  $("#wordsN").textContent = wordsUsedTotal();
}

/* ============================================================
   VOICES
   "browser" is speechSynthesis, English voices only. "groq" (web and desktop), "kokoro" and
   "supertonic" (desktop) are made by POST /api/tts and come back as audio files.
   ============================================================ */
const synth = window.speechSynthesis;
const ttsEngines = {};
const exhausted = new Set();      // engines that hit their daily limit: the device voice reads until reload
let noVoiceToldOnce = false;
const NO_EN_VOICE = "No English voice on this device. Add one in Windows Settings > Time & language > Speech > Add voices.";

const browserVoices = () => (synth ? synth.getVoices().filter(v => /^en[-_]/i.test(v.lang)) : []);
/* The device voice must be English: on a Turkish Windows the default voice is Turkish and reads English
   with a Turkish accent. With no English voice nothing is read aloud. */
function englishVoice(name) {
  const voices = browserVoices();
  return voices.find(v => v.name === name) || voices.find(v => /natural|neural|google us english|aria|jenny/i.test(v.name)) ||
    voices.find(v => /^en[-_]US/i.test(v.lang)) || voices[0] || null;
}
const currentEngine = () => (S.ttsEngine === "browser" || (ttsEngines[S.ttsEngine] && ttsEngines[S.ttsEngine].available)) ? S.ttsEngine : "browser";
function engineVoices(engine) {
  if (engine === "browser") return browserVoices().map(v => ({ id: v.name, label: v.name.replace(/^Microsoft /, ""), kind: v.lang }));
  const e = ttsEngines[engine]; return e ? e.voices.map(v => ({ id: v.id, label: v.label, kind: e.name })) : [];
}
function savedVoiceId(engine) {
  const list = engineVoices(engine), want = S.voices[engine];
  if (list.some(v => v.id === want)) return want;
  if (engine === "browser") { const v = englishVoice(want); return v ? v.name : ""; }
  return ttsEngines[engine] ? ttsEngines[engine].default_voice : "";
}
const savedVoice = () => { const engine = currentEngine(); return { engine, voice: savedVoiceId(engine) }; };
const activeVoice = () => S.sessionVoice || savedVoice();
function voiceLabel(v = activeVoice()) {
  const hit = engineVoices(v.engine).find(x => x.id === v.voice);
  return hit ? hit.label : v.engine === "browser" ? "Device" : v.voice;
}
/* "A different voice each session" draws from the natural voices on this computer (desktop app).
   Groq's voices are left out: they share one daily limit. */
function voicePool() {
  const pool = [];
  for (const e of Object.values(ttsEngines)) if (e.local && e.available && e.downloaded) for (const v of e.voices) pool.push({ engine: e.id, voice: v.id });
  return pool;
}
const randomOn = () => S.randomVoice && voicePool().length > 0;
function beginSessionVoice() {
  S.sessionVoice = null;
  if (randomOn()) { const pool = voicePool(); S.sessionVoice = pool[Math.floor(Math.random() * pool.length)]; }
  buildVoicePick();
}
async function loadTtsEngines() {
  try {
    const data = await api("/api/tts/voices");
    for (const e of data.engines) if (e.installed) ttsEngines[e.id] = e;
  } catch (e) { /* natural voices are optional */ }
  if (!S.ttsEngine || !(S.ttsEngine === "browser" || (ttsEngines[S.ttsEngine] && ttsEngines[S.ttsEngine].available))) {
    // first start: a natural voice whose model is ready
    const ready = Object.values(ttsEngines).find(e => e.available && e.downloaded);
    S.ttsEngine = ready ? ready.id : "browser";
  }
  buildVoicePick();
  if ($("#settings").open) buildSettings();
}
/* the voice menu at the top: every ready voice, grouped by engine */
function buildVoicePick() {
  const pick = $("#voicePick");
  pick.innerHTML = "";
  for (const e of Object.values(ttsEngines)) {
    if (!e.available) continue;
    const g = document.createElement("optgroup");
    g.label = e.downloaded ? e.name : `${e.name} (downloads ${e.download_mb} MB first)`;
    for (const v of e.voices) g.append(new Option(v.label, `${e.id}|${v.id}`));
    pick.append(g);
  }
  const device = browserVoices();
  const { engine, voice } = activeVoice();
  if (device.length || engine === "browser") {
    const g = document.createElement("optgroup"); g.label = "This device";
    for (const v of device) g.append(new Option(v.name.replace(/^Microsoft /, ""), `browser|${v.name}`));
    // no English voice here: the picker still says so instead of showing another engine's voice
    if (!device.length) g.append(new Option("No English voice", `browser|${voice}`));
    pick.append(g);
  }
  $("#voicePickWrap").hidden = pick.options.length < 2;
  $("#randomWrap").hidden = !voicePool().length;
  pick.value = `${engine}|${voice}`;
  if (pick.selectedIndex < 0 && pick.options.length) pick.selectedIndex = 0;
  pick.title = pick.selectedOptions[0] ? pick.selectedOptions[0].text : "";
}
/* Changing the voice at the top: for this session only when voices are picked per session, otherwise it
   becomes the saved choice (the same as changing it in Settings). */
$("#voicePick").addEventListener("change", () => {
  const [engine, ...rest] = $("#voicePick").value.split("|");
  const choice = { engine, voice: rest.join("|") };
  stopVoice();
  if (randomOn()) S.sessionVoice = choice;
  else { S.sessionVoice = null; S.ttsEngine = engine; S.voices[engine] = choice.voice; saveSettings(); }
  buildVoicePick();
  const wrap = $("#voicePickWrap"); wrap.classList.add("is-playing"); gsap.delayedCall(1.4, () => wrap.classList.remove("is-playing"));
  if (!busy.mic && !busy.tts) sayPlain(`Hi, I'm ${partnerName()}.`, { force: true });
});
/* the picker lives in the app bar, and moves into the lesson bar during a session */
function placeVoicePick() {
  const wrap = $("#voicePickWrap"), inTalk = S.screen === "talk";
  const host = inTalk ? $("#lvoiceSlot") : $("#appbar .tools");
  if (wrap.parentElement !== host) { if (inTalk) host.appendChild(wrap); else host.insertBefore(wrap, $("#muteBtn")); }
}

/* sentence groups, so a local voice can start after the first sentence */
function splitForSpeech(text) {
  const sentences = text.split(/(?<=[.!?]["'”)\]]?)\s+/).map(t => t.trim()).filter(Boolean);
  const chunks = []; let current = "";
  for (const s of sentences) {
    const limit = chunks.length === 0 ? 120 : 280;
    if (current && (current + " " + s).length > limit) { chunks.push(current); current = s; }
    else current = current ? `${current} ${s}` : s;
  }
  if (current) chunks.push(current);
  return chunks.length ? chunks : [text];
}
async function fetchSpeech(engine, voice, text, speed) {
  const res = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ engine, voice, text, speed }) });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const err = new Error(typeof data.detail === "string" ? data.detail : `voice error ${res.status}`);
    err.status = res.status; throw err;
  }
  return res.blob();
}
/* One voice at a time. speakVoice() reads text aloud and resolves when it is done or cut off.
   hooks.onChunk(audio, text, offset) runs as each piece starts: audio is the <audio> element of a natural
   voice (the wave reads it), or null for the device voice; hooks.onBoundary(charIndex) follows the device
   voice word by word where the browser reports it. */
let voiceToken = 0, currentAudio = null, currentUtter = null;
function stopVoice() {
  voiceToken++;
  if (synth) synth.cancel();
  currentUtter = null;
  if (currentAudio) { currentAudio.pause(); currentAudio = null; }
}
function playBlob(blob, token, onStart) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    currentAudio = audio;
    const cleanup = () => { URL.revokeObjectURL(url); if (currentAudio === audio) currentAudio = null; };
    audio.onended = () => { cleanup(); resolve(); };
    audio.onpause = () => { if (token !== voiceToken) { cleanup(); resolve(); } };
    audio.onerror = () => { cleanup(); reject(new Error("audio playback failed")); };
    if (onStart) onStart(audio);
    audio.play().catch(err => { cleanup(); reject(err); });
  });
}
function speakBrowser(text, rate, token, hooks, offset = 0) {
  return new Promise(resolve => {
    if (!synth) return resolve(false);
    const a = activeVoice();
    const voice = englishVoice(a.engine === "browser" ? a.voice : S.voices.browser);
    if (!voice) {
      if (!noVoiceToldOnce) { snack(NO_EN_VOICE, { ms: 7000 }); live(NO_EN_VOICE); }
      noVoiceToldOnce = true;
      return resolve(false);
    }
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice; u.lang = voice.lang; u.rate = rate;
    u.onend = u.onerror = () => resolve(true);
    u.onboundary = e => { if (token === voiceToken && hooks.onBoundary && e.name !== "sentence") hooks.onBoundary(offset + e.charIndex); };
    u.onstart = () => { if (token === voiceToken && hooks.onChunk) hooks.onChunk(null, text, offset); };
    currentUtter = u;
    synth.speak(u);
  });
}
async function speakVoice(text, { rate = S.rate, force = false, ...hooks } = {}) {
  stopVoice();
  if ((!S.autoSpeak && !force) || !text) return { spoken: false };
  const token = voiceToken;
  const { engine, voice } = activeVoice();
  if (engine === "browser" || exhausted.has(engine)) {
    const ok = await speakBrowser(text, rate, token, hooks);
    return { spoken: ok && token === voiceToken };
  }
  // local engines start sooner sentence by sentence; Groq counts each request against a daily limit,
  // so it gets the whole reply at once
  const chunks = ttsEngines[engine] && ttsEngines[engine].local === false ? [text] : splitForSpeech(text);
  const request = t => { const p = fetchSpeech(engine, voice, t, rate); p.catch(() => {}); return p; };
  let pending = request(chunks[0]), index = 0, offset = 0;
  try {
    for (; index < chunks.length; index++) {
      const blob = await pending;
      if (token !== voiceToken) return { spoken: false };
      if (index + 1 < chunks.length) pending = request(chunks[index + 1]);
      const at = text.indexOf(chunks[index], offset); offset = at >= 0 ? at : offset;
      await playBlob(blob, token, audio => hooks.onChunk && hooks.onChunk(audio, chunks[index], offset));
      offset += chunks[index].length;
      if (token !== voiceToken) return { spoken: false };
    }
    return { spoken: true };
  } catch (err) {
    if (token !== voiceToken) return { spoken: false };
    console.warn("Natural voice failed:", err);
    if (err.status === 429) { exhausted.add(engine); snack(`${err.message} The device voice reads for the rest of today.`, { ms: 6000 }); }
    else snack(`${ttsEngines[engine] ? ttsEngines[engine].name : engine} failed, so the device voice is reading instead.`, { ms: 4000 });
    const rest = chunks.slice(index).join(" ");
    const ok = await speakBrowser(rest, rate, token, hooks, text.indexOf(rest) >= 0 ? text.indexOf(rest) : 0);
    return { spoken: ok && token === voiceToken };
  }
}
/* a sample or a short line, with no karaoke */
function sayPlain(text, opts = {}) { return run(speakVoice(text, opts)); }
const partnerName = () => PERSONAS[ROLE_KEY[S.partner] || "emma"].name;

/* ============================================================
   SETTINGS
   ============================================================ */
function radioRow(id, items, current, onPick) {
  $(id).innerHTML = items.map(([k, t, s]) => `<button class="b3" type="button" role="radio" aria-checked="${current === k}" data-k="${k}"><span class="b3-edge"></span><span class="b3-front">${esc(t)}${s ? `<small>${esc(s)}</small>` : ""}</span></button>`).join("");
  $$(id + " .b3").forEach(b => b.onclick = () => { $$(id + " .b3").forEach(x => x.setAttribute("aria-checked", String(x === b))); onPick(b.dataset.k); });
}
const VOICE_COLS = ["#FFB627", "#3AA8F5", "#F0628A", "#2EC4A0", "#FF8A4C", "#7FD1FF", "#FFD166", "#6EE7B7"];
const voiceCol = id => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return VOICE_COLS[h % VOICE_COLS.length]; };
function engineNote(engine) {
  if (engine === "browser") {
    if (!synth) return "This browser can't read aloud.";
    if (!browserVoices().length) return "No English voice on this device, so replies are only written. Add one in Windows Settings > Time & language > Speech > Add voices.";
    return Object.keys(ttsEngines).length ? "Uses the voices built into this device." : "Uses the voices built into this device. In Microsoft Edge, the voices marked “Natural” sound best.";
  }
  const e = ttsEngines[engine];
  return e.local === false ? "A natural voice made by Groq online. The free plan covers about 100 replies a day; after that the device voice reads."
    : "A natural voice made on this computer. The first sentence takes a few seconds while it loads.";
}
function buildSettings() {
  radioRow("#levelSeg", LEVELS, S.level, k => { S.level = k; applyTr(); saveSettings(); });
  const engines = [["browser", "This device's voices", "Built into your browser"]].concat(Object.values(ttsEngines).map(e => [e.id, e.name,
    !e.available ? `Not ready: ${e.reason || "unavailable"}` : e.local === false ? "Natural voices from Groq" : e.downloaded ? "Natural voice, on this computer" : `Natural voice, downloads ${e.download_mb} MB first`, !e.available]));
  const cur = currentEngine();
  $("#engines").hidden = engines.length < 2;
  $("#engines").innerHTML = engines.map(([k, t, s, off]) => `<button class="eng" type="button" role="radio" aria-checked="${cur === k}" data-k="${k}" ${off ? "disabled" : ""}><span class="eng-dot"></span><span><b>${esc(t)}</b><span>${esc(s)}</span></span></button>`).join("");
  $$("#engines .eng").forEach(b => b.onclick = () => { stopVoice(); S.ttsEngine = b.dataset.k; S.sessionVoice = null; saveSettings(); buildSettings(); buildVoicePick(); });
  $("#engineNote").textContent = engineNote(cur);
  const vid = savedVoiceId(cur);
  const list = engineVoices(cur);
  $("#voiceGrid").innerHTML = list.length ? list.map(v => `<button class="vrow" type="button" role="radio" aria-checked="${vid === v.id}" data-v="${esc(v.id)}"><span class="vface" style="--vc:${voiceCol(v.id)}"><span class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i></span></span><span><b>${esc(v.label)}</b><span>${esc(v.kind)}</span></span><span class="play" aria-hidden="true"><svg class="ico"><use href="#i-play"/></svg></span></button>`).join("")
    : (cur === "browser" ? "" : `<p class="note">No voices.</p>`);
  $$("#voiceGrid .vrow").forEach(b => b.onclick = () => {
    S.voices[cur] = b.dataset.v; S.sessionVoice = null; saveSettings(); buildVoicePick();
    $$("#voiceGrid .vrow").forEach(x => x.setAttribute("aria-checked", String(x === b)));
    b.classList.add("is-playing"); gsap.delayedCall(1.4, () => b.classList.remove("is-playing"));
    sayPlain(`Hi, I'm ${partnerName()}. Shall we start today's lesson?`, { force: true });
  });
  const steps = [0.8, 1, 1.2], near = steps.reduce((a, b) => Math.abs(b - S.rate) < Math.abs(a - S.rate) ? b : a);
  $$("#rateSeg input").forEach(r => r.checked = +r.value === near);
  $("#autoSpeak").checked = S.autoSpeak; $("#randomVoice").checked = S.randomVoice;
  $("#randomWrap").hidden = !voicePool().length;
  $("#sfxOn").checked = S.sfx; $("#animOn").checked = S.anim; $("#vibeOn").checked = S.vibe; $("#trHelpSet").checked = S.trHelp;
  radioRow("#themeSeg", [["system", "Follow device"], ["day", "Day"], ["night", "Night"]], themePref(), k => applyTheme(k, true));
}
function openSheet(d) {
  closePops();
  d.showModal();
  if (!calm()) {
    if (innerWidth < 600) gsap.fromTo(d, { yPercent: 100 }, { yPercent: 0, duration: 0.3, ease: "power3.out" });
    else gsap.fromTo(d, { xPercent: 100 }, { xPercent: 0, duration: 0.32, ease: "power3.out" });
    gsap.from($$("fieldset:not([hidden])", d), { x: 30, opacity: 0, duration: 0.3, stagger: 0.04, delay: 0.1, clearProps: "transform,opacity" });
  }
}
function closeSheet(d) {
  if (!d.open) return;
  if (calm()) return d.close();
  const v = innerWidth < 600 ? { yPercent: 100 } : { xPercent: 100 };
  gsap.to(d, { ...v, duration: 0.22, ease: "power2.in", onComplete: () => { d.close(); gsap.set(d, { clearProps: "transform" }); } });
}
function openSettings() { buildSettings(); openSheet($("#settings")); }
(() => {
  const d = $("#settings");
  d.addEventListener("cancel", e => { e.preventDefault(); closeSheet(d); });
  d.querySelector('button[value="close"]').addEventListener("click", e => { e.preventDefault(); closeSheet(d); });
  d.addEventListener("click", e => { if (e.target === d) closeSheet(d); });
})();
$("#settingsBtn").onclick = openSettings;
$$("#rateSeg input").forEach(r => r.onchange = () => { S.rate = +r.value; saveSettings(); SFX.tap(); });
$("#autoSpeak").onchange = e => { S.autoSpeak = e.target.checked; if (!S.autoSpeak) stopVoice(); saveSettings(); };
$("#randomVoice").onchange = e => { S.randomVoice = e.target.checked; saveSettings(); if (!S.randomVoice) { S.sessionVoice = null; buildVoicePick(); } };
$("#sfxOn").onchange = e => { S.sfx = SFX.on = e.target.checked; syncMute(); saveSettings(); };
$("#animOn").onchange = e => { S.anim = e.target.checked; applyMotion(); saveSettings(); };
$("#vibeOn").onchange = e => { S.vibe = SFX.vibe = e.target.checked; saveSettings(); if (S.vibe) SFX.vibrate(15); };
$("#trHelpSet").onchange = e => { S.trHelp = e.target.checked; applyTr(); saveSettings(); };
$("#resetProgress").onclick = () => {
  if (!confirm("Clear all finished lessons? The path will start again from lesson 1.")) return;
  try { localStorage.removeItem(PROGRESS_KEY); } catch (e) {}
  syncHud();
  if (S.screen === "home") go("home", { force: true, instant: true });
  snack("Finished lessons cleared.", { ms: 3000 });
};
$("#logoutBtn").onclick = async () => { try { await fetch("/api/logout", { method: "POST" }); } finally { location.href = "/login"; } };
function syncMute() {
  const b = $("#muteBtn");
  b.querySelector("use").setAttribute("href", S.sfx ? "#i-sound" : "#i-mute");
  b.setAttribute("aria-label", S.sfx ? "Sound effects on" : "Sound effects off");
  b.setAttribute("aria-pressed", String(!S.sfx));
}
$("#muteBtn").onclick = () => { S.sfx = SFX.on = !S.sfx; syncMute(); saveSettings(); SFX.unlock(); SFX.tap(); if (!calm()) gsap.fromTo("#muteBtn .ico", { scale: 0.6, rotation: -20 }, { scale: 1, rotation: 0, duration: 0.35, ease: "back.out(3)" }); };
$("#themeBtn").onclick = () => { applyTheme(effectiveTheme() === "day" ? "night" : "day", true); if (!calm()) gsap.fromTo("#themeBtn .ico", { rotation: -90, scale: 0.5 }, { rotation: 0, scale: 1, duration: 0.45, ease: "back.out(2.5)" }); };

/* ---------------- desktop app: the Groq key ---------------- */
$("#saveKey").addEventListener("click", async () => {
  const inp = $("#groqKey"), note = $("#keyNote"), btn = $("#saveKey");
  const key = inp.value.trim();
  if (!key) { note.textContent = "Paste your key first."; wobble(inp); inp.focus(); return; }
  btn.disabled = true; note.textContent = "Checking the key with Groq…";
  try {
    await api("/api/key", { key });
    inp.value = ""; note.textContent = "Saved. You can talk now.";
    SFX.unlock(); SFX.clean(1);
    applyOptions(await api("/api/options"));
  } catch (err) { note.textContent = err.message; }
  finally { btn.disabled = false; }
});
$("#groqKey").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("#saveKey").click(); } });
function applyOptions(o) {
  S.options = o;
  S.sttOk = !!o.stt;
  $("#accountSet").hidden = !o.gate;
  $("#keySet").hidden = !o.desktop;
  $("#downloadLink").hidden = !!o.desktop; // already the Windows app
  if (window.onOptions) window.onOptions();
}

/* ---------------- desktop app: updates ---------------- */
// The desktop app asks GitHub for a newer version a few seconds after it starts and offers it in one
// line under the app bar. The backend downloads the installer, starts it and closes the app.
const upd = { offered: null, installing: false };
function showUpdate(info) {
  upd.offered = info;
  if (upd.installing) return;
  $("#updateNow").disabled = $("#updateLater").disabled = false;
  const text = `Version ${info.latest} is ready.`, bar = $("#updateBar"), el = $("#updateText");
  if (!bar.hidden && el.textContent === text) return;
  bar.hidden = false;
  el.textContent = "";
  requestAnimationFrame(() => { el.textContent = text; }); // after the bar shows, so screen readers announce it
  if (!calm()) gsap.from(bar, { y: -20, opacity: 0, duration: 0.3, ease: "power2.out", clearProps: "transform,opacity" });
}
async function checkForUpdate(force) {
  const info = await api(`/api/update${force ? "?force=true" : ""}`);
  if (info.available) showUpdate(info);
  return info;
}
$("#updateLater").addEventListener("click", () => { $("#updateBar").hidden = true; $("#settingsBtn").focus(); });
$("#updateNow").addEventListener("click", async () => {
  if (!upd.offered || upd.installing) return;
  upd.installing = true;
  $("#updateNow").disabled = $("#updateLater").disabled = true;
  $("#updateText").textContent = "Downloading the update…";
  try {
    await api("/api/update/install", { version: upd.offered.latest });
    $("#updateText").textContent = "The installer is starting. SpeakUp will close now.";
  } catch (err) {
    upd.installing = false;
    $("#updateText").textContent = err.message;
    $("#updateNow").disabled = $("#updateLater").disabled = false;
  }
});
$("#checkUpdate").addEventListener("click", async () => {
  const b = $("#checkUpdate"), note = $("#updateNote");
  b.disabled = true; note.textContent = "Checking…";
  try {
    const info = await checkForUpdate(true);
    if (info.available) note.textContent = `Version ${info.latest} is ready. Close Settings to update.`;
    else if (info.error) note.textContent = "Couldn't check for updates. Check the internet connection and try again.";
    else note.textContent = "You have the latest version.";
  } catch (err) { note.textContent = err.message; }
  finally { b.disabled = false; }
});
function startUpdates(version) {
  $("#updateSet").hidden = false;
  $("#versionLine").textContent = `Version ${version}`;
  setTimeout(() => { checkForUpdate(false).catch(() => {}); }, 3000);
}
