/* SpeakUp, part 5: start-up. Colours, motion and sound from Settings, then the voices, the lessons
   and the server's options (desktop app, password gate, speech recognition). */
"use strict";
(function boot() {
  SFX.on = S.sfx; SFX.vibe = S.vibe;
  applyTheme(themePref());
  applyMotion(); applyTr(); syncMute();
  matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", applyMotion);
  if (synth) synth.onvoiceschanged = () => { buildVoicePick(); if ($("#settings").open) buildSettings(); };
  buildVoicePick();
  go("home", { instant: true });
  loadTtsEngines();
  loadCurriculum();
  // the first tap anywhere wakes the sound kit
  addEventListener("pointerdown", () => SFX.unlock(), { once: true, capture: true });
  addEventListener("keydown", () => SFX.unlock(), { once: true, capture: true });
  window.onOptions = () => {
    if (S.screen !== "talk" || !T) return;
    const typeOnly = !S.sttOk;
    $("#typeForm").hidden = !typeOnly; $("#dockRow").hidden = typeOnly;
    if (!typeOnly && $("#mic").dataset.state === "off") setMic("idle");
  };
  api("/api/options").then(o => {
    applyOptions(o);
    if (o.desktop) startUpdates(o.version);
    if (o.desktop && !o.ai) {
      // first start of the desktop app: nothing works without a key, so ask for it straight away
      $("#keyNote").textContent = "Add your key to start.";
      openSettings();
      $("#groqKey").focus();
    } else if (o.desktop) $("#keyNote").textContent = "A key is saved. Paste a new one to replace it.";
  }).catch(() => { /* the path shows its own error */ });
})();
