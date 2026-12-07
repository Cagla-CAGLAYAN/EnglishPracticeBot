/* SpeakUp: the three partners as layered SVG rigs, driven by GSAP.
   Each partner has a body that sways and leans, a head with brows, eyes and mouth shapes, and two
   real arms (upper arm, forearm, hand) placed by a small two-bone IK solver. Poses are hand targets,
   so a pose change is a hand travelling along a path, not a sprite swap.
   Mouth: loudness (rest, small, mid, wide) plus "oo" and "ee" from the vowels of the word.
   Every moving part turns or scales round a fixed point written in the rig's own 200x224 coordinates
   (svgOrigin), never round a box measured at run time: a measured box is empty while a screen is hidden
   (Safari), and the eyes would then blink towards the corner of the drawing. Mouth shapes, eyes and brows
   all live inside the head group, so they move with the head and cannot slide off the face. */
(function () {
  const PERSONAS = {
    emma: {
      name: "Emma", role: "teacher", color: "#FFB627", lip: "#C98500", ink: "#2A1A00",
      skin: "#F2C3A0", shade: "#DDA07C", hair: "#7B3416", shirt: "#FFB627", shirt2: "#D98C00",
      energy: 1, line: "warm"
    },
    jake: {
      name: "Jake", role: "friend", color: "#3AA8F5", lip: "#1D74B8", ink: "#03192C",
      skin: "#8A5536", shade: "#6B3D22", hair: "#1E1714", shirt: "#3AA8F5", shirt2: "#1D74B8",
      energy: 1.45, line: "loud"
    },
    sarah: {
      name: "Sarah", role: "interviewer", color: "#F0628A", lip: "#B23A5E", ink: "#2E0716",
      skin: "#C98C66", shade: "#A96E4C", hair: "#2A1C24", shirt: "#F0628A", shirt2: "#B23A5E",
      energy: 0.55, line: "calm"
    }
  };

  const MOUTH_INK = "#5A1C24";
  function mouths() {
    return `
    <g class="m" data-m="rest"><path d="M89 112 Q100 120 111 112" stroke="${MOUTH_INK}" stroke-width="3.6" fill="none" stroke-linecap="round"/></g>
    <g class="m" data-m="smile" visibility="hidden"><path d="M85 108 Q100 110 115 108 Q113 126 100 126 Q87 126 85 108 Z" fill="${MOUTH_INK}"/><path d="M88.5 109.4 L111.5 109.4 L110.4 114 L89.6 114 Z" fill="#fff"/><ellipse cx="100" cy="121.5" rx="6" ry="2.6" fill="#E26B74"/></g>
    <g class="m" data-m="small" visibility="hidden"><ellipse cx="100" cy="114" rx="5.6" ry="3.4" fill="${MOUTH_INK}"/></g>
    <g class="m" data-m="mid" visibility="hidden"><ellipse cx="100" cy="115" rx="7.6" ry="6.2" fill="${MOUTH_INK}"/><ellipse cx="100" cy="118.6" rx="4.6" ry="2.2" fill="#E26B74"/></g>
    <g class="m" data-m="wide" visibility="hidden"><ellipse cx="100" cy="116" rx="9.8" ry="9.4" fill="${MOUTH_INK}"/><path d="M92 108.6 Q100 107 108 108.6 L107 111.6 L93 111.6 Z" fill="#fff"/><ellipse cx="100" cy="121" rx="5.6" ry="2.8" fill="#E26B74"/></g>
    <g class="m" data-m="oo" visibility="hidden"><ellipse cx="100" cy="115" rx="4.4" ry="5.4" fill="${MOUTH_INK}"/></g>
    <g class="m" data-m="ee" visibility="hidden"><path d="M87 111 Q100 108.5 113 111 Q111 120 100 120 Q89 120 87 111 Z" fill="${MOUTH_INK}"/><path d="M89 111.2 L111 111.2 L110 114 L90 114 Z" fill="#fff"/></g>
    <g class="m" data-m="mm" visibility="hidden"><path d="M92 114 L108 114" stroke="${MOUTH_INK}" stroke-width="3.6" stroke-linecap="round"/></g>
    <g class="m" data-m="worry" visibility="hidden"><path d="M89 118 Q94 112 100 115 Q106 118 111 113" stroke="${MOUTH_INK}" stroke-width="3.6" fill="none" stroke-linecap="round"/></g>
    <g class="m" data-m="o" visibility="hidden"><ellipse cx="100" cy="116" rx="6.4" ry="7.6" fill="${MOUTH_INK}"/><ellipse cx="100" cy="120" rx="3.6" ry="2" fill="#E26B74"/></g>`;
  }

  function eyes(p) {
    return `
    <g class="a-eyes">
      <g class="a-eye" data-side="l"><g class="a-lid"><ellipse cx="80" cy="87" rx="5.6" ry="7.2" fill="#1B1414"/><circle cx="82" cy="84" r="1.9" fill="#fff"/></g></g>
      <g class="a-eye" data-side="r"><g class="a-lid"><ellipse cx="120" cy="87" rx="5.6" ry="7.2" fill="#1B1414"/><circle cx="122" cy="84" r="1.9" fill="#fff"/></g></g>
    </g>
    <path class="a-brow" data-side="l" d="M70 71 Q80 65 90 70" stroke="${p.hair}" stroke-width="${p.name === "Jake" ? 5.6 : 4.4}" fill="none" stroke-linecap="round"/>
    <path class="a-brow" data-side="r" d="M110 70 Q120 65 130 71" stroke="${p.hair}" stroke-width="${p.name === "Jake" ? 5.6 : 4.4}" fill="none" stroke-linecap="round"/>`;
  }

  function hairBack(key, p) {
    if (key === "emma") return `<circle cx="100" cy="22" r="18" fill="${p.hair}"/><rect x="88" y="34" width="24" height="7" rx="3.5" fill="${p.color}"/>`;
    if (key === "sarah") return `<path d="M40 132 L40 82 C40 44 68 24 100 24 C132 24 160 44 160 82 L160 132 Q150 140 138 133 L62 133 Q50 140 40 132 Z" fill="${p.hair}"/>`;
    return "";
  }
  function hairFront(key, p) {
    if (key === "emma") return `<path d="M47 86 C43 46 70 28 100 28 C130 28 157 46 153 86 C147 66 132 54 110 52 C100 62 82 68 58 68 C53 72 49 78 47 86 Z" fill="${p.hair}"/>`;
    if (key === "jake") return `<g fill="${p.hair}"><circle cx="58" cy="56" r="16"/><circle cx="74" cy="40" r="18"/><circle cx="96" cy="32" r="19"/><circle cx="118" cy="34" r="18"/><circle cx="138" cy="46" r="17"/><circle cx="149" cy="64" r="12"/><circle cx="51" cy="72" r="11"/><circle cx="84" cy="50" r="14"/><circle cx="112" cy="50" r="14"/></g>`;
    return `<path d="M49 80 C51 46 76 31 104 31 C128 31 149 43 153 72 C138 57 118 51 96 55 C82 59 64 67 49 80 Z" fill="${p.hair}"/>`;
  }
  function face(key, p) {
    const extra = key === "emma"
      ? `<g class="a-glasses" fill="none" stroke="#3A2A22" stroke-width="2.8"><rect x="66" y="76" width="28" height="22" rx="10"/><rect x="106" y="76" width="28" height="22" rx="10"/><path d="M94 86 Q100 81 106 86"/></g>`
      : "";
    const ears = `<circle cx="48" cy="92" r="10" fill="${p.skin}"/><circle cx="152" cy="92" r="10" fill="${p.skin}"/>`
      + (key === "emma" ? `<circle cx="48" cy="104" r="3.6" fill="${p.color}"/><circle cx="152" cy="104" r="3.6" fill="${p.color}"/>` : "")
      + (key === "sarah" ? `<circle cx="48" cy="104" r="3.2" fill="#F4F0EA"/><circle cx="152" cy="104" r="3.2" fill="#F4F0EA"/>` : "");
    return `${ears}<ellipse cx="100" cy="88" rx="52" ry="55" fill="${p.skin}"/>
      <ellipse class="a-cheek" cx="70" cy="104" rx="8" ry="5" fill="#F07C6A" opacity=".32"/>
      <ellipse class="a-cheek" cx="130" cy="104" rx="8" ry="5" fill="#F07C6A" opacity=".32"/>
      <path d="M100 92 Q95.5 100.5 101.5 102.5" stroke="${p.shade}" stroke-width="3" fill="none" stroke-linecap="round"/>
      ${extra}`;
  }
  function torso(key, p) {
    let detail = "";
    if (key === "emma") detail = `<path d="M74 152 Q100 174 126 152" stroke="${p.shirt2}" stroke-width="7" fill="none" stroke-linecap="round"/><g fill="${p.shirt2}" opacity=".55"><circle cx="76" cy="200" r="3"/><circle cx="124" cy="200" r="3"/><circle cx="100" cy="210" r="3"/></g>`;
    if (key === "jake") detail = `<path d="M60 160 Q100 192 140 160" stroke="${p.shirt2}" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M90 172 L88 200 M110 172 L112 200" stroke="#EAF4FC" stroke-width="3" stroke-linecap="round"/><circle cx="88" cy="202" r="3" fill="#EAF4FC"/><circle cx="112" cy="202" r="3" fill="#EAF4FC"/>`;
    if (key === "sarah") detail = `<path d="M82 150 L100 182 L118 150 Z" fill="#F6F2EE"/><path d="M80 150 L100 186 L86 222 M120 150 L100 186 L114 222" stroke="${p.shirt2}" stroke-width="4" fill="none" stroke-linejoin="round"/>`;
    return `<path class="a-torso" d="M19 262 L22 224 C26 178 58 150 100 150 C142 150 174 178 178 224 L181 262 Z" fill="${p.shirt}"/>${detail}`;
  }

  /* Hands: drawn with the wrist at 0,0 and the fingers pointing up (-y) at rotation 0.
     Each shape is drawn twice: once fattened in the shade colour (its outline), once in skin, so the
     fingers read as fingers at any size. Detail strokes (knuckles) go on top. */
  const HANDS = {
    open: { s: `<rect x="-12" y="-25" width="24" height="26" rx="10"/><rect x="-11.6" y="-41" width="5.8" height="21" rx="2.9"/><rect x="-5.4" y="-45" width="5.8" height="24" rx="2.9"/><rect x="0.8" y="-44" width="5.8" height="23" rx="2.9"/><rect x="6.6" y="-38.5" width="5.4" height="18" rx="2.7"/><rect x="-25" y="-19" width="15" height="6.6" rx="3.3" transform="rotate(-38 -12 -15)"/>` },
    // the index finger sits on the thumb side of the fist, and the pose always holds it sideways
    point: { s: `<rect x="-12" y="-23" width="24" height="24" rx="9"/><rect x="-12" y="-46" width="7.4" height="28" rx="3.7"/><rect x="-19" y="-14" width="15" height="6.6" rx="3.3" transform="rotate(-24 -11 -11)"/>`, d: `<path d="M-3 -17 H9 M-3 -11.5 H9 M-3 -6 H9"/>` },
    // a hand seen edge-on (clapping), thumb on the outer side: sideL for the left hand, sideR for the right
    sideL: { s: `<rect x="-7" y="-41" width="14" height="41" rx="7"/><rect x="-13" y="-27" width="8" height="18" rx="4" transform="rotate(-14 -9 -10)"/>` },
    sideR: { s: `<rect x="-7" y="-41" width="14" height="41" rx="7"/><rect x="5" y="-27" width="8" height="18" rx="4" transform="rotate(14 9 -10)"/>` },
    fist: { s: `<rect x="-12.5" y="-26" width="25" height="26" rx="10"/><rect x="-18" y="-17" width="14" height="7" rx="3.5" transform="rotate(-20 -11 -13)"/>`, d: `<path d="M-6 -21 V-14 M0 -22 V-14 M6 -21 V-14"/>` },
    thumb: { s: `<rect x="-12" y="-23" width="24" height="23" rx="9"/><rect x="-10" y="-42" width="8" height="24" rx="4"/>`, d: `<path d="M-5 -16 H9 M-5 -10.5 H9 M-5 -5 H9"/>` },
    cup: { s: `<path d="M-12 0 C-15 -14 -13 -32 -4 -39 C3 -44 11 -39 12 -32 C7 -34 1 -32 0 -26 C-1 -19 3 -13 12 -11 L12 0 Z"/><rect x="-24" y="-16" width="14" height="6.6" rx="3.3" transform="rotate(-30 -13 -12)"/>` }
  };
  // the cup mirrored, for the right hand held behind the right ear with its hollow towards the face
  // (seen from the front, its thumb is hidden behind the ear)
  HANDS.cupR = { s: `<path transform="scale(-1 1)" d="M-12 0 C-15 -14 -13 -32 -4 -39 C3 -44 11 -39 12 -32 C7 -34 1 -32 0 -26 C-1 -19 3 -13 12 -11 L12 0 Z"/>` };
  function handShapes(p) {
    return Object.entries(HANDS).map(([k, h], i) => `<g class="hs" data-h="${k}"${i ? ' visibility="hidden"' : ""}>
      <g fill="${p.shade}" stroke="${p.shade}" stroke-width="3.4" stroke-linejoin="round">${h.s}</g>
      <g fill="${p.skin}">${h.s}</g>${h.d ? `<g stroke="${p.shade}" stroke-width="1.8" stroke-linecap="round" fill="none">${h.d}</g>` : ""}</g>`).join("");
  }
  /* an arm is one sleeve path (shoulder, elbow, wrist) with an outline, a cuff and a hand; solve() writes it */
  function arm(side, p) {
    return `<g class="a-arm" data-side="${side}">
      <path class="a-slo" stroke="${p.shirt2}" stroke-width="22" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path class="a-sl" stroke="${p.shirt}" stroke-width="16.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path class="a-cuff" stroke="${p.shirt2}" stroke-width="17" fill="none" stroke-linecap="butt"/>
      <g class="a-hw"><g transform="scale(1.32)">${handShapes(p)}</g></g></g>`;
  }
  function pad(key) {
    if (key !== "sarah") return "";
    return `<g class="a-pad" opacity="0"><rect x="118" y="168" width="44" height="54" rx="6" fill="#FBFAF7" stroke="#D9D2CB" stroke-width="2"/><path d="M126 184 L154 184 M126 194 L150 194 M126 204 L146 204" stroke="#9AA6B5" stroke-width="2.4" stroke-linecap="round"/></g>`;
  }

  let uid = 0;
  function svg(key, opts = {}) {
    const p = PERSONAS[key];
    const vb = opts.mini ? "28 6 144 144" : opts.crop ? "16 0 168 186" : "0 0 200 224";
    const title = opts.decorative ? "" : `<title>${p.name}, your ${p.role}</title>`;
    const id = "aclip" + (++uid);
    const arms = opts.mini ? "" : arm("l", p) + arm("r", p);
    // the figure fades out towards the bottom edge of its own view; the mask is in drawing units, so it
    // scales with the figure and leaves room above and beside it for raised hands and jumps
    const cut = opts.mini ? 150 : opts.crop ? 186 : 224, fade = opts.mini ? 0 : opts.crop ? 30 : 34;
    const defs = fade
      ? `<linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="0" y1="${cut - fade}" x2="0" y2="${cut}"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <mask id="${id}" maskUnits="userSpaceOnUse" x="-120" y="-120" width="440" height="${cut + 120}"><rect x="-120" y="-120" width="440" height="${cut + 120}" fill="url(#${id}g)"/></mask>`
      : `<clipPath id="${id}"><rect x="-90" y="-90" width="380" height="${cut + 90}"/></clipPath>`;
    return `<svg class="actor${opts.mini ? " actor--mini" : ""}" data-who="${key}" viewBox="${vb}" ${opts.decorative ? 'aria-hidden="true" focusable="false"' : 'role="img"'}>${title}
      <defs>${defs}</defs>
      <g ${fade ? "mask" : "clip-path"}="url(#${id})"><g class="a-lean"><g class="a-sway">
        <g class="a-body">${torso(key, p)}<rect x="88" y="128" width="24" height="28" rx="10" fill="${p.shade}"/></g>
        <g class="a-head">${hairBack(key, p)}${face(key, p)}${hairFront(key, p)}${eyes(p)}<g class="a-mouth">${mouths()}</g></g>
        ${pad(key)}${arms}
      </g></g></g>
    </svg>`;
  }

  const VOWEL_SHAPE = { o: "oo", u: "oo", w: "oo", e: "ee", i: "ee", y: "ee", a: "wide" };
  const UP = 40, FORE = 38, SH = { l: [62, 170], r: [138, 170] };
  /* Hand targets (the wrist) in the 200x224 rig. rot: absolute hand angle (0 = fingers up), null = follow
     the forearm. bend: which way the elbow points (+1 or -1). Rest hands hang below the cut at y 224. */
  const REST = { l: { x: 48, y: 252, rot: null, bend: -1, h: "open" }, r: { x: 152, y: 252, rot: null, bend: 1, h: "open" } };
  const POSES = {
    wave:    { r: { x: 174, y: 106, rot: 14, bend: 1, h: "open" } },
    // a hand cupped behind the ear, its hollow towards the face
    listen:  { r: { x: 177, y: 142, rot: -10, bend: 1, h: "cupR" } },
    // chin resting on a loose fist, elbow down and out
    think:   { l: { x: 90, y: 174, rot: 8, bend: 1, h: "fist" } },
    good:    { r: { x: 162, y: 150, rot: -8, bend: 1, h: "thumb" } },
    // both arms up in a wide V, hands tilted out, clear of the face
    cheer:   { l: { x: 20, y: 112, rot: -32, bend: -1, h: "open" }, r: { x: 180, y: 112, rot: 32, bend: 1, h: "open" } },
    // pointing sideways at the learner's sentence, index finger level, never upright
    fix:     { r: { x: 164, y: 150, rot: 72, bend: 1, h: "point" } },
    // "hmm, let me see": a loose fist under the chin on the other side (raised palms would read as "stop")
    worried: { r: { x: 112, y: 178, rot: -6, bend: -1, h: "fist" } },
    present: { l: { x: 48, y: 186, rot: -52, bend: -1, h: "open" } },
    present2:{ r: { x: 152, y: 182, rot: 48, bend: 1, h: "open" } }
  };

  class Actor {
    constructor(root, key, opts = {}) {
      this.key = key; this.p = PERSONAS[key];
      this.calm = !!opts.calm;
      root.innerHTML = svg(key, opts);
      this.el = root.querySelector("svg");
      const q = s => this.el.querySelector(s);
      this.head = q(".a-head"); this.body = q(".a-body"); this.eyes = q(".a-eyes");
      this.lean_ = q(".a-lean"); this.sway = q(".a-sway");
      this.eyeEls = [...this.el.querySelectorAll(".a-eye")];
      this.brows = [...this.el.querySelectorAll(".a-brow")];
      this.mouthEls = {};
      this.el.querySelectorAll(".m").forEach(m => this.mouthEls[m.dataset.m] = m);
      this.pad = q(".a-pad");
      this.mouth = "rest";
      this.state = "idle";
      this.arms = {};
      this.el.querySelectorAll(".a-arm").forEach(a => {
        const side = a.dataset.side;
        this.arms[side] = {
          el: a, slo: a.querySelector(".a-slo"), sl: a.querySelector(".a-sl"), cuff: a.querySelector(".a-cuff"), hw: a.querySelector(".a-hw"),
          shapes: Object.fromEntries([...a.querySelectorAll(".hs")].map(h => [h.dataset.h, h])),
          sx: SH[side][0], sy: SH[side][1], ...REST[side], shape: "open"
        };
        this.solve(side);
      });
      gsap.set(this.head, { svgOrigin: "100 140" });
      gsap.set([this.body], { svgOrigin: "100 224" });
      gsap.set([this.lean_, this.sway], { svgOrigin: "100 230" });
      this.el.dataset.state = "idle";
      // fixed pivots in drawing units: eye centres and brow middles
      this.lids = [...this.el.querySelectorAll(".a-lid")];
      this.lids.forEach((l, i) => gsap.set(l, { svgOrigin: i ? "120 87" : "80 87" }));
      this.eyeEls.forEach((e, i) => gsap.set(e, { svgOrigin: i ? "120 87" : "80 87" }));
      this.brows.forEach((b, i) => gsap.set(b, { svgOrigin: i ? "120 68" : "80 68" }));
      this.alive = true;
      this.startIdle();
    }
    setCalm(c) { this.calm = c; if (c && this._swayTl) { this._swayTl.kill(); this._swayTl = null; gsap.set(this.sway, { rotation: 0 }); if (this._breath) { this._breath.kill(); this._breath = null; gsap.set(this.body, { scaleX: 1, scaleY: 1 }); } } else if (!c && !this._swayTl) this.startSway(); }
    /* two-bone IK: shoulder -> elbow -> wrist. The sleeve is one path through the three points, so the
       elbow is always joined; the hand sits on the wrist at its own angle. */
    solve(side) {
      const A = this.arms[side]; if (!A) return;
      const dx = A.x - A.sx, dy = A.y - A.sy;
      let d = Math.hypot(dx, dy);
      d = Math.max(Math.abs(UP - FORE) + 0.5, Math.min(UP + FORE - 0.3, d));
      const base = Math.atan2(dy, dx);
      const off = Math.acos(Math.max(-1, Math.min(1, (UP * UP + d * d - FORE * FORE) / (2 * UP * d))));
      const up = base + A.bend * off;
      const ex = A.sx + UP * Math.cos(up), ey = A.sy + UP * Math.sin(up);
      const fore = Math.atan2(A.y - ey, A.x - ex);
      const wx = ex + FORE * Math.cos(fore), wy = ey + FORE * Math.sin(fore);
      const D = 180 / Math.PI;
      const handAbs = A.rot == null ? fore * D + 90 : A.rot;
      const f = n => n.toFixed(1);
      const dPath = `M${f(A.sx)} ${f(A.sy)} L${f(ex)} ${f(ey)} L${f(wx)} ${f(wy)}`;
      A.slo.setAttribute("d", dPath); A.sl.setAttribute("d", dPath);
      const cx = Math.cos(fore), cy = Math.sin(fore);
      A.cuff.setAttribute("d", `M${f(wx - cx * 7)} ${f(wy - cy * 7)} L${f(wx - cx * 1)} ${f(wy - cy * 1)}`);
      A.hw.setAttribute("transform", `translate(${f(wx)} ${f(wy)}) rotate(${handAbs.toFixed(1)})`);
    }
    hand(side, shape) {
      const A = this.arms[side]; if (!A || A.shape === shape || !A.shapes[shape]) return;
      A.shapes[A.shape].setAttribute("visibility", "hidden");
      A.shapes[shape].setAttribute("visibility", "visible");
      A.shape = shape;
    }
    /* move a hand to a target; returns the tween */
    /* The wrist travels on a curve. A straight line between two poses can pass right by the shoulder; the
       arm then folds up and the hand swings across the face. The curve's middle is pushed out so the arm
       stays long the whole way. */
    reach(side, t, dur = 0.45, ease = "back.out(1.4)") {
      const A = this.arms[side]; if (!A) return null;
      if (t.h) this.hand(side, t.h);
      A.bend = t.bend != null ? t.bend : A.bend;
      const rot0 = A.rot, rot1 = t.rot != null ? t.rot : null;
      if (rot1 == null) A.rot = null; else if (rot0 == null) A.rot = rot1;
      gsap.killTweensOf(A);
      if (A._tw) A._tw.kill();
      const x0 = A.x, y0 = A.y, x1 = t.x, y1 = t.y;
      let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const vx = cx - A.sx, vy = cy - A.sy, d = Math.hypot(vx, vy), MIN = 66;
      if (d < MIN) {
        const ux = d > 1 ? vx / d : (side === "l" ? -1 : 1), uy = d > 1 ? vy / d : 0;
        cx = A.sx + ux * MIN * 1.45; cy = A.sy + uy * MIN * 1.45;
      }
      if (this.calm) dur = 0.01;
      const o = { p: 0 }, rFrom = A.rot;
      A._tw = gsap.to(o, { p: 1, duration: dur, ease, onUpdate: () => {
        const p = o.p, q = 1 - p;
        A.x = q * q * x0 + 2 * q * p * cx + p * p * x1;
        A.y = q * q * y0 + 2 * q * p * cy + p * p * y1;
        if (rot1 != null && rFrom != null) A.rot = rFrom + (rot1 - rFrom) * p;
        this.solve(side);
      } });
      return A._tw;
    }
    pose(name, dur) {
      const P = POSES[name] || {};
      ["l", "r"].forEach(s => this.reach(s, P[s] || REST[s], dur, P[s] ? "back.out(1.3)" : "power2.in"));
    }
    lean(deg, dur = 0.6) { gsap.to(this.lean_, { rotation: this.calm ? 0 : deg, x: this.calm ? 0 : deg * 1.2, duration: this.calm ? 0.01 : dur, ease: "power2.out", overwrite: "auto" }); }
    setMouth(name) {
      if (name === this.mouth || !this.mouthEls[name]) return;
      this.mouthEls[this.mouth].setAttribute("visibility", "hidden");
      this.mouthEls[name].setAttribute("visibility", "visible");
      this.mouth = name;
    }
    /* level 0..1 from the speech envelope; letter = the vowel being said */
    speakFrame(level, letter) {
      if (level < 0.08) return this.setMouth(this.state === "speak" ? "mm" : "rest");
      const v = VOWEL_SHAPE[letter];
      if (v && level > 0.3 && v !== "wide") return this.setMouth(v);
      this.setMouth(level > 0.72 ? "wide" : level > 0.4 ? "mid" : "small");
    }
    lookAt(dx, dy, dur = 0.35) {
      gsap.to(this.eyeEls, { x: dx * 3.2, y: dy * 3, duration: this.calm ? 0.01 : dur, ease: "power2.out", overwrite: "auto" });
    }
    blink() {
      if (!this.alive) return;
      gsap.timeline().to(this.lids, { scaleY: 0.1, duration: 0.06, ease: "power1.in", overwrite: "auto" })
        .to(this.lids, { scaleY: 1, duration: 0.1, ease: "power1.out" });
    }
    startSway() {
      if (this.calm) return;
      const e = this.p.energy;
      this._swayTl = gsap.timeline({ repeat: -1, yoyo: true })
        .fromTo(this.sway, { rotation: -1.1 * e }, { rotation: 1.1 * e, duration: 2.6 / Math.max(0.7, e * 0.9), ease: "sine.inOut" });
      this._breath = gsap.to(this.body, { scaleY: 1.016, scaleX: 0.996, duration: 1.7, ease: "sine.inOut", yoyo: true, repeat: -1 });
    }
    startIdle() {
      const loopBlink = () => {
        if (!this.alive) return;
        this.blink();
        this._blink = gsap.delayedCall(gsap.utils.random(1.8, 4.6), loopBlink);
      };
      this._blink = gsap.delayedCall(gsap.utils.random(0.6, 2), loopBlink);
      this.startSway();
      const e = this.p.energy;
      const headIdles = [
        () => gsap.timeline().to(this.head, { rotation: 4 * e, duration: 1.1, ease: "sine.inOut" }).to(this.head, { rotation: 0, duration: 1.2, ease: "sine.inOut" }),
        () => gsap.timeline().to(this.head, { rotation: -3.5 * e, y: 1, duration: 1.2, ease: "sine.inOut" }).to(this.head, { rotation: 0, y: 0, duration: 1.1, ease: "sine.inOut" }),
        () => gsap.timeline().add(() => this.lookAt(-0.8, 0.2)).to({}, { duration: 0.9 }).add(() => this.lookAt(0, 0)),
        () => gsap.timeline().to(this.head, { y: 2.5, duration: 0.22, ease: "power2.out" }).to(this.head, { y: 0, duration: 0.4, ease: "power2.out" }),
        () => gsap.timeline().to(this.brows, { y: -3 * e, duration: 0.18 }).to(this.brows, { y: 0, duration: 0.35, delay: 0.4 }),
        () => gsap.timeline().add(() => this.lookAt(0.7, -0.3)).to({}, { duration: 1 }).add(() => this.lookAt(0, 0))
      ];
      const loop = (list, min, max, key) => {
        if (!this.alive) return;
        if (this.state === "idle" && !this.calm) list[Math.floor(Math.random() * list.length)]();
        this[key] = gsap.delayedCall(gsap.utils.random(min, max), () => loop(list, min, max, key));
      };
      this._h = gsap.delayedCall(gsap.utils.random(0.5, 1.6), () => loop(headIdles, 2.2, 4.2, "_h"));
    }
    destroy() {
      this.alive = false;
      [this._blink, this._h, this._gest, this._back].forEach(d => d && d.kill());
      if (this._swayTl) this._swayTl.kill();
      if (this._breath) this._breath.kill();
      if (this._stateTl) this._stateTl.kill();
      if (this._think) this._think.kill();
      gsap.killTweensOf([this.head, this.body, ...this.eyeEls, ...this.lids, ...this.brows, this.lean_, this.sway, ...Object.values(this.arms)]);
      Object.values(this.arms).forEach(A => A._tw && A._tw.kill());
    }
    _clear() {
      if (this._stateTl) this._stateTl.kill();
      if (this._think) { this._think.kill(); this._think = null; }
      if (this._gest) { this._gest.kill(); this._gest = null; }
      if (this._back) { this._back.kill(); this._back = null; }
      gsap.to(this.lean_, { y: 0, scaleY: 1, duration: 0.2, overwrite: "auto" });
      gsap.to(this.head, { rotation: 0, y: 0, x: 0, scale: 1, duration: this.calm ? 0.01 : 0.35, ease: "power2.out", overwrite: "auto" });
      gsap.to(this.brows, { y: 0, rotation: 0, duration: this.calm ? 0.01 : 0.3, overwrite: "auto" });
      if (this.pad) gsap.to(this.pad, { opacity: 0, y: 20, duration: 0.25 });
      this.lookAt(0, 0, 0.3);
    }
    /* brief reaction without changing state: "kw" (a key word landed), "nod" */
    react(kind) {
      if (this.calm) { if (kind === "kw") gsap.fromTo(this.brows, { y: -4 }, { y: 0, duration: 0.01, delay: 0.5 }); return; }
      if (kind === "kw") {
        gsap.timeline().to(this.brows, { y: -6, duration: 0.14, ease: "power2.out" }).to(this.brows, { y: 0, duration: 0.4, ease: "power2.inOut" }, "+=0.35");
        gsap.timeline().to(this.head, { y: -3, duration: 0.12, ease: "power2.out" }).to(this.head, { y: 0, duration: 0.35, ease: "back.out(3)" });
        gsap.fromTo(this.lids, { scale: 1 }, { scale: 1.18, duration: 0.12, yoyo: true, repeat: 1, overwrite: "auto" });
      }
      if (kind === "nod") gsap.timeline().to(this.head, { y: 5, rotation: 2, duration: 0.16, ease: "power2.out" }).to(this.head, { y: 0, rotation: 0, duration: 0.35, ease: "power2.out" });
    }
    set(state, opts = {}) {
      if (state === this.state && !["good", "fix", "clap", "cheer", "wave"].includes(state)) return;
      this._clear();
      this.state = state; this.el.dataset.state = state;
      const e = this.p.energy, c = this.calm;
      const tl = this._stateTl = gsap.timeline();
      const backToIdle = s => { this._back = gsap.delayedCall(c ? Math.max(1.2, s) : s, () => { if (this.state === state) this.set("idle"); }); };
      if (state === "idle") { this.setMouth(this.key === "jake" ? "smile" : "rest"); this.pose("idle", 0.5); this.lean(0); }
      if (state === "listen") {
        this.setMouth("rest");
        this.pose("listen", 0.5);
        tl.to(this.head, { rotation: 7 * Math.min(e, 1.2), scale: 1.03, y: 3, duration: c ? 0.01 : 0.45, ease: "power3.out" }, 0);
        this.lean(opts.lean != null ? opts.lean : 3.5);
        this.lookAt(0.6, 0.35);
      }
      if (state === "think") {
        this.setMouth("mm");
        this.pose("think", 0.5);
        this.lean(0);
        tl.to(this.head, { rotation: -6 * Math.max(e, 0.7), duration: c ? 0.01 : 0.5, ease: "power2.out" }, 0)
          .to(this.brows, { y: -3, duration: 0.3 }, 0);
        this.lookAt(-0.6, -1, 0.4);
        if (!c) this._think = gsap.timeline({ repeat: -1, yoyo: true, delay: 0.5 })
          .to(this.head, { rotation: -2.5 * Math.max(e, 0.7), duration: 1.1, ease: "sine.inOut" })
          .to(this.eyeEls, { x: -0.6, duration: 1.1, ease: "sine.inOut" }, 0);
      }
      if (state === "speak") {
        this.setMouth("mm"); this.lookAt(0.4, 0.2);
        this.pose("idle", 0.3);
        this.lean(opts.lean != null ? opts.lean : 2.5);
        // a held gesture (pointing at a fix, thumbs-up) or beat gestures that alternate sides
        if (opts.gesture) this.pose(opts.gesture, 0.4);
        else if (!c) {
          let k = 0;
          const beat = () => {
            if (this.state !== "speak" || !this.alive) return;
            const name = k++ % 2 ? "present2" : "present";
            this.pose(name, 0.4);
            this._gest = gsap.delayedCall(gsap.utils.random(0.9, 1.3), () => {
              if (this.state !== "speak") return;
              this.pose("idle", 0.4);
              this._gest = gsap.delayedCall(gsap.utils.random(0.5, 1.1), beat);
            });
          };
          this._gest = gsap.delayedCall(0.35, beat);
        }
      }
      if (state === "wave") {
        this.setMouth("smile");
        this.pose("wave", 0.4);
        const A = this.arms.r;
        if (!c && A) tl.to(A, { rot: -12, x: 170, duration: 0.18, ease: "sine.inOut", yoyo: true, repeat: 5, onUpdate: () => this.solve("r") }, 0.4);
        if (!c) tl.to(this.head, { rotation: -6, duration: 0.4, ease: "sine.inOut", yoyo: true, repeat: 1 }, 0.2);
        backToIdle(2.1);
      }
      if (state === "good" || state === "clap" || state === "cheer") {
        this.setMouth(state === "good" ? "smile" : "wide");
        const big = state !== "good";
        // "clap" is a celebration that never brings the hands together (still frames of a clap read as
        // crossed arms): arms go up, then she settles on a thumbs-up and holds that
        this.pose(state === "clap" ? "cheer" : state, 0.3);
        if (this.key === "sarah" && !big && this.pad && !c) tl.fromTo(this.pad, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.3, ease: "power3.out" }, 0.1);
        if (c) tl.to(this.brows, { y: -3, duration: 0.01 });
        else {
          tl.to(this.brows, { y: -5, duration: 0.2 }, 0);
          if (big) {
            // a jump: crouch, up, land with a squash, twice
            const jump = (at, h) => tl.to(this.lean_, { y: 6, scaleY: 0.96, duration: 0.1, ease: "power2.in" }, at)
              .to(this.lean_, { y: -h * e, scaleY: 1.03, duration: 0.2, ease: "power2.out" }, at + 0.1)
              .to(this.lean_, { y: 0, scaleY: 1, duration: 0.26, ease: "bounce.out" }, at + 0.3);
            jump(0.05, 16); jump(0.62, 10);
            tl.to(this.head, { rotation: 5, duration: 0.18, yoyo: true, repeat: 3, ease: "sine.inOut" }, 0.1);
            if (state === "clap") {
              // both hands wave up high twice, then the thumbs-up she holds
              const L = this.arms.l, R = this.arms.r;
              tl.to(L, { rot: -44, x: 14, duration: 0.18, yoyo: true, repeat: 3, ease: "sine.inOut", onUpdate: () => this.solve("l") }, 0.34)
                .to(R, { rot: 44, x: 186, duration: 0.18, yoyo: true, repeat: 3, ease: "sine.inOut", onUpdate: () => this.solve("r") }, 0.34)
                .add(() => { this.pose("good", 0.4); this.setMouth("smile"); }, 1.12)
                .to(this.head, { rotation: -4, duration: 0.3, yoyo: true, repeat: 1, ease: "sine.inOut" }, 1.12);
            } else {
              const L = this.arms.l, R = this.arms.r;
              tl.to(L, { rot: -44, x: 12, duration: 0.2, yoyo: true, repeat: 5, ease: "sine.inOut", onUpdate: () => this.solve("l") }, 0.34)
                .to(R, { rot: 44, x: 188, duration: 0.2, yoyo: true, repeat: 5, ease: "sine.inOut", onUpdate: () => this.solve("r") }, 0.34);
            }
          } else {
            tl.to(this.head, { y: 5 * e, duration: 0.16, ease: "power2.out" }, 0).to(this.head, { y: 0, duration: 0.35, ease: "back.out(3)" });
            tl.to(this.arms.r, { y: 142, duration: 0.18, yoyo: true, repeat: 3, ease: "sine.inOut", onUpdate: () => this.solve("r") }, 0.4);
          }
        }
        backToIdle(opts.hold || (big ? 2.6 : 2));
      }
      if (state === "fix") {
        this.setMouth("rest");
        this.pose("fix", 0.4);
        this.lean(opts.lean != null ? opts.lean : 3);
        tl.to(this.brows[0], { y: -6 * Math.max(e, 0.8), duration: 0.22, ease: "power2.out" }, 0)
          .to(this.head, { rotation: -5, duration: 0.35, ease: "power2.out" }, 0);
        if (!c) tl.to(this.arms.r, { x: 172, rot: 62, duration: 0.2, yoyo: true, repeat: 3, ease: "sine.inOut", onUpdate: () => this.solve("r") }, 0.45);
        this.lookAt(1, 0.4);
        backToIdle(opts.hold || 2.6);
      }
      if (state === "worried") {
        this.setMouth("worry");
        this.pose("worried", 0.45);
        this.lean(0);
        tl.to(this.brows[0], { rotation: -16, y: -3, duration: c ? 0.01 : 0.3, ease: "power2.out" }, 0)
          .to(this.brows[1], { rotation: 16, y: -3, duration: c ? 0.01 : 0.3, ease: "power2.out" }, 0)
          .to(this.head, { rotation: 5, y: 2, duration: c ? 0.01 : 0.4, ease: "power2.out" }, 0);
        if (!c) tl.to(this.head, { rotation: -4, duration: 0.5, yoyo: true, repeat: 1, ease: "sine.inOut" }, 0.4);
        this.lookAt(0.2, 0.6);
      }
    }
    nod(amount) {
      if (this.calm || this.state !== "listen") return;
      gsap.timeline().to(this.head, { y: 3 + 5 * amount * this.p.energy, duration: 0.14, ease: "power2.out" })
        .to(this.head, { y: 3, duration: 0.3, ease: "power2.out" });
    }
  }

  window.SpeakUpChars = { PERSONAS, svg, Actor };
})();
