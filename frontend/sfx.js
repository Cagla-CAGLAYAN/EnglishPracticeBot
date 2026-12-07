/* SpeakUp: the sound kit.
   Most effects are Kenney CC0 samples (assets/sounds/*.m4a, fetched and decoded once after the first tap).
   Until they are decoded, and for the two sounds Kenney has no match for (the incoming call, the whoosh
   of the goal card), a small Web Audio synth plays instead. Each sound has one meaning. Nothing plays
   while the mic is open or a partner is speaking, so effects never leak into a recording. */
(function () {
  let ctx = null, master = null;
  const buffers = {};
  const SOUNDS = ["tap", "tick", "mic-open", "mic-close", "clean", "fixes", "fold", "whoosh", "polished", "keyword", "pop", "unlock", "error", "fanfare", "lesson", "bong"];
  const S = {
    on: true,
    guard: () => false, // set by the app: returns true while the mic or TTS is busy
    unlock() {
      if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = 0.55;
        const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
        loadSamples();
      } catch (e) { ctx = null; }
    },
    get ready() { return !!ctx && S.on && !S.guard(); }
  };
  function loadSamples() {
    SOUNDS.forEach(name => {
      fetch(`assets/sounds/${name}.m4a`).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no)))
        .then(buf => { buffers[name] = buf; }).catch(() => {});
    });
  }
  /* plays a sample; returns false when it is not decoded yet, so the caller can synthesise */
  function sample(name, start, { vol = 1, rate = 1 } = {}) {
    const buf = buffers[name]; if (!buf) return false;
    const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = vol;
    s.connect(g); g.connect(master); s.start(start);
    return true;
  }
  function tone(freq, start, dur, { type = "sine", vol = 0.4, attack = 0.006, slideTo = null, release = null } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, start);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + (release || dur));
    o.connect(g); g.connect(master); o.start(start); o.stop(start + (release || dur) + 0.05);
  }
  function noise(start, dur, vol = 0.2, hp = 2000) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = hp;
    const g = ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(master); src.start(start);
  }
  const semis = n => Math.pow(2, n / 12);
  const play = (fn, force) => { if (!ctx || !S.on) return; if (!force && S.guard()) return; fn(ctx.currentTime + 0.005); };

  S.tap = () => play(t => sample("tap", t, { vol: 0.5 }) || tone(1400, t, 0.04, { type: "triangle", vol: 0.12 }));
  S.tick = (step = 0) => play(t => sample("tick", t, { vol: 0.55, rate: 1 + Math.min(step, 12) * 0.04 }) || tone(1800 + step * 40, t, 0.03, { type: "triangle", vol: 0.08 }));
  S.micOpen = () => play(t => sample("mic-open", t, { vol: 0.7 }) || tone(520, t, 0.12, { slideTo: 880, vol: 0.28 }), true);
  S.micClose = () => play(t => sample("mic-close", t, { vol: 0.7 }) || tone(820, t, 0.12, { slideTo: 480, vol: 0.24 }), true);
  S.clean = step => play(t => { const k = Math.min(step || 1, 6); if (!sample("clean", t, { rate: 1 + (k - 1) * 0.06 })) { const m = semis(k * 2); tone(784 * m, t, 0.16, { vol: 0.32, type: "triangle" }); tone(1175 * m, t + 0.09, 0.3, { vol: 0.3, type: "triangle" }); } });
  S.fixes = () => play(t => sample("fixes", t, { vol: 0.8 }) || (tone(392, t, 0.22, { type: "triangle", vol: 0.32, release: 0.26 }), tone(330, t + 0.07, 0.24, { type: "sine", vol: 0.2 })));
  /* one fold of a word into its fix; k rises through Apply all */
  S.apply = (k = 0) => play(t => sample("fold", t, { vol: 0.9, rate: semis(k * 2) }) || (noise(t, 0.03, 0.18, 3500), tone(1760 * semis(k * 2), t, 0.05, { type: "square", vol: 0.05 })));
  S.applyAll = () => play(t => sample("whoosh", t, { vol: 0.35, rate: 1.4 }) || [0, 4, 7].forEach((s, i) => tone(660 * semis(s), t + i * 0.09, 0.22, { type: "triangle", vol: 0.26 })));
  S.polished = () => play(t => sample("polished", t) || [0, 4, 7, 12].forEach((s, i) => tone(660 * semis(s), t + i * 0.07, 0.2, { type: "triangle", vol: 0.24 })));
  S.keyword = (k = 0) => play(t => sample("keyword", t, { vol: 0.75, rate: semis(Math.min(k, 6) * 2) }) || [0, 7, 12].forEach((s, i) => tone(1568 * semis(s), t + i * 0.045, 0.12, { vol: 0.14 })));
  S.whoosh = () => play(t => noise(t, 0.22, 0.06, 900));
  S.pop = () => play(t => sample("pop", t, { vol: 0.7 }) || tone(300, t, 0.09, { slideTo: 900, vol: 0.22 }));
  S.unlock = () => play(t => sample("unlock", t, { vol: 0.8 }) || (noise(t, 0.05, 0.12, 2500), tone(523, t + 0.05, 0.14, { type: "triangle", vol: 0.25 }), tone(784, t + 0.15, 0.28, { type: "triangle", vol: 0.25 })));
  S.error = () => play(t => sample("error", t, { vol: 0.7 }) || tone(240, t, 0.18, { type: "sine", vol: 0.26, slideTo: 180 }), true);
  S.fanfare = () => play(t => {
    if (sample("fanfare", t, { vol: 0.9 })) return;
    [[0, 0], [4, 0.12], [7, 0.24], [12, 0.36]].forEach(([s, d]) => tone(523 * semis(s), t + d, 0.24, { type: "triangle", vol: 0.28 }));
    [0, 4, 7, 12].forEach(s => tone(523 * semis(s), t + 0.52, 0.9, { type: "triangle", vol: 0.13, release: 1.0 }));
  });
  /* the lesson ticks over on the row of lessons at the finish */
  S.lesson = () => play(t => sample("lesson", t, { vol: 0.8 }) || [0, 5, 9].forEach((s, i) => tone(587 * semis(s), t + i * 0.1, 0.3, { type: "triangle", vol: 0.22 })));
  S.bong = () => play(t => sample("bong", t, { vol: 0.6 }) || tone(660, t, 0.2, { type: "sine", vol: 0.2 }));
  S.ring = () => play(t => { [0, 0.18].forEach(d => { tone(880, t + d, 0.12, { vol: 0.16 }); tone(1100, t + d + 0.06, 0.1, { vol: 0.12 }); }); }, true);
  S.vibrate = (pattern) => { try { if (S.vibe && navigator.vibrate) navigator.vibrate(pattern); } catch (e) {} };
  window.SpeakUpSfx = S;
})();
