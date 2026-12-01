/*
 * English Practice Bot – frontend
 *
 * Flow:  microphone --(Speech-to-Text, Web Speech API)--> text
 *        text --(POST /api/chat)--> AI model --> reply text (+ correction)
 *        reply text --> shown in the chat  +  read aloud (Text-to-Speech, speechSynthesis)
 */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const els = {
    chat: $("chat"),
    micBtn: $("micBtn"),
    textForm: $("textForm"),
    textInput: $("textInput"),
    live: $("liveTranscript"),
    status: $("status"),
    support: $("support"),
    settings: $("settings"),
    settingsToggle: $("settingsToggle"),
    personality: $("personality"),
    mode: $("mode"),
    level: $("level"),
    recLang: $("recLang"),
    voice: $("voice"),
    rate: $("rate"),
    rateValue: $("rateValue"),
    autoSpeak: $("autoSpeak"),
    handsFree: $("handsFree"),
    newChat: $("newChat"),
  };

  const SETTINGS_KEY = "epb-settings";
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;

  const state = {
    history: [],        // [{role: "user"|"assistant", content}]
    busy: false,        // waiting for the AI
    listening: false,
    speaking: false,
    recognition: null,
  };

  /* ---------------- Settings ---------------- */

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
      for (const key of ["personality", "mode", "level", "recLang", "rate"]) {
        if (saved[key] != null) els[key].value = saved[key];
      }
      if (saved.autoSpeak != null) els.autoSpeak.checked = saved.autoSpeak;
      if (saved.handsFree != null) els.handsFree.checked = saved.handsFree;
      return saved;
    } catch {
      return {};
    }
  }

  function saveSettings() {
    const data = {
      personality: els.personality.value,
      mode: els.mode.value,
      level: els.level.value,
      recLang: els.recLang.value,
      rate: els.rate.value,
      voice: els.voice.value,
      autoSpeak: els.autoSpeak.checked,
      handsFree: els.handsFree.checked,
    };
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(data));
  }

  const savedSettings = loadSettings();
  els.rateValue.textContent = Number(els.rate.value).toFixed(1);

  /* ---------------- Text-to-Speech ---------------- */

  function populateVoices() {
    if (!synth) return;
    const voices = synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
    if (!voices.length) {
      if (!els.voice.options.length) els.voice.add(new Option("Browser default", ""));
      return;
    }
    const previous = els.voice.value || savedSettings.voice;
    els.voice.innerHTML = "";
    for (const v of voices) {
      const opt = document.createElement("option");
      opt.value = v.name;
      opt.textContent = `${v.name} (${v.lang})`;
      els.voice.appendChild(opt);
    }
    const preferred =
      voices.find((v) => v.name === previous) ||
      voices.find((v) => /natural|neural|google us english|aria|jenny/i.test(v.name)) ||
      voices.find((v) => v.lang === "en-US") ||
      voices[0];
    els.voice.value = preferred.name;
  }

  function speak(text, onDone) {
    if (!synth || !els.autoSpeak.checked || !text) {
      onDone && onDone();
      return;
    }
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const voice = synth.getVoices().find((v) => v.name === els.voice.value);
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang;
    } else {
      utter.lang = "en-US";
    }
    utter.rate = Number(els.rate.value);
    const finish = () => {
      state.speaking = false;
      updateUi();
      if (!state.listening && !state.busy) setStatus("Your turn – press the microphone to answer.");
      onDone && onDone();
    };
    utter.onend = finish;
    utter.onerror = finish;
    state.speaking = true;
    updateUi();
    synth.speak(utter);
  }

  function stopSpeaking() {
    if (synth) synth.cancel();
    state.speaking = false;
  }

  /* ---------------- Speech-to-Text ---------------- */

  function startListening() {
    if (!SpeechRecognition || state.listening || state.busy) return;
    stopSpeaking(); // never listen while the bot talks (prevents echo)

    const rec = new SpeechRecognition();
    rec.lang = els.recLang.value;
    rec.continuous = false;      // stop automatically after the user pauses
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

    rec.onerror = (event) => {
      errorCode = event.error;
    };

    rec.onend = () => {
      state.listening = false;
      state.recognition = null;
      const text = finalText.trim() || els.live.textContent.trim();
      els.live.textContent = "";
      updateUi();

      if (text) {
        sendMessage(text);
      } else if (errorCode) {
        setStatus(recognitionErrorMessage(errorCode));
      } else {
        setStatus("I didn't catch anything. Press the microphone and try again.");
      }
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

  function recognitionErrorMessage(code) {
    switch (code) {
      case "not-allowed":
      case "service-not-allowed":
        return "Microphone access was blocked. Allow the microphone in your browser's site settings.";
      case "no-speech":
        return "No speech detected. Press the microphone and try again.";
      case "audio-capture":
        return "No microphone was found. Check that one is connected.";
      case "network":
        return "Speech recognition needs an internet connection (the browser uses an online service).";
      case "aborted":
        return "Listening stopped.";
      default:
        return "Speech recognition error: " + code;
    }
  }

  /* ---------------- Chat ---------------- */

  function addMessage(role, text, { correction = "", error = false } = {}) {
    const wrap = document.createElement("div");
    wrap.className = `msg ${role === "user" ? "user" : "bot"}${error ? " error" : ""}`;

    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = text;
    wrap.appendChild(bubble);

    if (correction) {
      const fix = document.createElement("div");
      fix.className = "correction";
      const title = document.createElement("strong");
      title.textContent = "Correction";
      fix.appendChild(title);
      fix.appendChild(document.createTextNode(correction));
      wrap.appendChild(fix);
    }

    if (role !== "user" && !error && synth) {
      const meta = document.createElement("div");
      meta.className = "meta";
      const replay = document.createElement("button");
      replay.type = "button";
      replay.textContent = "▶ Listen again";
      replay.addEventListener("click", () => {
        const wasOn = els.autoSpeak.checked;
        els.autoSpeak.checked = true; // replay even if auto-read is off
        speak(text);
        els.autoSpeak.checked = wasOn;
      });
      meta.appendChild(replay);
      wrap.appendChild(meta);
    }

    els.chat.appendChild(wrap);
    els.chat.scrollTop = els.chat.scrollHeight;
    return wrap;
  }

  async function sendMessage(text) {
    text = text.trim();
    if (!text || state.busy) return;

    addMessage("user", text);
    state.busy = true;
    updateUi();
    setStatus("Thinking…");
    const typing = addMessage("bot", "…");
    typing.classList.add("typing");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: state.history,
          mode: els.mode.value,
          level: els.level.value,
          personality: els.personality.value,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Server error (${res.status})`);

      typing.remove();
      state.history.push({ role: "user", content: text });
      state.history.push({ role: "assistant", content: data.reply });
      addMessage("bot", data.reply, { correction: data.correction });
      state.busy = false;
      updateUi();
      setStatus("Your turn – press the microphone to answer.");

      speak(data.reply, () => {
        if (els.handsFree.checked) startListening();
      });
    } catch (err) {
      typing.remove();
      addMessage("bot", "Error: " + (typeof err.message === "string" ? err.message : String(err)), { error: true });
      state.busy = false;
      updateUi();
      setStatus("Something went wrong. Check the server window for details.");
    }
  }

  async function startConversation({ speakGreeting = false } = {}) {
    stopListening();
    stopSpeaking();
    state.history = [];
    els.chat.innerHTML = "";
    try {
      const res = await fetch("/api/greeting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: els.mode.value, personality: els.personality.value }),
      });
      const data = await res.json();
      state.history.push({ role: "assistant", content: data.reply });
      addMessage("bot", data.reply);
      // Browsers only allow speech after a user gesture, so the very first greeting is not spoken.
      if (speakGreeting) speak(data.reply, () => els.handsFree.checked && startListening());
    } catch {
      addMessage("bot", "Cannot reach the server. Is it running?", { error: true });
    }
  }

  /* ---------------- UI ---------------- */

  function setStatus(text) {
    els.status.textContent = text;
  }

  function updateUi() {
    els.micBtn.classList.toggle("listening", state.listening);
    els.micBtn.disabled = !SpeechRecognition || state.busy;
    els.micBtn.setAttribute("aria-label", state.listening ? "Stop listening" : "Start speaking");
    els.textInput.disabled = state.busy;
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
    els[key].addEventListener("change", () => startConversation({ speakGreeting: true }));
  }
  els.newChat.addEventListener("click", () => startConversation({ speakGreeting: true }));

  // Space bar toggles the microphone when not typing
  document.addEventListener("keydown", (e) => {
    if (e.code === "Space" && document.activeElement === document.body) {
      e.preventDefault();
      els.micBtn.click();
    }
  });

  /* ---------------- Init ---------------- */

  const problems = [];
  if (!SpeechRecognition) {
    problems.push("This browser does not support speech recognition. Use Google Chrome or Microsoft Edge – you can still type your messages.");
  }
  if (!synth) problems.push("This browser cannot read text aloud (no speechSynthesis support).");
  if (!window.isSecureContext) {
    problems.push("The microphone only works on https:// or http://localhost.");
  }
  if (problems.length) {
    els.support.textContent = problems.join(" ");
    els.support.hidden = false;
  }

  if (synth) {
    populateVoices();
    synth.onvoiceschanged = populateVoices; // voices load asynchronously in Chrome
  }

  updateUi();
  startConversation();
})();
