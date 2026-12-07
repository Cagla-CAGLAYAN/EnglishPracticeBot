/*
 * English Practice Bot – frontend
 *
 * Voice loop:  microphone --(MediaRecorder)--> audio --(POST /api/stt, Groq Whisper)--> text
 *              text --(POST /api/lesson/chat or /api/chat)--> reply + correction
 *              reply --> written into the script + read aloud (device voice or a neural voice)
 *
 * Two ways to practise:
 *   Lessons   – the curriculum: topic intro, then the lesson's questions in order, then a report
 *   Free talk – open conversation with Emma, Jake or Sarah
 */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const els = {
    top: document.querySelector(".top"),
    navLessons: $("navLessons"), navFree: $("navFree"),
    themeBtn: $("themeBtn"), settingsBtn: $("settingsBtn"), logoutBtn: $("logoutBtn"),
    programView: $("programView"), talkView: $("talkView"),
    nextWord: $("nextWord"), nextKicker: $("nextKicker"), nextTitle: $("nextTitle"), nextDesc: $("nextDesc"),
    startNext: $("startNext"), retryLoad: $("retryLoad"), ruler: $("ruler"), rulerText: $("rulerText"), board: $("board"),
    backBtn: $("backBtn"), talkKicker: $("talkKicker"), talkTitle: $("talkTitle"), qticks: $("qticks"),
    freeControls: $("freeControls"), topic: $("topic"), notesBtn: $("notesBtn"),
    script: $("script"), notes: $("notes"), notesClose: $("notesClose"),
    words: $("words"), wordCount: $("wordCount"), goals: $("goals"), background: $("background"),
    strip: $("strip"), trace: $("trace"), stripLabel: $("stripLabel"), stripMeta: $("stripMeta"),
    handsFree: $("handsFree"), typeBtn: $("typeBtn"), typeForm: $("typeForm"), typeInput: $("typeInput"), status: $("status"),
    settings: $("settings"), ttsEngine: $("ttsEngine"), engineLabel: $("engineLabel"), engineNote: $("engineNote"),
    voice: $("voice"), previewVoice: $("previewVoice"), rate: $("rate"), rateValue: $("rateValue"),
    autoSpeak: $("autoSpeak"), resetProgress: $("resetProgress"), accountSet: $("accountSet"),
    keySet: $("keySet"), groqKey: $("groqKey"), saveKey: $("saveKey"), keyNote: $("keyNote"),
    voicePick: $("voicePick"), voicePickWrap: $("voicePickWrap"), randomVoice: $("randomVoice"), randomWrap: $("randomWrap"), downloadLink: $("downloadLink"),
  };

  const SETTINGS_KEY = "epb-settings";
  const PROGRESS_KEY = "epb-progress";
  const THEME_KEY = "epb-theme";
  const PARTNERS = { teacher: "Emma", friend: "Jake", interviewer: "Sarah" };
  const synth = window.speechSynthesis;

  const state = {
    view: "program",       // "program" | "lesson" | "free"
    curriculum: null,      // {stages, levels, lessons}
    history: [],           // [{role, content}] of the current conversation
    lesson: null,          // {data, step, total, corrections, used:Set, finished}
    busy: null,            // null | "writing" | "thinking"
    listening: false,
    speaking: false,
    sttOk: true,           // false when the server has no Groq key
    lastFailed: null,      // text whose reply failed, for "Send again"
    sessionVoice: null,    // {engine, voice} picked for this lesson / free talk; null = the saved choice
  };

  /* ================= Storage ================= */

  function loadJson(key) {
    try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch { return {}; }
  }
  const saved = loadJson(SETTINGS_KEY);

  const radioValue = (name) => document.querySelector(`input[name="${name}"]:checked`)?.value;
  const setRadio = (name, value) => {
    const input = document.querySelector(`input[name="${name}"][value="${value}"]`);
    if (input) input.checked = true;
  };

  function applySaved() {
    if (saved.level) setRadio("level", saved.level);
    if (saved.partner) setRadio("partner", saved.partner);
    if (saved.topic) els.topic.value = saved.topic;
    if (saved.rate) els.rate.value = saved.rate;
    if (saved.autoSpeak != null) els.autoSpeak.checked = saved.autoSpeak;
    if (saved.handsFree != null) els.handsFree.checked = saved.handsFree;
    if (saved.randomVoice != null) els.randomVoice.checked = saved.randomVoice;
  }

  function saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      level: radioValue("level"), partner: radioValue("partner"), topic: els.topic.value,
      rate: els.rate.value, ttsEngine: els.ttsEngine.value, voices: voiceChoice,
      autoSpeak: els.autoSpeak.checked, handsFree: els.handsFree.checked, randomVoice: els.randomVoice.checked,
    }));
  }

  const progress = () => loadJson(PROGRESS_KEY);
  function saveLessonResult(id, result) {
    const p = progress();
    p[id] = result;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
  }

  applySaved();

  /* ================= Theme ================= */

  const systemNight = window.matchMedia("(prefers-color-scheme: dark)");

  function effectiveTheme() {
    const t = document.documentElement.dataset.theme;
    return t === "day" || t === "night" ? t : (systemNight.matches ? "night" : "day");
  }

  function setTheme(choice) {
    if (choice === "day" || choice === "night") {
      document.documentElement.dataset.theme = choice;
      localStorage.setItem(THEME_KEY, choice);
    } else {
      delete document.documentElement.dataset.theme;
      localStorage.removeItem(THEME_KEY);
    }
    syncThemeUi();
  }

  function syncThemeUi() {
    const stored = localStorage.getItem(THEME_KEY);
    setRadio("theme", stored === "day" || stored === "night" ? stored : "system");
    els.themeBtn.textContent = effectiveTheme() === "night" ? "Day colours" : "Night colours";
    traceColors = null;
  }

  els.themeBtn.addEventListener("click", () => setTheme(effectiveTheme() === "night" ? "day" : "night"));
  document.querySelectorAll('input[name="theme"]').forEach((r) => r.addEventListener("change", () => setTheme(r.value)));
  systemNight.addEventListener("change", syncThemeUi);

  /* ================= API ================= */

  async function api(path, body) {
    const res = await fetch(path, body === undefined ? {} : {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.status === 401) {
      location.href = "/login";
      throw new Error("Please log in again.");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : `Server error (${res.status})`);
    return data;
  }

  /* ================= Text-to-Speech ================= */
  /*
   * "browser" uses speechSynthesis. "kokoro" (Kokoro 1.0) and "supertonic" (Supertonic 3)
   * run on the backend via POST /api/tts; they are only installed in the desktop app.
   */

  const ttsEngines = {};
  const voiceChoice = { ...(saved.voices || {}) };
  let speechToken = 0;
  let currentAudio = null;

  const currentEngine = () => els.ttsEngine.value || "browser";

  async function loadTtsEngines() {
    let installed = 0;
    try {
      const data = await api("/api/tts/voices");
      for (const e of data.engines) {
        if (!e.installed) continue;
        installed += 1;
        ttsEngines[e.id] = e;
        const label = !e.available ? `${e.name} (not ready)`
          : e.downloaded ? `${e.name} (natural voice)` : `${e.name} (natural voice, downloads ${e.download_mb} MB first)`;
        const opt = new Option(label, e.id);
        opt.disabled = !e.available;
        if (!e.available) opt.title = e.reason;
        els.ttsEngine.add(opt);
      }
    } catch { /* natural voices are optional */ }
    const showEngines = installed > 0;
    els.ttsEngine.hidden = !showEngines;
    els.engineLabel.hidden = !showEngines;
    if (saved.ttsEngine && (saved.ttsEngine === "browser" || ttsEngines[saved.ttsEngine]?.available)) {
      els.ttsEngine.value = saved.ttsEngine;
    } else {
      // first start: use a natural voice whose model was downloaded during setup
      const ready = Object.values(ttsEngines).find((e) => e.available && e.downloaded);
      if (ready) els.ttsEngine.value = ready.id;
    }
    populateVoices();
    buildVoicePick();
  }

  function populateVoices() {
    const engine = currentEngine();
    els.voice.innerHTML = "";
    if (engine !== "browser") {
      const e = ttsEngines[engine];
      els.engineNote.textContent = e.local === false
        ? "A natural voice made by Groq online. The free plan covers about 100 replies a day; after that the device voice reads."
        : "A natural voice made on this computer. The first sentence takes a few seconds while it loads.";
      for (const v of e.voices) els.voice.add(new Option(v.label, v.id));
      els.voice.value = e.voices.some((v) => v.id === voiceChoice[engine]) ? voiceChoice[engine] : e.default_voice;
      return;
    }
    els.engineNote.textContent = els.ttsEngine.hidden
      ? "Uses the voices built into this device. In Microsoft Edge, the voices marked “Natural” sound best."
      : "Uses the voices built into this device.";
    if (!synth) {
      els.voice.add(new Option("This browser can't read aloud", ""));
      return;
    }
    const voices = browserVoices();
    if (!voices.length) {
      els.voice.add(new Option("No English voice", ""));
      els.engineNote.textContent = "No English voice on this device, so replies are only written. Add one in Windows Settings > Time & language > Speech > Add voices.";
      return;
    }
    for (const v of voices) els.voice.add(new Option(`${v.name} (${v.lang})`, v.name));
    els.voice.value = englishVoice(voiceChoice.browser).name;
  }

  /* ---- the voice in use: the saved choice, or the one picked for this session ---- */

  const savedVoice = () => ({ engine: currentEngine(), voice: els.voice.value });
  const activeVoice = () => state.sessionVoice || savedVoice();
  const browserVoices = () => (synth ? synth.getVoices().filter((v) => /^en[-_]/i.test(v.lang)) : []);

  // The device voice must be English. On a Turkish Windows the default voice is Turkish and
  // reads English with a Turkish accent, so with no English voice nothing is read aloud.
  function englishVoice(name) {
    const voices = browserVoices();
    return (
      voices.find((v) => v.name === name) ||
      voices.find((v) => /natural|neural|google us english|aria|jenny/i.test(v.name)) ||
      voices.find((v) => /^en[-_]US/i.test(v.lang)) ||
      voices[0] ||
      null
    );
  }
  let noVoiceToldOnce = false;

  // Voices "a different voice each session" draws from: the natural voices on this computer
  // (desktop app). Groq's voices are left out: they share one daily limit.
  function voicePool() {
    const pool = [];
    for (const e of Object.values(ttsEngines)) {
      if (e.local && e.available && e.downloaded) for (const v of e.voices) pool.push({ engine: e.id, voice: v.id });
    }
    return pool;
  }

  function beginSessionVoice() {
    state.sessionVoice = null;
    if (els.randomVoice.checked && !els.randomWrap.hidden) {
      const pool = voicePool();
      if (pool.length) state.sessionVoice = pool[Math.floor(Math.random() * pool.length)];
    }
    buildVoicePick();
  }

  function buildVoicePick() {
    const pick = els.voicePick;
    pick.innerHTML = "";
    for (const e of Object.values(ttsEngines)) {
      if (!e.available) continue;
      const group = document.createElement("optgroup");
      group.label = e.downloaded ? e.name : `${e.name} (downloads ${e.download_mb} MB first)`;
      for (const v of e.voices) group.append(new Option(v.label, `${e.id}|${v.id}`));
      pick.append(group);
    }
    const device = browserVoices();
    if (device.length) {
      const group = document.createElement("optgroup");
      group.label = "This device";
      for (const v of device) group.append(new Option(v.name.replace(/^Microsoft /, ""), `browser|${v.name}`));
      pick.append(group);
    }
    els.voicePickWrap.hidden = pick.options.length < 2;
    els.randomWrap.hidden = !voicePool().length;
    const { engine, voice } = activeVoice();
    pick.value = `${engine}|${voice}`;
    if (pick.selectedIndex < 0 && pick.options.length) pick.selectedIndex = 0;
  }

  // Changing the voice at the top: for this session only when voices are picked per session,
  // otherwise it becomes the saved choice (the same as changing it in Settings).
  els.voicePick.addEventListener("change", () => {
    const [engine, ...rest] = els.voicePick.value.split("|");
    const choice = { engine, voice: rest.join("|") };
    stopSpeaking();
    if (els.randomVoice.checked && !els.randomWrap.hidden) {
      state.sessionVoice = choice;
    } else {
      state.sessionVoice = null;
      els.ttsEngine.value = engine;
      populateVoices();
      els.voice.value = choice.voice;
      voiceChoice[engine] = choice.voice;
      saveSettings();
    }
    if (!state.listening && !state.busy) speak(`Hi, I'm ${partnerName()}.`, null, { force: true });
  });
  els.randomVoice.addEventListener("change", () => {
    saveSettings();
    if (!els.randomVoice.checked) { state.sessionVoice = null; buildVoicePick(); }
  });

  // Split text into sentence groups so neural audio can start after the first sentence.
  function splitForSpeech(text) {
    const sentences = text.split(/(?<=[.!?]["'”)\]]?)\s+/).map((t) => t.trim()).filter(Boolean);
    const chunks = [];
    let current = "";
    for (const sentence of sentences) {
      const limit = chunks.length === 0 ? 120 : 280;
      if (current && (current + " " + sentence).length > limit) {
        chunks.push(current);
        current = sentence;
      } else {
        current = current ? `${current} ${sentence}` : sentence;
      }
    }
    if (current) chunks.push(current);
    return chunks.length ? chunks : [text];
  }

  // engines that failed with "limit reached": not tried again until the page reloads
  const exhausted = new Set();

  async function fetchSpeech(engine, voice, text, speed) {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ engine, voice, text, speed }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const err = new Error(typeof data.detail === "string" ? data.detail : `voice error ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return res.blob();
  }

  function playBlob(blob, token) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      currentAudio = audio;
      const cleanup = () => {
        URL.revokeObjectURL(url);
        if (currentAudio === audio) currentAudio = null;
      };
      audio.onended = () => { cleanup(); resolve(); };
      audio.onpause = () => { if (token !== speechToken) { cleanup(); resolve(); } };
      audio.onerror = () => { cleanup(); reject(new Error("audio playback failed")); };
      audio.play().catch((err) => { cleanup(); reject(err); });
    });
  }

  function speakBrowser(text, rate, finish) {
    if (!synth) return finish();
    const active = activeVoice();
    const voice = englishVoice(active.engine === "browser" ? active.voice : voiceChoice.browser);
    if (!voice) {
      if (!noVoiceToldOnce) announce("No English voice on this device, so replies are only written. Add one in Windows Settings > Time & language > Speech > Add voices.");
      noVoiceToldOnce = true;
      return finish();
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.voice = voice;
    utter.lang = voice.lang;
    utter.rate = rate;
    utter.onend = finish;
    utter.onerror = finish;
    synth.speak(utter);
  }

  async function speakNeural(text, rate, token, finish) {
    const { engine, voice } = activeVoice();
    // local engines start sooner sentence by sentence; Groq counts each request against a
    // daily limit, so it gets the whole reply at once
    const chunks = ttsEngines[engine]?.local === false ? [text] : splitForSpeech(text);
    const request = (t) => {
      const p = fetchSpeech(engine, voice, t, rate);
      p.catch(() => {});
      return p;
    };
    let pending = request(chunks[0]);
    let index = 0;
    try {
      for (; index < chunks.length; index++) {
        const blob = await pending;
        if (token !== speechToken) return;
        if (index + 1 < chunks.length) pending = request(chunks[index + 1]);
        await playBlob(blob, token);
        if (token !== speechToken) return;
      }
      finish();
    } catch (err) {
      if (token !== speechToken) return;
      console.warn("Neural voice failed:", err);
      // say why the voice changed, and in the same message if this device has no English voice to take over
      const fallback = englishVoice(voiceChoice.browser)
        ? "the device voice is reading instead."
        : "replies are only written: this device has no English voice (add one in Windows Settings > Time & language > Speech > Add voices).";
      noVoiceToldOnce = true;
      if (err.status === 429) {
        exhausted.add(engine);
        announce(`${err.message} For the rest of today ${fallback}`);
      } else {
        announce(`${ttsEngines[engine]?.name || engine} failed, so ${fallback}`);
      }
      speakBrowser(chunks.slice(index).join(" "), rate, finish);
    }
  }

  function speak(text, onDone, { force = false, rate = Number(els.rate.value) } = {}) {
    stopSpeaking();
    if ((!els.autoSpeak.checked && !force) || !text) {
      onDone && onDone();
      return;
    }
    const token = ++speechToken;
    const finish = () => {
      if (token !== speechToken) return;
      state.speaking = false;
      renderStrip();
      onDone && onDone();
    };
    state.speaking = true;
    renderStrip();
    const engine = activeVoice().engine;
    if (engine === "browser" || exhausted.has(engine)) speakBrowser(text, rate, finish);
    else speakNeural(text, rate, token, finish);
  }

  function stopSpeaking() {
    speechToken++;
    if (synth) synth.cancel();
    if (currentAudio) currentAudio.pause();
    currentAudio = null;
    if (state.speaking) {
      state.speaking = false;
      renderStrip();
    }
  }

  els.ttsEngine.addEventListener("change", () => {
    stopSpeaking(); populateVoices(); saveSettings(); state.sessionVoice = null; buildVoicePick();
  });
  els.voice.addEventListener("change", () => {
    voiceChoice[currentEngine()] = els.voice.value; saveSettings(); state.sessionVoice = null; buildVoicePick();
  });
  els.previewVoice.addEventListener("click", () => {
    speak(`Hi, I'm ${partnerName()}. Shall we start today's lesson?`, null, { force: true });
  });

  // After the partner speaks, hands-free mode opens the microphone again
  const afterPartnerSpeaks = () => {
    if (els.handsFree.checked && canTalk()) startListening();
  };

  /* ================= Recording (Speech-to-Text) ================= */

  const SILENCE_STOP_MS = 1400;   // stop this long after the learner goes quiet
  const NO_SPEECH_STOP_MS = 8000; // give up if nothing is said
  const MAX_ANSWER_MS = 60000;

  const rec = {
    stream: null, recorder: null, ctx: null, source: null, analyser: null, buffer: null,
    chunks: [], raf: 0, startedAt: 0, lastVoiceAt: 0, heard: false, cancelled: false,
    floor: 0, floorSamples: 0, levels: [], lastPush: 0, shownSecond: -1,
  };

  function pickMime() {
    if (!window.MediaRecorder) return null;
    for (const type of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) {
      if (MediaRecorder.isTypeSupported(type)) return type;
    }
    return "";
  }

  async function startListening() {
    if (state.listening || !canTalk() || !state.sttOk) return;
    if (!navigator.mediaDevices?.getUserMedia || pickMime() === null) {
      showStripMessage("This browser can't record audio.", "Type your answer instead.");
      openTyping();
      return;
    }
    stopSpeaking();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (err) {
      const blocked = err && (err.name === "NotAllowedError" || err.name === "SecurityError");
      showStripMessage(
        blocked ? "The microphone is blocked." : "No microphone was found.",
        blocked ? "Allow it from the lock icon in the address bar, then tap again." : "Plug one in, or type your answer instead.",
      );
      return;
    }
    if (!canTalk()) { stream.getTracks().forEach((t) => t.stop()); return; }

    const mime = pickMime();
    rec.stream = stream;
    rec.recorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 48000 } : undefined);
    rec.chunks = [];
    rec.cancelled = false;
    rec.recorder.ondataavailable = (e) => { if (e.data && e.data.size) rec.chunks.push(e.data); };
    rec.recorder.onstop = onRecordingStopped;

    try {
      rec.ctx = rec.ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (rec.ctx.state === "suspended") await rec.ctx.resume();
      rec.source = rec.ctx.createMediaStreamSource(stream);
      rec.analyser = rec.ctx.createAnalyser();
      rec.analyser.fftSize = 1024;
      rec.buffer = new Float32Array(rec.analyser.fftSize);
      rec.source.connect(rec.analyser);
    } catch {
      rec.analyser = null; // recording still works, only the trace and auto-stop are missing
    }

    rec.startedAt = performance.now();
    rec.lastVoiceAt = rec.startedAt;
    rec.heard = !rec.analyser; // without levels we can't tell, so trust the learner
    rec.floor = 0;
    rec.floorSamples = 0;
    rec.levels = [];
    rec.lastPush = 0;
    rec.shownSecond = -1;
    rec.recorder.start(250);

    state.listening = true;
    renderStrip();
    announce("Listening.");
    sizeTrace();
    rec.raf = requestAnimationFrame(listenLoop);
  }

  function listenLoop(now) {
    if (!state.listening) return;
    const elapsed = now - rec.startedAt;
    if (rec.analyser) {
      rec.analyser.getFloatTimeDomainData(rec.buffer);
      let sum = 0;
      for (let i = 0; i < rec.buffer.length; i++) sum += rec.buffer[i] * rec.buffer[i];
      const rms = Math.sqrt(sum / rec.buffer.length);

      if (elapsed < 350) { // learn the room's background level first
        rec.floor = (rec.floor * rec.floorSamples + rms) / (rec.floorSamples + 1);
        rec.floorSamples++;
      }
      const threshold = Math.max(0.012, rec.floor * 2.6);
      if (elapsed >= 350 && rms > threshold) {
        rec.heard = true;
        rec.lastVoiceAt = now;
      }
      if (now - rec.lastPush > 45) {
        rec.levels.push({ v: rms, t: elapsed });
        rec.lastPush = now;
        if (rec.levels.length > 600) rec.levels.shift();
      }
      drawTrace(elapsed);

      if (rec.heard && now - rec.lastVoiceAt > SILENCE_STOP_MS) return finishListening();
      if (!rec.heard && elapsed > NO_SPEECH_STOP_MS) return finishListening();
    }
    if (elapsed > MAX_ANSWER_MS) return finishListening();

    const second = Math.floor(elapsed / 1000);
    if (second !== rec.shownSecond) {
      rec.shownSecond = second;
      els.stripLabel.textContent = `Listening · ${formatTime(second)}`;
    }
    rec.raf = requestAnimationFrame(listenLoop);
  }

  function formatTime(seconds) {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function releaseMic() {
    cancelAnimationFrame(rec.raf);
    try { rec.source && rec.source.disconnect(); } catch { /* already gone */ }
    rec.source = null;
    if (rec.stream) rec.stream.getTracks().forEach((t) => t.stop());
    rec.stream = null;
  }

  function finishListening() {
    if (!state.listening) return;
    state.listening = false;
    releaseMic();
    if (rec.recorder && rec.recorder.state !== "inactive") rec.recorder.stop();
    renderStrip();
  }

  function cancelListening() {
    if (!state.listening) return;
    rec.cancelled = true;
    finishListening();
    announce("Stopped listening.");
  }

  async function onRecordingStopped() {
    const recorder = rec.recorder;
    rec.recorder = null;
    if (rec.cancelled) return;
    if (!rec.heard) {
      showStripMessage("I didn't hear anything.", "Tap and try again, a little closer to the microphone.");
      return;
    }
    const blob = new Blob(rec.chunks, { type: (recorder && recorder.mimeType) || "audio/webm" });
    rec.chunks = [];
    if (blob.size < 1200) {
      showStripMessage("That was too short to hear.", "Tap and say your whole answer.");
      return;
    }
    await transcribeAndSend(blob);
  }

  async function transcribeAndSend(blob) {
    setBusy("writing");
    let text = "";
    try {
      const res = await fetch("/api/stt", { method: "POST", headers: { "Content-Type": blob.type }, body: blob });
      if (res.status === 401) { location.href = "/login"; return; }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : `error ${res.status}`);
      text = (data.text || "").trim();
    } catch (err) {
      setBusy(null);
      showStripMessage("I couldn't write that down.", `${err.message} Tap to try again.`);
      return;
    }
    setBusy(null);
    if (!text) {
      showStripMessage("I couldn't make out any words.", "Tap and try again.");
      return;
    }
    sendMessage(text);
  }

  /* ---------- the voice trace on the strip ---------- */

  let traceColors = null;

  function sizeTrace() {
    const rect = els.strip.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    els.trace.width = Math.round(rect.width * dpr);
    els.trace.height = Math.round(rect.height * dpr);
  }

  function drawTrace(elapsed) {
    const c = els.trace;
    const g = c.getContext("2d");
    if (!g || !c.width) return;
    if (!traceColors) {
      const css = getComputedStyle(document.documentElement);
      traceColors = { wall: css.getPropertyValue("--wall").trim() || "#cfe2d6" };
    }
    const dpr = c.width / Math.max(1, els.strip.clientWidth);
    const w = c.width, h = c.height;
    const step = 4 * dpr;            // one bar per level sample
    const barW = 2.4 * dpr;
    const msPerPx = 45 / step;        // samples arrive every ~45 ms
    g.clearRect(0, 0, w, h);

    // bars: newest on the right, older ones move left
    g.fillStyle = traceColors.wall;
    g.globalAlpha = 0.38;
    const mid = h * 0.5;
    for (let i = rec.levels.length - 1, x = w - step; i >= 0 && x > -step; i--, x -= step) {
      const amp = Math.min(1, rec.levels[i].v * 9);
      const bh = Math.max(2 * dpr, amp * h * 0.72);
      g.fillRect(x, mid - bh / 2, barW, bh);
    }

    // a mark for every second along the bottom edge, like a tape measure
    g.globalAlpha = 0.85;
    g.font = `${11 * dpr}px "Atkinson Hyperlegible Next", sans-serif`;
    g.textAlign = "center";
    const firstSecond = Math.max(1, Math.ceil((elapsed - w * msPerPx) / 1000));
    for (let s = firstSecond; s * 1000 <= elapsed; s++) {
      const x = w - step - (elapsed - s * 1000) / msPerPx;
      g.fillRect(x - dpr / 2, h - 10 * dpr, dpr, 10 * dpr);
      if (s % 5 === 0) g.fillText(`${s}s`, x, h - 13 * dpr);
    }
    g.globalAlpha = 1;
  }

  /* ================= Word-level correction marks ================= */

  const normWord = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, "");

  // Longest-common-subsequence diff of two word lists: equal / deleted / inserted words
  function diffWords(fromText, toText) {
    const a = fromText.trim().split(/\s+/).filter(Boolean);
    const b = toText.trim().split(/\s+/).filter(Boolean);
    const an = a.map(normWord), bn = b.map(normWord);
    const n = a.length, m = b.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = an[i] && an[i] === bn[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const ops = [];
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && an[i] && an[i] === bn[j]) { ops.push(["eq", b[j]]); i++; j++; }
      // removed words come before the words that replace them: "~~go~~ went"
      else if (i < n && (j >= m || dp[i + 1][j] >= dp[i][j + 1])) { ops.push(["del", a[i]]); i++; }
      else { ops.push(["ins", b[j]]); j++; }
    }
    const same = ops.filter((o) => o[0] === "eq").length;
    return { ops, mostlyRewritten: n > 0 && same / n < 0.35 };
  }

  const EDIT_LABELS = { grammar: "Grammar", "word choice": "Word choice", spelling: "Spelling" };
  let feedbackCount = 0;

  /*
   * Proofreading view, in the manner of Grammarly: the learner's own sentence stays as they
   * said it, the words with a problem are underlined (solid = grammar, wavy = word choice,
   * dotted = spelling), and each underline has a suggestion card. "Apply" swaps the word in
   * place, leaving the old one struck through, so nothing is rewritten behind their back.
   */
  function feedbackBlock(original, res) {
    const edits = Array.isArray(res.edits) ? res.edits.filter((e) => e.end > e.start && e.end <= original.length) : [];
    if (!edits.length) return correctionBlock(original, res);

    const id = `fb${++feedbackCount}`;
    const box = document.createElement("div");
    box.className = "fix";

    const head = document.createElement("div");
    head.className = "fix-head";
    const label = document.createElement("p");
    label.className = "fix-label";
    label.textContent = edits.length === 1 ? "1 suggestion on your sentence" : `${edits.length} suggestions on your sentence`;
    const applyAll = document.createElement("button");
    applyAll.type = "button";
    applyAll.className = "btn-text";
    applyAll.textContent = edits.length === 1 ? "Apply it" : "Apply all";
    head.append(label, applyAll);

    // the learner's sentence with each problem underlined
    const line = document.createElement("p");
    line.className = "fix-line";
    const marks = [];
    let cursor = 0;
    edits.forEach((e, i) => {
      line.append(original.slice(cursor, e.start));
      const mark = document.createElement("button");
      mark.type = "button";
      mark.className = "issue";
      mark.dataset.type = e.type;
      mark.textContent = original.slice(e.start, e.end);
      mark.setAttribute("aria-describedby", `${id}-${i}`);
      mark.addEventListener("click", () => { setActive(i); items[i].querySelector("button")?.focus({ preventScroll: true }); });
      mark.addEventListener("mouseenter", () => setActive(i));
      marks.push(mark);
      line.append(mark);
      cursor = e.end;
    });
    line.append(original.slice(cursor));

    // one card per suggestion
    const list = document.createElement("ol");
    list.className = "sugg";
    const items = edits.map((e, i) => {
      const li = document.createElement("li");
      li.className = "sugg-item";
      li.id = `${id}-${i}`;
      const type = document.createElement("span");
      type.className = "sugg-type";
      type.dataset.type = e.type;
      type.textContent = EDIT_LABELS[e.type] || "Grammar";
      const change = document.createElement("p");
      change.className = "sugg-change";
      if (e.replacement) {
        const del = document.createElement("del");
        del.textContent = e.original;
        const ins = document.createElement("ins");
        ins.textContent = e.replacement;
        change.append(del, " ", ins);
      } else {
        const del = document.createElement("del");
        del.textContent = e.original;
        change.append("Remove ", del);
      }
      const why = document.createElement("p");
      why.className = "sugg-why";
      why.textContent = e.why || "";
      const apply = document.createElement("button");
      apply.type = "button";
      apply.className = "btn-line sugg-apply";
      apply.textContent = "Apply";
      apply.addEventListener("click", () => applyEdit(i));
      li.append(type, change, why, apply);
      li.addEventListener("mouseenter", () => setActive(i));
      li.addEventListener("focusin", () => setActive(i));
      list.append(li);
      return li;
    });

    function setActive(i) {
      marks.forEach((m, j) => m.classList.toggle("is-active", i === j));
      items.forEach((it, j) => it.classList.toggle("is-active", i === j));
    }

    function applyEdit(i) {
      const e = edits[i];
      const mark = marks[i];
      if (!mark.isConnected) return;
      const done = document.createElement("span");
      done.className = "applied";
      const del = document.createElement("del");
      del.textContent = e.original;
      done.append(del);
      if (e.replacement) {
        const ins = document.createElement("ins");
        ins.textContent = e.replacement;
        done.append(" ", ins);
      }
      mark.replaceWith(done);
      const item = items[i];
      item.classList.add("is-applied");
      const btn = item.querySelector(".sugg-apply");
      btn.textContent = "Applied ✓";
      btn.disabled = true;
      if (items.every((it) => it.classList.contains("is-applied"))) {
        applyAll.hidden = true;
        label.textContent = "All suggestions applied";
      }
    }

    applyAll.addEventListener("click", () => edits.forEach((_, i) => applyEdit(i)));
    line.classList.add("line");
    box.append(head, list);
    return { line, panel: box };
  }

  // Put the feedback into the learner's turn: the marked-up sentence takes the place of the
  // plain one (so it is shown once), and the suggestions go underneath. Returns true if any.
  function attachFeedback(youTurn, text, res) {
    const fb = feedbackBlock(text, res);
    if (!fb) return false;
    if (fb.line) youTurn.querySelector(".line").replaceWith(fb.line);
    youTurn.querySelector(".said").append(fb.panel);
    scrollToEnd();
    return true;
  }

  function correctionBlock(original, res) {
    const corrected = (res.corrected || "").trim();
    const why = (res.explanation || "").trim();
    const legacy = (res.correction || "").trim();
    if (!corrected && !why && !legacy) return null;

    const box = document.createElement("div");
    box.className = "fix";
    const label = document.createElement("p");
    label.className = "fix-label";
    const line = document.createElement("p");
    line.className = "fix-line";

    if (corrected) {
      const { ops, mostlyRewritten } = diffWords(original, corrected);
      if (mostlyRewritten) {
        label.textContent = "A better way to say it";
        line.textContent = corrected;
      } else {
        label.textContent = "Your sentence, corrected";
        ops.forEach(([kind, word], index) => {
          if (index) line.append(" ");
          if (kind === "eq") line.append(word);
          else {
            const mark = document.createElement(kind === "del" ? "del" : "ins");
            mark.textContent = word;
            line.append(mark);
          }
        });
      }
      box.append(label, line);
      if (why) {
        const p = document.createElement("p");
        p.className = "fix-why";
        p.textContent = why;
        box.append(p);
      }
    } else {
      label.textContent = "Correction";
      line.textContent = legacy || why;
      box.append(label, line);
    }
    return { line: null, panel: box }; // older answers: keep the plain sentence, show the fix below
  }

  /* ================= The script (conversation) ================= */

  function partnerKey() {
    const p = radioValue("partner") || "teacher";
    return state.view === "lesson" && p === "interviewer" ? "teacher" : p;
  }
  const partnerName = () => PARTNERS[partnerKey()] || "Emma";

  function turnShell(kind, who) {
    const li = document.createElement("li");
    li.className = `turn turn-${kind}`;
    const name = document.createElement("span");
    name.className = "who";
    name.textContent = who;
    const said = document.createElement("div");
    said.className = "said";
    li.append(name, said);
    return { li, said };
  }

  function scrollToEnd() {
    els.script.scrollTop = els.script.scrollHeight;
  }

  function addPartnerTurn(text, { question = "", questionLabel = "", speakText = "" } = {}) {
    clearPending();
    els.script.querySelectorAll(".turn-partner").forEach((t) => t.classList.add("is-past"));
    const { li, said } = turnShell("partner", partnerName());
    const line = document.createElement("p");
    line.className = "line";
    line.textContent = text;
    said.append(line);
    if (question) {
      const ask = document.createElement("p");
      ask.className = "ask";
      if (questionLabel) {
        const n = document.createElement("span");
        n.className = "ask-n";
        n.textContent = questionLabel;
        ask.append(n);
      }
      ask.append(question);
      said.append(ask);
    }
    const spoken = speakText || [text, question].filter(Boolean).join(" ");
    const tools = document.createElement("div");
    tools.className = "turn-tools";
    const again = toolButton("Hear it again", () => speak(spoken, null, { force: true }));
    const slower = toolButton("Slower", () => speak(spoken, null, { force: true, rate: Math.max(0.6, Number(els.rate.value) * 0.75) }));
    tools.append(again, slower);
    said.append(tools);
    els.script.append(li);
    scrollToEnd();
    return li;
  }

  function toolButton(label, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn-text";
    b.textContent = label;
    b.addEventListener("click", onClick);
    return b;
  }

  function addYouTurn(text) {
    const { li, said } = turnShell("you", "You");
    const line = document.createElement("p");
    line.className = "line";
    line.textContent = text;
    said.append(line);
    els.script.append(li);
    scrollToEnd();
    return li;
  }

  function addPending() {
    clearPending();
    const { li, said } = turnShell("partner", partnerName());
    li.classList.add("is-pending");
    const line = document.createElement("p");
    line.className = "line";
    line.innerHTML = '<span class="sr-only">Thinking</span>';
    said.append(line);
    els.script.append(li);
    scrollToEnd();
  }

  function clearPending() {
    els.script.querySelectorAll(".is-pending").forEach((el) => el.remove());
  }

  function addErrorTurn(message, retryText) {
    clearPending();
    const { li, said } = turnShell("error", "");
    const line = document.createElement("p");
    line.className = "line";
    line.textContent = message;
    said.append(line);
    if (retryText) {
      const tools = document.createElement("div");
      tools.className = "turn-tools";
      tools.append(toolButton("Send again", () => {
        li.remove();
        const lastYou = [...els.script.querySelectorAll(".turn-you")].pop();
        if (lastYou) lastYou.remove();
        sendMessage(retryText);
      }));
      said.append(tools);
    }
    els.script.append(li);
    scrollToEnd();
  }

  /* ================= Program board ================= */

  function lessonOrder() {
    const order = new Map(state.curriculum.stages.map((s, i) => [s.id, i]));
    return [...state.curriculum.lessons].sort((a, b) => order.get(a.stage) - order.get(b.stage));
  }

  function nextLesson() {
    const done = progress();
    return lessonOrder().find((l) => !done[l.id]) || null;
  }

  function stageIndex(lesson) {
    return state.curriculum.stages.findIndex((s) => s.id === lesson.stage);
  }

  function levelLabel(level) {
    return (state.curriculum.levels[level] || level).replace("-", "–");
  }

  function renderProgram() {
    if (!state.curriculum) return;
    const done = progress();
    const lessons = lessonOrder();
    const completed = lessons.filter((l) => done[l.id]).length;
    const next = nextLesson();

    els.retryLoad.hidden = true;
    if (next) {
      const stage = state.curriculum.stages[stageIndex(next)];
      els.nextKicker.textContent = `${completed ? "Next lesson" : "Your first lesson"} · Stage ${stageIndex(next) + 1}: ${stage.title} · ${levelLabel(stage.level)}`;
      els.nextTitle.textContent = next.title;
      els.nextDesc.textContent = next.description;
      els.nextWord.textContent = next.category;
      els.startNext.hidden = false;
      els.startNext.textContent = completed ? "Continue with this lesson" : "Start the first lesson";
    } else {
      els.nextKicker.textContent = `All ${lessons.length} lessons done`;
      els.nextTitle.textContent = "You finished the whole board";
      els.nextDesc.textContent = "Pick any lesson below to practise it again, or switch to free talk.";
      els.nextWord.textContent = "Again";
      els.startNext.hidden = true;
    }

    // measuring stick
    els.ruler.innerHTML = "";
    let lastStage = null;
    lessons.forEach((lesson) => {
      const li = document.createElement("li");
      if (lesson.stage !== lastStage) {
        li.classList.add("stage-start");
        const n = document.createElement("span");
        n.className = "stage-n";
        n.setAttribute("aria-hidden", "true");
        n.textContent = String(stageIndex(lesson) + 1);
        li.append(n);
        lastStage = lesson.stage;
      }
      if (done[lesson.id]) li.classList.add("is-done");
      else if (next && next.id === lesson.id) li.classList.add("is-next");
      const fill = document.createElement("span");
      fill.className = "fill";
      const sr = document.createElement("span");
      sr.className = "sr-only";
      sr.textContent = `${lesson.title}: ${done[lesson.id] ? "done" : next && next.id === lesson.id ? "next" : "not started"}`;
      li.append(fill, sr);
      els.ruler.append(li);
    });
    els.ruler.setAttribute("aria-label", `Lessons done: ${completed} of ${lessons.length}`);
    els.rulerText.textContent = `${completed} of ${lessons.length} lessons done`;

    // the board, stage by stage
    els.board.innerHTML = "";
    state.curriculum.stages.forEach((stage, index) => {
      const section = document.createElement("section");
      section.className = "stage";
      section.setAttribute("aria-labelledby", `stage-${stage.id}`);
      const head = document.createElement("div");
      head.className = "stage-head";
      const no = document.createElement("span");
      no.className = "stage-no";
      no.setAttribute("aria-hidden", "true");
      no.textContent = String(index + 1);
      const h = document.createElement("h3");
      h.id = `stage-${stage.id}`;
      h.innerHTML = `<span class="sr-only">Stage ${index + 1}: </span>`;
      h.append(stage.title);
      const lvl = document.createElement("p");
      lvl.className = "stage-level";
      lvl.textContent = levelLabel(stage.level);
      const desc = document.createElement("p");
      desc.className = "stage-desc";
      desc.textContent = stage.description;
      head.append(no, h, lvl, desc);

      const list = document.createElement("ul");
      list.className = "planks";
      for (const lesson of lessons.filter((l) => l.stage === stage.id)) {
        const li = document.createElement("li");
        const card = document.createElement("button");
        card.type = "button";
        const isDone = Boolean(done[lesson.id]);
        const isNext = !isDone && next && next.id === lesson.id;
        card.className = "plank" + (isDone ? " is-done" : "") + (isNext ? " is-next" : "");
        const cat = document.createElement("span");
        cat.className = "plank-cat";
        cat.textContent = lesson.category;
        const title = document.createElement("span");
        title.className = "plank-title";
        title.textContent = lesson.title;
        const p = document.createElement("span");
        p.className = "plank-desc";
        p.textContent = lesson.description;
        const foot = document.createElement("span");
        foot.className = "plank-foot";
        const meta = document.createElement("span");
        meta.textContent = `${lesson.question_count} questions · ${lesson.vocabulary.length} words`;
        const st = document.createElement("span");
        st.className = "state";
        st.textContent = isDone ? "Done ✓" : isNext ? "Next up" : "";
        foot.append(meta, st);
        card.append(cat, title, p, foot);
        card.addEventListener("click", () => startLesson(lesson.id));
        li.append(card);
        list.append(li);
      }
      section.append(head, list);
      els.board.append(section);
    });
  }

  async function loadCurriculum() {
    els.nextKicker.textContent = "Loading your lessons…";
    els.retryLoad.hidden = true;
    try {
      state.curriculum = await api("/api/curriculum");
      renderProgram();
    } catch (err) {
      els.nextKicker.textContent = "The lessons didn't load";
      els.nextTitle.textContent = "Something went wrong";
      els.nextDesc.textContent = err.message;
      els.nextWord.textContent = "Oops";
      els.retryLoad.hidden = false;
    }
  }

  /* ================= Views ================= */

  function leaveConversation() {
    const l = state.lesson;
    if (state.view === "lesson" && l && !l.finished && l.step > 0) {
      if (!confirm("Leave this lesson? The answers you gave in it will not be saved.")) return false;
    }
    cancelListening();
    stopSpeaking();
    state.busy = null;
    state.lesson = null;
    state.history = [];
    state.lastFailed = null;
    els.script.innerHTML = "";
    return true;
  }

  function setView(view) {
    state.view = view;
    document.body.classList.toggle("is-talking", view !== "program");
    els.programView.hidden = view !== "program";
    els.talkView.hidden = view === "program";
    els.talkView.classList.toggle("is-free", view === "free");
    els.freeControls.hidden = view !== "free";
    els.navLessons.toggleAttribute("aria-current", view !== "free");
    if (view !== "free") els.navLessons.setAttribute("aria-current", "page");
    els.navFree.toggleAttribute("aria-current", view === "free");
    if (view === "free") els.navFree.setAttribute("aria-current", "page");
    closeNotes();
    renderStrip();
    if (view !== "program") requestAnimationFrame(sizeTrace);
  }

  function showProgram() {
    if (state.view !== "program" && !leaveConversation()) return;
    setView("program");
    renderProgram();
    window.scrollTo(0, 0);
  }

  /* ================= Lessons ================= */

  function stemRegex(phrase) {
    const parts = phrase.toLowerCase().split(/\s+/).map((w) => {
      const stem = w.length >= 4 && /[ey]$/.test(w) ? w.slice(0, -1) : w;
      return stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[a-z]*";
    });
    return new RegExp("\\b" + parts.join("\\s+"), "i");
  }

  function renderNotes() {
    const { data, used } = state.lesson;
    els.goals.innerHTML = "";
    for (const o of data.objectives) {
      const li = document.createElement("li");
      li.textContent = o;
      els.goals.append(li);
    }
    els.background.textContent = data.notes;
    els.words.innerHTML = "";
    for (const v of data.vocabulary) {
      const li = document.createElement("li");
      if (used.has(v.word)) li.className = "used";
      const w = document.createElement("span");
      w.className = "w";
      w.textContent = v.word;
      const meaning = document.createElement("span");
      meaning.textContent = v.meaning;
      const ex = document.createElement("span");
      ex.className = "ex";
      ex.textContent = `“${v.example}”`;
      li.append(w, meaning, ex);
      if (used.has(v.word)) {
        const sr = document.createElement("span");
        sr.className = "sr-only";
        sr.textContent = "You used this word.";
        li.append(sr);
      }
      els.words.append(li);
    }
    els.wordCount.textContent = `${used.size} of ${data.vocabulary.length} used`;
  }

  function renderQuestionTicks() {
    const l = state.lesson;
    els.qticks.innerHTML = "";
    for (let i = 0; i < l.total; i++) {
      const li = document.createElement("li");
      const status = i < l.step || l.finished ? "done" : i === l.step ? "now" : "";
      if (status) li.className = status;
      li.innerHTML = `<span class="sr-only">Question ${i + 1}${status === "done" ? ", answered" : status === "now" ? ", current" : ""}</span>`;
      els.qticks.append(li);
    }
    els.qticks.setAttribute("aria-label", l.finished ? `All ${l.total} questions answered` : `Question ${l.step + 1} of ${l.total}`);
  }

  function trackVocabulary(text) {
    const l = state.lesson;
    let changed = false;
    for (const v of l.data.vocabulary) {
      if (!l.used.has(v.word) && stemRegex(v.word).test(text)) {
        l.used.add(v.word);
        changed = true;
      }
    }
    if (changed) renderNotes();
  }

  async function startLesson(id) {
    const data = state.curriculum.lessons.find((l) => l.id === id);
    if (!data) return;
    if (state.view !== "program" && !leaveConversation()) return;

    state.lesson = { data, step: 0, total: data.question_count, corrections: 0, used: new Set(), finished: false };
    state.history = [];
    beginSessionVoice();
    els.script.innerHTML = "";
    setView("lesson");
    els.talkKicker.textContent = `Stage ${stageIndex(data) + 1} · ${data.category} · with ${partnerName()}`;
    els.talkTitle.textContent = data.title;
    renderNotes();
    renderQuestionTicks();

    setBusy("thinking");
    addPending();
    try {
      const res = await api("/api/lesson/start", { lesson_id: id, personality: partnerKey() });
      if (state.lesson?.data !== data) return;
      setBusy(null);
      const spoken = `${res.reply} ${res.question}`;
      addPartnerTurn(res.reply, { question: res.question, questionLabel: `Question 1 of ${res.total}`, speakText: spoken });
      state.history.push({ role: "assistant", content: spoken });
      speak(spoken, afterPartnerSpeaks);
    } catch (err) {
      setBusy(null);
      addErrorTurn(`The lesson couldn't start: ${err.message}`);
    }
  }

  async function sendLessonMessage(text, youTurn) {
    const l = state.lesson;
    trackVocabulary(text);
    const res = await api("/api/lesson/chat", {
      lesson_id: l.data.id,
      step: l.step,
      message: text,
      history: state.history,
      level: radioValue("level"),
      personality: partnerKey(),
    });
    if (state.lesson !== l) return;

    if (attachFeedback(youTurn, text, res)) l.corrections += 1;
    l.step = res.step;
    l.finished = res.finished;
    renderQuestionTicks();

    const label = res.question ? `Question ${res.step + 1} of ${res.total}` : "";
    const replyText = res.finished ? `${res.reply} ${res.closing}` : res.reply;
    const spoken = [replyText, res.question].filter(Boolean).join(" ");
    addPartnerTurn(replyText, { question: res.question, questionLabel: label, speakText: spoken });
    state.history.push({ role: "user", content: text }, { role: "assistant", content: spoken });

    if (res.finished) {
      finishLesson(res.summary);
      speak(spoken);
    } else {
      speak(spoken, afterPartnerSpeaks);
    }
  }

  function finishLesson(summary) {
    const l = state.lesson;
    saveLessonResult(l.data.id, {
      completedAt: new Date().toISOString(),
      corrections: l.corrections,
      wordsUsed: l.used.size,
    });

    const li = document.createElement("li");
    li.className = "turn-end on-ink";
    const word = document.createElement("p");
    word.className = "end-word";
    word.textContent = "Lesson done";
    const h = document.createElement("h3");
    h.className = "sr-only";
    h.textContent = `Lesson done: ${l.data.title}`;

    const stats = document.createElement("dl");
    stats.className = "end-stats";
    const stat = (value, label) => {
      const d = document.createElement("div");
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = value;
      d.append(dt, dd);
      return d;
    };
    stats.append(
      stat(`${l.total}`, "questions answered"),
      stat(String(l.corrections), l.corrections === 1 ? "sentence corrected" : "sentences corrected"),
      stat(`${l.used.size} of ${l.data.vocabulary.length}`, "key words used"),
    );

    const p = document.createElement("p");
    p.className = "end-summary";
    p.textContent = summary || "Look back at the corrections above, and try to use the key words you missed in the next lesson.";

    const actions = document.createElement("div");
    actions.className = "end-actions";
    const next = nextLesson();
    if (next) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn-paint";
      b.textContent = `Next: ${next.title}`;
      b.addEventListener("click", () => startLesson(next.id));
      actions.append(b);
    }
    const again = document.createElement("button");
    again.type = "button";
    again.className = "btn-line";
    again.textContent = "Do this lesson again";
    again.addEventListener("click", () => startLesson(l.data.id));
    const back = document.createElement("button");
    back.type = "button";
    back.className = "btn-line";
    back.textContent = "Back to all lessons";
    back.addEventListener("click", showProgram);
    actions.append(again, back);

    li.append(word, h, stats, p, actions);
    els.script.append(li);
    scrollToEnd();
    renderStrip();
    announce("Lesson done.");
  }

  /* ================= Free talk ================= */

  async function startFreeTalk() {
    if (state.view === "lesson" && !leaveConversation()) return;
    cancelListening();
    stopSpeaking();
    state.lesson = null;
    state.history = [];
    state.lastFailed = null;
    beginSessionVoice();
    els.script.innerHTML = "";
    setView("free");
    els.talkTitle.textContent = "Free talk";
    els.talkKicker.textContent = `with ${partnerName()} · ${els.topic.selectedOptions[0].text}`;
    setBusy("thinking");
    addPending();
    try {
      const data = await api("/api/greeting", { mode: els.topic.value, personality: partnerKey() });
      if (state.view !== "free") return;
      setBusy(null);
      state.history.push({ role: "assistant", content: data.reply });
      addPartnerTurn(data.reply);
      speak(data.reply, afterPartnerSpeaks);
    } catch (err) {
      setBusy(null);
      addErrorTurn(`Can't reach the server: ${err.message}`);
    }
  }

  async function sendFreeMessage(text, youTurn) {
    const data = await api("/api/chat", {
      message: text,
      history: state.history.slice(),
      mode: els.topic.value,
      level: radioValue("level"),
      personality: partnerKey(),
    });
    if (state.view !== "free") return;
    attachFeedback(youTurn, text, data);
    state.history.push({ role: "user", content: text }, { role: "assistant", content: data.reply });
    addPartnerTurn(data.reply);
    speak(data.reply, afterPartnerSpeaks);
  }

  /* ================= Sending ================= */

  function canTalk() {
    if (state.view === "program" || state.busy) return false;
    if (state.view === "lesson" && (!state.lesson || state.lesson.finished)) return false;
    return true;
  }

  async function sendMessage(text) {
    text = text.trim();
    if (!text || !canTalk()) return;
    const view = state.view;
    const youTurn = addYouTurn(text);
    setBusy("thinking");
    addPending();
    try {
      if (view === "lesson") await sendLessonMessage(text, youTurn);
      else await sendFreeMessage(text, youTurn);
      state.lastFailed = null;
    } catch (err) {
      if (state.view === view) addErrorTurn(`${partnerName()} couldn't answer: ${err.message}`, text);
    } finally {
      clearPending();
      setBusy(null);
    }
  }

  /* ================= Strip (dock) ================= */

  let stripMessage = null; // a one-off notice shown until the next action

  function setBusy(kind) {
    state.busy = kind;
    if (kind) stripMessage = null;
    renderStrip();
  }

  function showStripMessage(label, meta) {
    stripMessage = { label, meta };
    renderStrip();
    announce(`${label} ${meta}`);
  }

  function announce(text) {
    els.status.textContent = "";
    requestAnimationFrame(() => { els.status.textContent = text; });
  }

  function renderStrip() {
    const s = els.strip;
    const name = partnerName();
    let st = "idle", label = "Tap to answer", meta = "or press Space", disabled = false;

    if (state.view === "program") return;
    if (state.listening) {
      st = "listening";
      label = `Listening · ${formatTime(Math.max(0, rec.shownSecond))}`;
      meta = "Tap when you're done, or just stop talking.";
    } else if (state.busy === "writing") {
      st = "busy"; label = "Writing down what you said…"; meta = "One moment.";
    } else if (state.busy === "thinking") {
      st = "busy"; label = `${name} is thinking…`; meta = "One moment.";
    } else if (state.speaking) {
      st = "speaking"; label = `${name} is talking`; meta = "Tap to cut in and answer now.";
    } else if (state.view === "lesson" && state.lesson?.finished) {
      disabled = true; label = "Lesson finished"; meta = "Choose what to do next in the box above.";
    } else if (!state.sttOk) {
      disabled = true; label = "Voice answers are off"; meta = "Speech recognition isn't set up here. Type your answer below.";
    } else if (stripMessage) {
      label = stripMessage.label; meta = stripMessage.meta;
    } else if (els.handsFree.checked) {
      meta = `Hands-free is on: I'll listen after ${name} speaks. Space works too.`;
    }

    s.dataset.state = st;
    s.disabled = disabled;
    s.setAttribute("aria-busy", st === "busy" ? "true" : "false");
    s.setAttribute("aria-label", `${label}. ${meta}`);
    els.stripLabel.textContent = label;
    els.stripMeta.textContent = meta;
    els.typeInput.disabled = !canTalk();
  }

  els.strip.addEventListener("click", () => {
    if (state.busy) return;
    stripMessage = null;
    if (state.listening) finishListening();
    else startListening();
  });

  function openTyping() {
    els.typeForm.hidden = false;
    els.typeBtn.setAttribute("aria-expanded", "true");
    els.typeBtn.textContent = "Hide typing";
    els.typeInput.focus();
  }

  els.typeBtn.addEventListener("click", () => {
    if (els.typeForm.hidden) openTyping();
    else {
      els.typeForm.hidden = true;
      els.typeBtn.setAttribute("aria-expanded", "false");
      els.typeBtn.textContent = "Type instead";
    }
  });

  els.typeForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = els.typeInput.value;
    if (!text.trim()) { els.typeInput.focus(); return; }
    els.typeInput.value = "";
    stopSpeaking();
    stripMessage = null;
    sendMessage(text);
  });

  els.handsFree.addEventListener("change", () => { saveSettings(); renderStrip(); });

  /* ================= Notes drawer (narrow screens) ================= */

  const narrow = window.matchMedia("(max-width: 1100px)");

  function openNotes() {
    els.notes.classList.add("open");
    els.notesBtn.setAttribute("aria-expanded", "true");
    els.notesClose.focus();
  }
  function closeNotes() {
    if (!els.notes.classList.contains("open")) return;
    els.notes.classList.remove("open");
    els.notesBtn.setAttribute("aria-expanded", "false");
    if (narrow.matches && state.view === "lesson") els.notesBtn.focus();
  }
  els.notesBtn.addEventListener("click", () => (els.notes.classList.contains("open") ? closeNotes() : openNotes()));
  els.notesClose.addEventListener("click", closeNotes);

  /* ================= Navigation ================= */

  els.navLessons.addEventListener("click", () => { if (state.view !== "program") showProgram(); });
  els.navFree.addEventListener("click", () => { if (state.view !== "free") startFreeTalk(); });
  els.backBtn.addEventListener("click", showProgram);
  els.startNext.addEventListener("click", () => { const n = nextLesson(); if (n) startLesson(n.id); });
  els.retryLoad.addEventListener("click", loadCurriculum);

  document.querySelectorAll('input[name="partner"]').forEach((r) => r.addEventListener("change", () => {
    saveSettings();
    if (state.view === "free") startFreeTalk();
  }));
  els.topic.addEventListener("change", () => { saveSettings(); if (state.view === "free") startFreeTalk(); });

  /* ================= Settings ================= */

  els.settingsBtn.addEventListener("click", () => els.settings.showModal());
  els.settings.addEventListener("click", (e) => { if (e.target === els.settings) els.settings.close(); });
  document.querySelectorAll('input[name="level"]').forEach((r) => r.addEventListener("change", saveSettings));
  els.rate.addEventListener("input", () => { els.rateValue.textContent = `${Number(els.rate.value).toFixed(1)}×`; });
  els.rate.addEventListener("change", saveSettings);
  els.autoSpeak.addEventListener("change", () => { if (!els.autoSpeak.checked) stopSpeaking(); saveSettings(); });
  els.resetProgress.addEventListener("click", () => {
    if (!confirm("Clear all finished lessons? The board will start again from lesson 1.")) return;
    localStorage.removeItem(PROGRESS_KEY);
    renderProgram();
    els.resetProgress.textContent = "Cleared";
    setTimeout(() => { els.resetProgress.textContent = "Clear finished lessons"; }, 1800);
  });
  els.rateValue.textContent = `${Number(els.rate.value).toFixed(1)}×`;

  els.logoutBtn.addEventListener("click", async () => {
    try { await fetch("/api/logout", { method: "POST" }); } finally { location.href = "/login"; }
  });

  /* ================= Keyboard ================= */

  document.addEventListener("keydown", (e) => {
    if (els.settings.open) return;
    if (e.key === "Escape") {
      if (els.notes.classList.contains("open")) { closeNotes(); return; }
      if (state.listening) { cancelListening(); return; }
      if (state.speaking) { stopSpeaking(); return; }
    }
    if (e.code !== "Space" || state.view === "program") return;
    const tag = document.activeElement?.tagName;
    if (["INPUT", "SELECT", "TEXTAREA", "BUTTON", "A"].includes(tag)) return;
    e.preventDefault();
    if (!els.strip.disabled) els.strip.click();
  });

  /* ================= Init ================= */

  // The talking view fills the screen under the top bar
  new ResizeObserver(() => {
    document.documentElement.style.setProperty("--top-h", `${els.top.offsetHeight}px`);
    if (state.view !== "program") sizeTrace();
  }).observe(els.top);
  window.addEventListener("resize", () => { if (state.view !== "program") sizeTrace(); });

  if (synth) synth.onvoiceschanged = () => { if (currentEngine() === "browser") populateVoices(); buildVoicePick(); };

  syncThemeUi();
  populateVoices();
  loadTtsEngines();
  setView("program");
  loadCurriculum();

  function applyOptions(o) {
    state.sttOk = Boolean(o.stt);
    els.accountSet.hidden = !o.gate;
    els.keySet.hidden = !o.desktop;
    els.downloadLink.hidden = Boolean(o.desktop); // already the Windows app
    if (!state.sttOk) {
      els.typeForm.hidden = false;
      els.typeBtn.hidden = true; // typing is the only way to answer, so it stays open
    } else if (els.typeBtn.hidden) {
      // the key was just added: the microphone works now, typing goes back behind its button
      els.typeBtn.hidden = false;
      els.typeForm.hidden = true;
      els.typeBtn.setAttribute("aria-expanded", "false");
      els.typeBtn.textContent = "Type instead";
    }
    renderStrip();
  }

  // Desktop app: the key is pasted in Settings and saved on this computer
  els.saveKey.addEventListener("click", async () => {
    const key = els.groqKey.value.trim();
    if (!key) { els.keyNote.textContent = "Paste your key first."; els.groqKey.focus(); return; }
    els.saveKey.disabled = true;
    els.keyNote.textContent = "Checking the key with Groq…";
    try {
      await api("/api/key", { key });
      els.groqKey.value = "";
      els.keyNote.textContent = "Saved. You can talk now.";
      applyOptions(await api("/api/options"));
    } catch (err) {
      els.keyNote.textContent = err.message;
    } finally {
      els.saveKey.disabled = false;
    }
  });
  els.groqKey.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); els.saveKey.click(); }
  });

  /* ================= Desktop updates ================= */
  // The desktop app asks GitHub for a newer version a few seconds after it starts (so the
  // lessons load first) and offers it in one line under the tabs. The backend downloads the
  // installer, starts it and closes the app.

  const upd = {
    bar: $("updateBar"), text: $("updateText"), now: $("updateNow"), later: $("updateLater"),
    set: $("updateSet"), versionLine: $("versionLine"), check: $("checkUpdate"), note: $("updateNote"),
  };
  let offered = null;      // the release shown in the notice
  let installing = false;

  function showUpdate(info) {
    offered = info;
    if (installing) return;
    upd.now.disabled = upd.later.disabled = false;
    const text = `Version ${info.latest} is ready.`;
    if (!upd.bar.hidden && upd.text.textContent === text) return;
    upd.bar.hidden = false;
    // the text goes in after the bar is shown, so screen readers announce it
    upd.text.textContent = "";
    requestAnimationFrame(() => { upd.text.textContent = text; });
  }

  async function checkForUpdate(force) {
    const info = await api(`/api/update${force ? "?force=true" : ""}`);
    if (info.available) showUpdate(info);
    return info;
  }

  upd.later.addEventListener("click", () => {
    upd.bar.hidden = true;
    els.settingsBtn.focus(); // the focused button just went away
  });

  upd.now.addEventListener("click", async () => {
    if (!offered || installing) return;
    installing = true;
    upd.now.disabled = upd.later.disabled = true;
    upd.text.textContent = "Downloading the update…";
    try {
      await api("/api/update/install", { version: offered.latest });
      upd.text.textContent = "The installer is starting. English Practice will close now.";
    } catch (err) {
      installing = false;
      upd.text.textContent = err.message;
      upd.now.disabled = upd.later.disabled = false;
    }
  });

  upd.check.addEventListener("click", async () => {
    upd.check.disabled = true;
    upd.note.textContent = "Checking…";
    try {
      const info = await checkForUpdate(true);
      if (info.available) upd.note.textContent = `Version ${info.latest} is ready. Close Settings to update.`;
      else if (info.error) upd.note.textContent = "Couldn't check for updates. Check the internet connection and try again.";
      else upd.note.textContent = "You have the latest version.";
    } catch (err) {
      upd.note.textContent = err.message;
    } finally {
      upd.check.disabled = false;
    }
  });

  function startUpdates(version) {
    upd.set.hidden = false;
    upd.versionLine.textContent = `Version ${version}`;
    setTimeout(() => { checkForUpdate(false).catch(() => { /* no notice; Settings can check again */ }); }, 3000);
  }

  api("/api/options").then((o) => {
    applyOptions(o);
    if (o.desktop) startUpdates(o.version);
    if (o.desktop && !o.ai) {
      // first start of the desktop app: nothing works without a key, so ask for it straight away
      els.keyNote.textContent = "Add your key to start.";
      els.settings.showModal();
      els.groqKey.focus();
    } else if (o.desktop) {
      els.keyNote.textContent = "A key is saved. Paste a new one to replace it.";
    }
  }).catch(() => { /* the board shows its own error */ });
})();
