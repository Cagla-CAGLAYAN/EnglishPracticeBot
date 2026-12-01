/*
 * English Practice Bot – frontend
 *
 * Voice loop:  microphone --(Speech-to-Text, Web Speech API)--> text
 *              text --(POST /api/lesson/chat or /api/chat)--> AI model --> reply text
 *              reply text --> shown in the chat + read aloud (Text-to-Speech, speechSynthesis)
 *
 * Two ways to practise:
 *   Program   – structured lessons (topic intro -> questions from the curriculum -> feedback)
 *   Free talk – open conversation
 */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const els = {
    // layout
    tabProgram: $("tabProgram"), tabFree: $("tabFree"),
    programView: $("programView"), chatView: $("chatView"),
    stages: $("stages"), overallText: $("overallText"), overallBar: $("overallBar"), continueBtn: $("continueBtn"),
    // lesson
    lessonBar: $("lessonBar"), backBtn: $("backBtn"), lessonCategory: $("lessonCategory"), lessonTitle: $("lessonTitle"),
    lessonStep: $("lessonStep"), lessonBarFill: $("lessonBarFill"), notesToggle: $("notesToggle"), lessonNotes: $("lessonNotes"),
    notesObjectives: $("notesObjectives"), notesText: $("notesText"), notesVocab: $("notesVocab"), vocabCount: $("vocabCount"),
    // chat
    chat: $("chat"), micBtn: $("micBtn"), textForm: $("textForm"), textInput: $("textInput"),
    live: $("liveTranscript"), status: $("status"), support: $("support"),
    // settings
    settings: $("settings"), settingsToggle: $("settingsToggle"),
    personality: $("personality"), mode: $("mode"), level: $("level"), recLang: $("recLang"),
    voice: $("voice"), rate: $("rate"), rateValue: $("rateValue"),
    ttsEngine: $("ttsEngine"), engineNote: $("engineNote"), previewVoice: $("previewVoice"),
    autoSpeak: $("autoSpeak"), handsFree: $("handsFree"), resetProgress: $("resetProgress"),
  };

  const SETTINGS_KEY = "epb-settings";
  const PROGRESS_KEY = "epb-progress";
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;

  const state = {
    view: "program",     // "program" | "lesson" | "free"
    curriculum: null,    // {stages, levels, lessons}
    history: [],         // [{role, content}] of the current conversation
    lesson: null,        // {data, step, total, corrections, used:Set, finished}
    busy: false,
    listening: false,
    speaking: false,
    recognition: null,
  };

  /* ================= Storage ================= */

  function loadJson(key) {
    try { return JSON.parse(localStorage.getItem(key) || "{}"); } catch { return {}; }
  }

  function loadSettings() {
    const saved = loadJson(SETTINGS_KEY);
    for (const key of ["personality", "mode", "level", "recLang", "rate"]) {
      if (saved[key] != null) els[key].value = saved[key];
    }
    if (saved.autoSpeak != null) els.autoSpeak.checked = saved.autoSpeak;
    if (saved.handsFree != null) els.handsFree.checked = saved.handsFree;
    return saved;
  }

  function saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      personality: els.personality.value, mode: els.mode.value, level: els.level.value,
      recLang: els.recLang.value, rate: els.rate.value,
      ttsEngine: els.ttsEngine.value, voices: voiceChoice,
      autoSpeak: els.autoSpeak.checked, handsFree: els.handsFree.checked,
    }));
  }

  const progress = () => loadJson(PROGRESS_KEY);
  function saveLessonResult(id, result) {
    const p = progress();
    p[id] = result;
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
  }

  const savedSettings = loadSettings();
  els.rateValue.textContent = Number(els.rate.value).toFixed(1);

  /* ================= API ================= */

  async function api(path, body) {
    const res = await fetch(path, body === undefined ? {} : {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = typeof data.detail === "string" ? data.detail : `Server error (${res.status})`;
      throw new Error(detail);
    }
    return data;
  }

  /* ================= Text-to-Speech ================= */
  /*
   * Engines: "browser" (speechSynthesis) or a local neural engine served by the backend
   * ("kokoro" = Kokoro 1.0, "supertonic" = Supertonic 3) via POST /api/tts.
   */

  const ttsEngines = {};  // id -> {name, available, reason, voices: [{id, label}], default_voice}
  const voiceChoice = { ...(savedSettings.voices || {}) };  // chosen voice per engine
  if (savedSettings.voice && !voiceChoice.browser) voiceChoice.browser = savedSettings.voice;
  let speechToken = 0;    // increases on every new/stopped utterance, cancels older ones
  let currentAudio = null;

  const currentEngine = () => els.ttsEngine.value || "browser";

  async function loadTtsEngines() {
    try {
      const data = await api("/api/tts/voices");
      for (const e of data.engines) {
        ttsEngines[e.id] = e;
        const opt = new Option(e.available ? `${e.name} (neural, runs locally)` : `${e.name} (unavailable)`, e.id);
        opt.disabled = !e.available;
        if (!e.available) opt.title = e.reason;
        els.ttsEngine.add(opt);
      }
    } catch {
      /* neural voices are optional */
    }
    const wanted = savedSettings.ttsEngine;
    if (wanted && ttsEngines[wanted]?.available) els.ttsEngine.value = wanted;
    populateVoices();
  }

  function populateVoices() {
    const engine = currentEngine();
    if (engine !== "browser") {
      const e = ttsEngines[engine];
      els.engineNote.textContent = "Natural neural voice running on your computer. The first sentence takes a moment while the model loads.";
      els.voice.innerHTML = "";
      for (const v of e.voices) els.voice.add(new Option(v.label, v.id));
      els.voice.value = e.voices.some((v) => v.id === voiceChoice[engine]) ? voiceChoice[engine] : e.default_voice;
      return;
    }
    els.engineNote.textContent = "Uses the voices installed in your browser / operating system.";
    if (!synth) {
      els.voice.innerHTML = "";
      els.voice.add(new Option("Not supported in this browser", ""));
      return;
    }
    const voices = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
    if (!voices.length) {
      els.voice.innerHTML = "";
      els.voice.add(new Option("Browser default", ""));
      return;
    }
    els.voice.innerHTML = "";
    for (const v of voices) els.voice.add(new Option(`${v.name} (${v.lang})`, v.name));
    const preferred =
      voices.find((v) => v.name === voiceChoice.browser) ||
      voices.find((v) => /natural|neural|google us english|aria|jenny/i.test(v.name)) ||
      voices.find((v) => v.lang === "en-US") ||
      voices[0];
    els.voice.value = preferred.name;
  }

  // Split text into sentence groups so neural audio can start after the first sentence.
  // Only split at punctuation followed by a space, so numbers like 1.5 stay intact.
  function splitForSpeech(text) {
    const sentences = text.split(/(?<=[.!?]["'”)\]]?)\s+/).map((t) => t.trim()).filter(Boolean);
    const chunks = [];
    let current = "";
    for (const sentence of sentences) {
      const limit = chunks.length === 0 ? 120 : 280;  // keep the first chunk short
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

  async function fetchSpeech(engine, voice, text, speed) {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ engine, voice, text, speed }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(typeof data.detail === "string" ? data.detail : `TTS error ${res.status}`);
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

  function speakBrowser(text, finish) {
    if (!synth) return finish();
    const utter = new SpeechSynthesisUtterance(text);
    const voice = currentEngine() === "browser" ? synth.getVoices().find((v) => v.name === els.voice.value) : null;
    utter.voice = voice || null;
    utter.lang = voice ? voice.lang : "en-US";
    utter.rate = Number(els.rate.value);
    utter.onend = finish;
    utter.onerror = finish;
    synth.speak(utter);
  }

  async function speakNeural(text, token, finish) {
    const engine = currentEngine();
    const voice = els.voice.value;
    const speed = Number(els.rate.value);
    const chunks = splitForSpeech(text);
    const request = (t) => {
      const p = fetchSpeech(engine, voice, t, speed);
      p.catch(() => {});  // handled where awaited; avoids unhandled-rejection noise if interrupted
      return p;
    };
    setStatus("Preparing voice…");
    let pending = request(chunks[0]);
    let index = 0;
    try {
      for (; index < chunks.length; index++) {
        const blob = await pending;
        if (token !== speechToken) return;
        if (index + 1 < chunks.length) pending = request(chunks[index + 1]);  // prefetch next part
        if (index === 0) setStatus("Speaking… press the microphone to interrupt and answer.");
        await playBlob(blob, token);
        if (token !== speechToken) return;
      }
      finish();
    } catch (err) {
      if (token !== speechToken) return;
      console.warn("Neural TTS failed:", err);
      setStatus(`${ttsEngines[engine]?.name || engine} failed (${err.message}). Using the browser voice instead.`);
      speakBrowser(chunks.slice(index).join(" "), finish);
    }
  }

  function speak(text, onDone, { force = false } = {}) {
    stopSpeaking();
    if ((!els.autoSpeak.checked && !force) || !text) {
      onDone && onDone();
      return;
    }
    const token = ++speechToken;
    const finish = () => {
      if (token !== speechToken) return;  // interrupted by a newer action
      state.speaking = false;
      updateUi();
      if (!state.listening && !state.busy) setStatus(idleStatus());
      onDone && onDone();
    };
    state.speaking = true;
    updateUi();
    if (currentEngine() === "browser") speakBrowser(text, finish);
    else speakNeural(text, token, finish);
  }

  function stopSpeaking() {
    speechToken++;
    if (synth) synth.cancel();
    if (currentAudio) currentAudio.pause();
    currentAudio = null;
    state.speaking = false;
  }

  els.ttsEngine.addEventListener("change", () => {
    stopSpeaking();
    updateUi();
    populateVoices();
    saveSettings();
  });
  els.voice.addEventListener("change", () => {
    voiceChoice[currentEngine()] = els.voice.value;
  });
  els.previewVoice.addEventListener("click", () => {
    speak("Hi! I'm your English practice partner. Shall we start today's lesson?", null, { force: true });
  });

  // After the bot speaks, open the microphone again in hands-free mode
  const afterBotSpeaks = () => {
    if (els.handsFree.checked && canTalk()) startListening();
  };

  /* ================= Speech-to-Text ================= */

  function startListening() {
    if (!SpeechRecognition || state.listening || !canTalk()) return;
    stopSpeaking(); // never listen while the bot talks (prevents echo)

    const rec = new SpeechRecognition();
    rec.lang = els.recLang.value;
    rec.continuous = false;      // stops automatically when the user pauses
    rec.interimResults = true;   // show words live while speaking
    rec.maxAlternatives = 1;

    let finalText = "";
    let errorCode = null;

    rec.onstart = () => {
      state.listening = true;
      setStatus("Listening… speak now. Press the button again to stop.");
      updateUi();
    };
    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += transcript + " ";
        else interim += transcript;
      }
      els.live.textContent = (finalText + interim).trim();
    };
    rec.onerror = (event) => { errorCode = event.error; };
    rec.onend = () => {
      state.listening = false;
      state.recognition = null;
      const text = finalText.trim() || els.live.textContent.trim();
      els.live.textContent = "";
      updateUi();
      if (text) sendMessage(text);
      else setStatus(errorCode ? recognitionErrorMessage(errorCode) : "I didn't catch anything. Press the microphone and try again.");
    };

    state.recognition = rec;
    try {
      rec.start();
    } catch (err) {
      state.recognition = null;
      setStatus("Could not start the microphone: " + err.message);
    }
  }

  function stopListening() {
    if (state.recognition) state.recognition.stop();
  }

  function cancelListening() {
    if (state.recognition) {
      state.recognition.onend = null;
      state.recognition.abort();
      state.recognition = null;
    }
    state.listening = false;
    els.live.textContent = "";
  }

  function recognitionErrorMessage(code) {
    switch (code) {
      case "not-allowed":
      case "service-not-allowed":
        return "Microphone access was blocked. Allow the microphone in your browser's site settings.";
      case "no-speech": return "No speech detected. Press the microphone and try again.";
      case "audio-capture": return "No microphone was found. Check that one is connected.";
      case "network": return "Speech recognition needs an internet connection (the browser uses an online service).";
      case "aborted": return "Listening stopped.";
      default: return "Speech recognition error: " + code;
    }
  }

  /* ================= Chat rendering ================= */

  function addMessage(role, text, { correction = "", question = "", questionLabel = "", error = false, speakText = "" } = {}) {
    if (role !== "user") clearTyping();
    const wrap = document.createElement("div");
    wrap.className = `msg ${role === "user" ? "user" : "bot"}${error ? " error" : ""}`;

    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = text;
    if (question) {
      const q = document.createElement("div");
      q.className = "question";
      if (questionLabel) {
        const label = document.createElement("span");
        label.className = "qnum";
        label.textContent = questionLabel;
        q.appendChild(label);
      }
      q.appendChild(document.createTextNode(question));
      bubble.appendChild(q);
    }
    wrap.appendChild(bubble);

    if (correction) {
      const fix = document.createElement("div");
      fix.className = "correction";
      const title = document.createElement("strong");
      title.textContent = "Correction";
      fix.append(title, document.createTextNode(correction));
      wrap.appendChild(fix);
    }

    if (role !== "user" && !error && synth) {
      const meta = document.createElement("div");
      meta.className = "meta";
      const replay = document.createElement("button");
      replay.type = "button";
      replay.textContent = "▶ Listen again";
      replay.addEventListener("click", () => speak(speakText || [text, question].filter(Boolean).join(" "), null, { force: true }));
      meta.appendChild(replay);
      wrap.appendChild(meta);
    }

    els.chat.appendChild(wrap);
    els.chat.scrollTop = els.chat.scrollHeight;
    return wrap;
  }

  function showTyping() {
    const typing = addMessage("bot", "…", { error: true });
    typing.className = "msg bot typing";
    state.typing = typing;
    return typing;
  }

  function clearTyping() {
    if (state.typing) state.typing.remove();
    state.typing = null;
  }

  /* ================= Program view ================= */

  function lessonOrder() {
    const stages = new Map(state.curriculum.stages.map((s, i) => [s.id, i]));
    return [...state.curriculum.lessons].sort((a, b) => (stages.get(a.stage) - stages.get(b.stage)));
  }

  function nextLesson() {
    const done = progress();
    return lessonOrder().find((l) => !done[l.id]) || null;
  }

  function renderProgram() {
    if (!state.curriculum) return;
    const done = progress();
    const lessons = lessonOrder();
    const completed = lessons.filter((l) => done[l.id]).length;
    const next = nextLesson();

    els.overallText.textContent = `${completed} / ${lessons.length} lessons completed`;
    els.overallBar.style.width = `${(completed / lessons.length) * 100}%`;
    els.continueBtn.hidden = !next;
    if (next) els.continueBtn.textContent = completed ? `Continue: ${next.title}` : `Start: ${next.title}`;

    els.stages.innerHTML = "";
    state.curriculum.stages.forEach((stage, index) => {
      const section = document.createElement("section");
      section.className = "stage";
      const head = document.createElement("div");
      head.className = "stage-head";
      const h = document.createElement("h3");
      h.textContent = `Stage ${index + 1}: ${stage.title}`;
      const lvl = document.createElement("span");
      lvl.className = "level";
      lvl.textContent = state.curriculum.levels[stage.level] || stage.level;
      const desc = document.createElement("p");
      desc.textContent = stage.description;
      head.append(h, lvl, desc);

      const cards = document.createElement("div");
      cards.className = "cards";
      for (const lesson of lessons.filter((l) => l.stage === stage.id)) {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "card" + (next && next.id === lesson.id ? " next" : "");
        const tag = document.createElement("span");
        tag.className = "tag";
        tag.textContent = lesson.category;
        const title = document.createElement("h4");
        title.textContent = lesson.title;
        const p = document.createElement("p");
        p.textContent = lesson.description;
        const foot = document.createElement("div");
        foot.className = "card-foot";
        const meta = document.createElement("span");
        meta.textContent = `${lesson.question_count} questions · ${lesson.vocabulary.length} words`;
        const badge = document.createElement("span");
        if (done[lesson.id]) { badge.className = "badge done"; badge.textContent = "✓ Completed"; }
        else if (next && next.id === lesson.id) { badge.className = "badge next"; badge.textContent = "Next up"; }
        foot.append(meta, badge);
        card.append(tag, title, p, foot);
        card.addEventListener("click", () => startLesson(lesson.id));
        cards.appendChild(card);
      }
      section.append(head, cards);
      els.stages.appendChild(section);
    });
  }

  async function loadCurriculum() {
    try {
      state.curriculum = await api("/api/curriculum");
      renderProgram();
    } catch (err) {
      els.stages.textContent = "Could not load the program: " + err.message;
    }
  }

  /* ================= Views ================= */

  function leaveConversation() {
    // Ask before abandoning a lesson in progress
    const l = state.lesson;
    if (state.view === "lesson" && l && !l.finished && l.step > 0) {
      if (!confirm("Leave this lesson? Your answers in it will not be saved.")) return false;
    }
    cancelListening();
    stopSpeaking();
    state.busy = false;
    state.lesson = null;
    state.history = [];
    els.chat.innerHTML = "";
    return true;
  }

  function setView(view) {
    state.view = view;
    els.programView.hidden = view !== "program";
    els.chatView.hidden = view === "program";
    els.lessonBar.hidden = view !== "lesson";
    if (view !== "lesson") els.lessonNotes.hidden = true;
    els.tabProgram.classList.toggle("active", view !== "free");
    els.tabFree.classList.toggle("active", view === "free");
    updateUi();
  }

  function showProgram() {
    if (state.view !== "program" && !leaveConversation()) return;
    setView("program");
    renderProgram();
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
    els.notesObjectives.innerHTML = "";
    for (const o of data.objectives) {
      const li = document.createElement("li");
      li.textContent = o;
      els.notesObjectives.appendChild(li);
    }
    els.notesText.textContent = data.notes;
    els.notesVocab.innerHTML = "";
    for (const v of data.vocabulary) {
      const li = document.createElement("li");
      if (used.has(v.word)) li.className = "used";
      const word = document.createElement("span");
      word.className = "word";
      word.textContent = v.word;
      const ex = document.createElement("span");
      ex.className = "ex";
      ex.textContent = `"${v.example}"`;
      li.append(word, document.createTextNode(` – ${v.meaning}`), ex);
      els.notesVocab.appendChild(li);
    }
    els.vocabCount.textContent = `(${used.size}/${data.vocabulary.length} used)`;
  }

  function updateLessonBar() {
    const l = state.lesson;
    if (!l) return;
    const current = Math.min(l.step + 1, l.total);
    els.lessonStep.textContent = l.finished ? `Completed ${l.total}/${l.total}` : `Question ${current} of ${l.total}`;
    els.lessonBarFill.style.width = `${(l.step / l.total) * 100}%`;
  }

  function trackVocabulary(text) {
    const l = state.lesson;
    let newWords = false;
    for (const v of l.data.vocabulary) {
      if (!l.used.has(v.word) && stemRegex(v.word).test(text)) {
        l.used.add(v.word);
        newWords = true;
      }
    }
    if (newWords) renderNotes();
  }

  async function startLesson(id) {
    const data = state.curriculum.lessons.find((l) => l.id === id);
    if (!data) return;
    if (state.view !== "program" && !leaveConversation()) return;

    state.lesson = { data, step: 0, total: data.question_count, corrections: 0, used: new Set(), finished: false };
    state.history = [];
    els.chat.innerHTML = "";
    els.lessonCategory.textContent = data.category;
    els.lessonTitle.textContent = data.title;
    els.lessonNotes.hidden = true;
    els.notesToggle.setAttribute("aria-expanded", "false");
    renderNotes();
    updateLessonBar();
    setView("lesson");

    state.busy = true;
    updateUi();
    const typing = showTyping();
    try {
      const res = await api("/api/lesson/start", { lesson_id: id, personality: els.personality.value });
      typing.remove();
      state.busy = false;
      const label = `Question 1 of ${res.total}`;
      addMessage("bot", res.reply, { question: res.question, questionLabel: label });
      state.history.push({ role: "assistant", content: `${res.reply} ${res.question}` });
      updateUi();
      setStatus(idleStatus());
      speak(`${res.reply} ${res.question}`, afterBotSpeaks);
    } catch (err) {
      typing.remove();
      state.busy = false;
      addMessage("bot", "Error: " + err.message, { error: true });
      updateUi();
    }
  }

  async function sendLessonMessage(text) {
    const l = state.lesson;
    trackVocabulary(text);
    const res = await api("/api/lesson/chat", {
      lesson_id: l.data.id,
      step: l.step,
      message: text,
      history: state.history,
      level: els.level.value,
      personality: els.personality.value,
    });
    if (state.lesson !== l) return; // user left the lesson while waiting

    if (res.correction) l.corrections += 1;
    l.step = res.step;
    l.finished = res.finished;
    updateLessonBar();

    const label = res.question ? `Question ${res.step + 1} of ${res.total}` : "";
    const replyText = res.finished ? `${res.reply} ${res.closing}` : res.reply;
    const spoken = [replyText, res.question].filter(Boolean).join(" ");
    addMessage("bot", replyText, { correction: res.correction, question: res.question, questionLabel: label, speakText: spoken });
    state.history.push({ role: "user", content: text }, { role: "assistant", content: spoken });

    state.busy = false;
    if (res.finished) {
      finishLesson(res.summary);
      speak(spoken);
    } else {
      speak(spoken, afterBotSpeaks);
    }
  }

  function finishLesson(summary) {
    const l = state.lesson;
    saveLessonResult(l.data.id, {
      completedAt: new Date().toISOString(),
      corrections: l.corrections,
      wordsUsed: l.used.size,
    });

    const card = document.createElement("div");
    card.className = "complete";
    const h = document.createElement("h3");
    h.textContent = `🎉 Lesson complete: ${l.data.title}`;

    const stats = document.createElement("div");
    stats.className = "stats";
    const stat = (value, label) => {
      const s = document.createElement("div");
      s.className = "stat";
      const b = document.createElement("b");
      b.textContent = value;
      s.append(b, document.createTextNode(label));
      return s;
    };
    stats.append(
      stat(`${l.total}/${l.total}`, "questions answered"),
      stat(String(l.corrections), l.corrections === 1 ? "correction" : "corrections"),
      stat(`${l.used.size}/${l.data.vocabulary.length}`, "key words used"),
    );

    const p = document.createElement("p");
    p.className = "summary";
    p.textContent = summary || "Great work! Review the corrections above and try to use the key words in your next lesson.";

    const actions = document.createElement("div");
    actions.className = "actions";
    const next = nextLesson();
    if (next) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "primary";
      b.textContent = `Next lesson: ${next.title}`;
      b.addEventListener("click", () => startLesson(next.id));
      actions.appendChild(b);
    }
    const again = document.createElement("button");
    again.type = "button";
    again.className = "secondary";
    again.textContent = "Repeat this lesson";
    again.addEventListener("click", () => startLesson(l.data.id));
    const back = document.createElement("button");
    back.type = "button";
    back.className = "ghost";
    back.textContent = "Back to program";
    back.addEventListener("click", showProgram);
    actions.append(again, back);

    card.append(h, stats, p, actions);
    els.chat.appendChild(card);
    els.chat.scrollTop = els.chat.scrollHeight;
    updateUi();
    setStatus("Lesson complete! Choose what to do next.");
  }

  /* ================= Free talk ================= */

  async function startFreeTalk({ speakGreeting = true } = {}) {
    if (state.view === "lesson" && !leaveConversation()) return;
    cancelListening();
    stopSpeaking();
    state.lesson = null;
    state.history = [];
    els.chat.innerHTML = "";
    setView("free");
    try {
      const data = await api("/api/greeting", { mode: els.mode.value, personality: els.personality.value });
      state.history.push({ role: "assistant", content: data.reply });
      addMessage("bot", data.reply);
      setStatus(idleStatus());
      if (speakGreeting) speak(data.reply, afterBotSpeaks);
    } catch {
      addMessage("bot", "Cannot reach the server. Is it running?", { error: true });
    }
  }

  async function sendFreeMessage(text) {
    const history = state.history.slice();
    const data = await api("/api/chat", {
      message: text,
      history,
      mode: els.mode.value,
      level: els.level.value,
      personality: els.personality.value,
    });
    if (state.view !== "free") return;
    state.history.push({ role: "user", content: text }, { role: "assistant", content: data.reply });
    addMessage("bot", data.reply, { correction: data.correction });
    state.busy = false;
    speak(data.reply, afterBotSpeaks);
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

    addMessage("user", text);
    state.busy = true;
    updateUi();
    setStatus("Thinking…");
    showTyping();
    try {
      if (state.view === "lesson") await sendLessonMessage(text);
      else await sendFreeMessage(text);
    } catch (err) {
      addMessage("bot", "Error: " + err.message, { error: true });
      setStatus("Something went wrong. Check the server window for details.");
    } finally {
      clearTyping();
      state.busy = false;
      updateUi();
      if (!state.speaking && !state.listening && canTalk()) setStatus(idleStatus());
    }
  }

  /* ================= UI ================= */

  function idleStatus() {
    if (state.view === "lesson" && state.lesson?.finished) return "Lesson complete! Choose what to do next.";
    return "Your turn – press the microphone (or Space) to answer.";
  }

  function setStatus(text) {
    els.status.textContent = text;
  }

  function updateUi() {
    const talk = canTalk();
    els.micBtn.classList.toggle("listening", state.listening);
    els.micBtn.disabled = !SpeechRecognition || (!talk && !state.listening);
    els.micBtn.setAttribute("aria-label", state.listening ? "Stop listening" : "Start speaking");
    els.textInput.disabled = !talk;
    if (state.speaking) setStatus("Speaking… press the microphone to interrupt and answer.");
  }

  els.micBtn.addEventListener("click", () => {
    if (state.listening) stopListening();
    else startListening();
  });

  els.textForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = els.textInput.value;
    els.textInput.value = "";
    sendMessage(text);
  });

  els.tabProgram.addEventListener("click", () => {
    if (state.view === "free") showProgram();
    else if (state.view === "lesson") showProgram();
  });
  els.tabFree.addEventListener("click", () => {
    if (state.view !== "free") startFreeTalk();
  });
  els.backBtn.addEventListener("click", showProgram);
  els.continueBtn.addEventListener("click", () => {
    const next = nextLesson();
    if (next) startLesson(next.id);
  });

  els.notesToggle.addEventListener("click", () => {
    const open = els.lessonNotes.hidden;
    els.lessonNotes.hidden = !open;
    els.notesToggle.setAttribute("aria-expanded", String(open));
  });

  els.settingsToggle.addEventListener("click", () => {
    const open = els.settings.hidden;
    els.settings.hidden = !open;
    els.settingsToggle.setAttribute("aria-expanded", String(open));
  });

  els.rate.addEventListener("input", () => {
    els.rateValue.textContent = Number(els.rate.value).toFixed(1);
  });

  for (const key of ["personality", "mode", "level", "recLang", "voice", "rate", "autoSpeak", "handsFree"]) {
    els[key].addEventListener("change", saveSettings);
  }
  for (const key of ["personality", "mode"]) {
    els[key].addEventListener("change", () => { if (state.view === "free") startFreeTalk(); });
  }

  els.resetProgress.addEventListener("click", () => {
    if (!confirm("Reset all program progress?")) return;
    localStorage.removeItem(PROGRESS_KEY);
    renderProgram();
  });

  // Space toggles the microphone when the user is not typing
  document.addEventListener("keydown", (e) => {
    if (e.code !== "Space" || state.view === "program") return;
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || tag === "BUTTON") return;
    e.preventDefault();
    if (!els.micBtn.disabled) els.micBtn.click();
  });

  /* ================= Init ================= */

  const problems = [];
  if (!SpeechRecognition) {
    problems.push("This browser does not support speech recognition. Use Google Chrome or Microsoft Edge – you can still type your answers.");
  }
  if (!synth) problems.push("This browser cannot read text aloud (no speechSynthesis support).");
  if (!window.isSecureContext) problems.push("The microphone only works on https:// or http://localhost.");
  if (problems.length) {
    els.support.textContent = problems.join(" ");
    els.support.hidden = false;
  }

  if (synth) {
    // browser voices load asynchronously in Chrome
    synth.onvoiceschanged = () => { if (currentEngine() === "browser") populateVoices(); };
  }
  populateVoices();
  loadTtsEngines();

  setView("program");
  loadCurriculum();
})();
