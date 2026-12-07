/* SpeakUp: the voice wave. One calm line in its own band just above the mic.
   It is a real frequency display: frequencies run along x on a log scale from 80 Hz to 8 kHz, and each
   frequency's strength lifts the line on y (at most 40 px on wide screens, 28 px on phones).
   - learner speaking: an AnalyserNode on the microphone (fftSize 2048, smoothingTimeConstant 0.8)
   - partner speaking: an AnalyserNode on the <audio> element when the voice is an audio file
     (MediaElementAudioSourceNode); the browser's speechSynthesis gives no audio access, so then a gentle
     voice-shaped spectrum (pitch harmonics plus two formants from the vowel being said) stands in
   - idle: an almost flat line that barely breathes; prefers-reduced-motion: a still line
   Smooth in time: the analyser's own smoothing, then per point an attack of ~60 ms and a release of ~250 ms.
   Smooth in space: neighbouring points are blended and the line is drawn as one curve.
   The canvas is measured only when its box changes (ResizeObserver), never per frame. */
(function () {
  const F_LO = 80, F_HI = 8000;
  const ATTACK = 0.06, RELEASE = 0.25;
  const hexToRgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const bump = (f, c, w) => { const d = Math.log2(f / c) / w; return Math.exp(-d * d); };
  /* formants (F1, F2) per vowel letter; the simulated voice glides between them */
  const VOWELS = { a: [760, 1300], e: [520, 1850], i: [320, 2250], y: [320, 2250], o: [520, 920], u: [340, 880], w: [340, 880] };

  class VoiceWave {
    constructor(canvas) {
      this.c = canvas; this.ctx = canvas.getContext("2d");
      this.mode = "idle"; this._calm = false; this.running = false; this.raf = 0;
      this.day = false;
      this.cols = { partner: hexToRgb("#FFB627"), learner: [91, 227, 194], ink: [180, 194, 213] };
      this.col = this.cols.ink.slice();
      this.sim = { level: 0, letter: "", f1: 550, f2: 1500, pitch: 180 };
      this.an = null; this.anBuf = null; this.media = null; this.ac = null;
      this.energy = 0;
      this.resize = this.resize.bind(this);
      if ("ResizeObserver" in window) { this.ro = new ResizeObserver(this.resize); this.ro.observe(canvas); }
      window.addEventListener("resize", this.resize);
      this.resize();
    }
    /* ---------- set-up ---------- */
    setTheme(day) { this.day = day; this.cols.learner = day ? [18, 150, 120] : [91, 227, 194]; this.cols.ink = day ? [79, 98, 130] : [142, 160, 184]; this.still(); }
    setPartner(hex) { this.cols.partner = hexToRgb(hex); this.still(); }
    setMode(m) { if (m === this.mode) return; this.mode = m; this.still(); }
    /* the simulated voice: loudness 0..1 and the letter being said */
    setLevel(v, letter) { this.sim.level = clamp(v || 0, 0, 1); if (letter != null) this.sim.letter = letter; }
    /* a live analyser (the microphone) */
    attachAnalyser(an) { this.an = an; this.anBuf = an ? new Float32Array(an.frequencyBinCount) : null; }
    detachAnalyser(an) { if (!an || this.an === an) { this.an = null; this.anBuf = null; } }
    /* an <audio> element: routed through an analyser, then on to the speakers */
    attachMedia(el) {
      try {
        if (!this.ac) this.ac = new (window.AudioContext || window.webkitAudioContext)();
        if (this.ac.state === "suspended") this.ac.resume();
        if (!el.__wave) {
          const src = this.ac.createMediaElementSource(el), an = this.ac.createAnalyser();
          an.fftSize = 2048; an.smoothingTimeConstant = 0.8; an.minDecibels = -100; an.maxDecibels = -20;
          src.connect(an); an.connect(this.ac.destination);
          el.__wave = an;
        }
        this.media = el; this.attachAnalyser(el.__wave);
        return el.__wave;
      } catch (e) { return null; }
    }
    detachMedia(el) { if (this.media === el || !el) { this.media = null; this.an = null; this.anBuf = null; } }
    get hasAudio() { return !!this.an && (!this.media || !this.media.paused); }
    set calm(v) { this._calm = v; if (v) { this.stopLoop(); this.still(); } else if (this.running) this.loop(); }
    get calm() { return this._calm; }
    resize() {
      const r = this.c.getBoundingClientRect();
      if (!r.width || !r.height) return;
      this.phone = r.width < 420 || innerWidth < 760;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.w = r.width; this.h = r.height;
      const cw = Math.round(this.w * this.dpr), ch = Math.round(this.h * this.dpr);
      if (this.c.width !== cw) this.c.width = cw;
      if (this.c.height !== ch) this.c.height = ch;
      const n = this.phone ? 40 : 56;
      if (!this.cur || this.cur.length !== n) {
        this.N = n;
        this.cur = new Float32Array(n); this.raw = new Float32Array(n); this.tgt = new Float32Array(n);
        // band edges, log spaced; the centre of each point and its window across the band
        this.fc = new Float32Array(n); this.edge = new Float32Array(n + 1); this.win = new Float32Array(n);
        for (let k = 0; k <= n; k++) this.edge[k] = F_LO * Math.pow(F_HI / F_LO, k / n);
        for (let k = 0; k < n; k++) {
          this.fc[k] = Math.sqrt(this.edge[k] * this.edge[k + 1]);
          const x = (k + 0.5) / n;
          this.win[k] = Math.pow(Math.sin(Math.PI * x), 0.55);
        }
        this.fill = null;
      }
      this.fill = null;
      this.still();
    }
    start() { if (this.running) return; this.running = true; this.last = performance.now(); if (this.calm) this.still(); else this.loop(); }
    loop() {
      if (this.raf) return;
      const tick = t => { if (!this.running || this.calm) { this.raf = 0; return; } this.frame(t); this.raf = requestAnimationFrame(tick); };
      this.raf = requestAnimationFrame(tick);
    }
    stopLoop() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
    stop() { this.running = false; this.stopLoop(); }
    /* calm mode: one still frame per change, a flat line with the state's colour */
    still() { if (this._calm && this.cur) this.frame(performance.now(), true); }

    /* ---------- spectrum ---------- */
    fromAnalyser(dt) {
      const an = this.an, buf = this.anBuf;
      const dbs = this.dbs && this.dbs.length === this.N ? this.dbs : (this.dbs = new Float32Array(this.N));
      let peak = -140;
      an.getFloatFrequencyData(buf);
      const sr = an.context.sampleRate, binHz = sr / an.fftSize, nb = buf.length;
      const raw = this.raw, N = this.N;
      let sum = 0;
      for (let k = 0; k < N; k++) {
        const lo = this.edge[k] / binHz, hi = this.edge[k + 1] / binHz;
        let db;
        if (hi - lo < 1) {
          // narrower than one bin: read between the two nearest bins
          const p = clamp(this.fc[k] / binHz, 0, nb - 2), i = Math.floor(p), f = p - i;
          db = buf[i] * (1 - f) + buf[i + 1] * f;
        } else {
          // wider: average the power of every bin in the band
          let pw = 0, c = 0;
          for (let i = Math.max(0, Math.floor(lo)); i <= Math.min(nb - 1, Math.ceil(hi)); i++) { pw += Math.pow(10, buf[i] / 10); c++; }
          db = 10 * Math.log10(pw / Math.max(1, c) + 1e-12);
        }
        if (!isFinite(db)) db = -140;
        // speech falls off by ~6 dB an octave; tilt it back a little so consonants and formants still show
        db += 3.5 * Math.log2(this.fc[k] / 500);
        dbs[k] = db; if (db > peak) peak = db;
      }
      /* level: a close-up mic, a quiet laptop mic and a TTS file differ by 30 dB, so the scale follows the
         loudest band of the last few seconds (fast up, 6 dB a second down, never below -72 dB so room noise
         stays near the floor). The loudest band sits at about 0.85 of the height, the rest relative to it */
      if (this.ref == null) this.ref = -60;
      this.ref = peak > this.ref ? this.ref + (peak - this.ref) * (1 - Math.exp(-dt / 0.03)) : Math.max(-72, this.ref - 6 * dt);
      const top = this.ref, span = 46;
      for (let k = 0; k < N; k++) {
        const v = clamp((dbs[k] - (top - span)) / (span / 0.92), 0, 1);
        raw[k] = Math.pow(v, 1.7);
        sum += raw[k];
      }
      return sum / N;
    }
    fromSim(t, dt) {
      const s = this.sim, raw = this.raw, N = this.N;
      const goal = VOWELS[s.letter] || [560, 1500];
      const g = 1 - Math.exp(-dt / 0.08);
      s.f1 += (goal[0] - s.f1) * g; s.f2 += (goal[1] - s.f2) * g;
      const pitch = 165 + 30 * Math.sin(t * 1.3) + 12 * Math.sin(t * 3.7);
      const L = s.level;
      for (let k = 0; k < N; k++) {
        const f = this.fc[k];
        let v = 0.85 * bump(f, pitch, 0.32) + 0.55 * bump(f, pitch * 2, 0.3)
          + 0.8 * bump(f, s.f1, 0.34) + 0.6 * bump(f, s.f2, 0.3)
          + 0.3 * bump(f, 2900, 0.32) + 0.14 * bump(f, 5200, 0.55);
        // a slow shimmer so a held vowel is not frozen
        v *= 0.9 + 0.1 * Math.sin(t * 2.1 + k * 0.7);
        raw[k] = clamp(v * L * 0.78, 0, 1);
      }
      return L * 0.5;
    }
    /* ---------- one frame ---------- */
    frame(now, snap) {
      if (!this.cur || !this.w) return;
      const dt = snap ? 1 : clamp((now - (this.last || now)) / 1000, 0.001, 0.05); this.last = now;
      const t = now / 1000, N = this.N, m = this.mode;
      // what the line follows
      let e = 0;
      const live = !snap && this.an && (m === "listen" || (m === "speak" && this.media && !this.media.paused));
      if (live) e = this.fromAnalyser(dt);
      else if (!snap && (m === "speak" || m === "listen")) e = this.fromSim(t, dt);
      else this.raw.fill(0);
      this.energy += (clamp(e * 2.2, 0, 1) - this.energy) * (1 - Math.exp(-dt / 0.05));
      // blend neighbours (1 2 3 2 1)
      const raw = this.raw, tgt = this.tgt;
      for (let k = 0; k < N; k++) {
        const a = raw[Math.max(0, k - 2)], b = raw[Math.max(0, k - 1)], c = raw[k], d = raw[Math.min(N - 1, k + 1)], f = raw[Math.min(N - 1, k + 2)];
        tgt[k] = (a + 2 * b + 3 * c + 2 * d + f) / 9;
      }
      // idle: an almost flat line that breathes very slowly
      const rest = m === "idle" || m === "think" ? 0.035 : 0.02;
      const breath = this.calm || snap ? 0.5 : 0.5 + 0.5 * Math.sin(t * 0.9);
      const up = 1 - Math.exp(-dt / ATTACK), down = 1 - Math.exp(-dt / RELEASE);
      for (let k = 0; k < N; k++) {
        const x = (k + 0.5) / N;
        const floor = rest * (0.55 + 0.45 * breath * (0.6 + 0.4 * Math.sin(x * 5.2 + t * 0.6)));
        const goal = Math.max(tgt[k], floor);
        if (snap) this.cur[k] = goal;
        else this.cur[k] += (goal - this.cur[k]) * (goal > this.cur[k] ? up : down);
      }
      // colour: partner while they speak, mint while you speak, ink at rest; it glides between them
      const want = m === "speak" ? this.cols.partner : m === "listen" ? this.cols.learner : this.cols.ink;
      const cg = snap ? 1 : 1 - Math.exp(-dt / 0.25);
      for (let i = 0; i < 3; i++) this.col[i] += (want[i] - this.col[i]) * cg;
      this.draw(m);
    }
    draw(m) {
      const ctx = this.ctx, W = this.w, H = this.h, d = this.dpr, N = this.N;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const maxH = this.phone ? 28 : 40;
      const base = H - (this.phone ? 3 : 4);
      const pad = 6;
      const xs = i => pad + ((i + 0.5) / N) * (W - pad * 2);
      const ys = i => base - this.cur[i] * this.win[i] * maxH;
      const c = this.col.map(v => v | 0).join(",");
      const quiet = m === "idle" || m === "think" || m === "blocked";
      // one smooth curve through the points, from the baseline at the left end to the baseline at the right
      const curve = () => {
        ctx.beginPath();
        ctx.moveTo(pad, base);
        let px = pad, py = base;
        for (let i = 0; i < N; i++) {
          const x = xs(i), y = ys(i);
          ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
          px = x; py = y;
        }
        ctx.quadraticCurveTo(px, py, (px + W - pad) / 2, (py + base) / 2);
        ctx.lineTo(W - pad, base);
      };
      // a soft body under the line, then the line itself
      if (!quiet) {
        if (!this.fill || this.fillKey !== c) {
          // the gradient is remade only when the colour has moved on, so a few times per change of turn
          this.fill = ctx.createLinearGradient(0, base - maxH, 0, base);
          this.fill.addColorStop(0, `rgba(${c},${this.day ? 0.16 : 0.2})`);
          this.fill.addColorStop(1, `rgba(${c},0)`);
          this.fillKey = c;
        }
        curve(); ctx.closePath();
        ctx.fillStyle = this.fill; ctx.fill();
      }
      curve();
      ctx.lineWidth = 2; ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.strokeStyle = `rgba(${c},${quiet ? (m === "blocked" ? 0.25 : 0.45) : 0.9})`;
      ctx.stroke();
    }
  }
  window.SpeakUpWave = VoiceWave;
})();
