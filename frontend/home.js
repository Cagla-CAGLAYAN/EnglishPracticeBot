/* SpeakUp, part 2: the lesson path (from /api/curriculum, progress from this browser) and the free talk
   picker. */
"use strict";

/* one small picture per lesson, drawn in the stage colour (--sc), its dark ink (--si) and white */
const ART = {
  "nice-to-meet-you": `<rect x="7" y="12" width="34" height="26" rx="6" fill="var(--sc)"/><rect x="7" y="12" width="34" height="9" rx="4" fill="var(--si)"/><rect x="12" y="25" width="24" height="9" rx="3" fill="#fff"/><path d="M15 29.5h10" stroke="var(--si)" stroke-width="2.4" stroke-linecap="round"/><circle cx="24" cy="10" r="3" fill="var(--si)"/>`,
  "daily-routine": `<circle cx="24" cy="26" r="15" fill="var(--sc)"/><circle cx="24" cy="26" r="11" fill="#fff"/><path d="M24 19v7l5 3" stroke="var(--si)" stroke-width="2.6" stroke-linecap="round" fill="none"/><circle cx="12" cy="12" r="5" fill="var(--si)"/><circle cx="36" cy="12" r="5" fill="var(--si)"/><path d="M15 40l-3 4M33 40l3 4" stroke="var(--si)" stroke-width="2.6" stroke-linecap="round"/>`,
  "food-around-the-world": `<ellipse cx="24" cy="31" rx="18" ry="9" fill="#fff"/><path d="M8 28a16 12 0 0 0 32 0z" fill="var(--sc)"/><path d="M6 28h36" stroke="var(--si)" stroke-width="2.6" stroke-linecap="round"/><path d="M18 20c-2-3 2-5 0-8M25 20c-2-3 2-5 0-8M32 20c-2-3 2-5 0-8" stroke="var(--si)" stroke-width="2.2" stroke-linecap="round" fill="none"/>`,
  "travelling-abroad": `<rect x="9" y="15" width="30" height="24" rx="5" fill="var(--sc)"/><path d="M18 15v-4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4" stroke="var(--si)" stroke-width="2.6" fill="none"/><path d="M17 15v24M31 15v24" stroke="var(--si)" stroke-width="2.6"/><circle cx="15" cy="42" r="2.6" fill="var(--si)"/><circle cx="33" cy="42" r="2.6" fill="var(--si)"/>`,
  "solar-system": `<circle cx="24" cy="24" r="11" fill="var(--sc)"/><ellipse cx="24" cy="24" rx="20" ry="6" fill="none" stroke="var(--si)" stroke-width="2.6" transform="rotate(-18 24 24)"/><path d="M13.5 24a10.5 10.5 0 0 1 21 0" fill="var(--sc)"/><circle cx="38" cy="9" r="2.4" fill="var(--si)"/><circle cx="9" cy="38" r="1.8" fill="var(--si)"/>`,
  "healthy-body-mind": `<path d="M24 41S7 31 7 19a8.5 8.5 0 0 1 17-2 8.5 8.5 0 0 1 17 2c0 12-17 22-17 22z" fill="var(--sc)"/><path d="M10 24h8l3-6 4 11 3-5h10" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
  "ancient-civilizations": `<circle cx="36" cy="12" r="5" fill="var(--si)"/><path d="M4 40L22 12l18 28z" fill="var(--sc)"/><path d="M22 12l18 28H26z" fill="var(--si)" opacity=".35"/><path d="M11 30h21M7.5 35.5h29" stroke="#fff" stroke-width="2" opacity=".8"/>`,
  "inventions": `<path d="M24 6a12 12 0 0 0-7 21.7c1.3 1 2 2.3 2 3.8V33h10v-1.5c0-1.5.7-2.8 2-3.8A12 12 0 0 0 24 6z" fill="var(--sc)"/><rect x="19" y="35" width="10" height="4" rx="2" fill="var(--si)"/><rect x="21" y="40" width="6" height="3" rx="1.5" fill="var(--si)"/><path d="M20 22l4 4 4-4" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none"/>`,
  "changing-planet": `<circle cx="22" cy="26" r="15" fill="var(--sc)"/><path d="M12 18c4 0 5 4 9 3s3 6 7 6M14 34c3-2 6-1 7-4" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none"/><path d="M33 13c0-6 6-8 11-8 0 6-3 11-11 8z" fill="var(--si)"/><path d="M33 13l6-5" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`,
  "artificial-intelligence": `<rect x="9" y="14" width="30" height="24" rx="8" fill="var(--sc)"/><circle cx="18" cy="25" r="3.4" fill="#fff"/><circle cx="30" cy="25" r="3.4" fill="#fff"/><path d="M19 32h10" stroke="var(--si)" stroke-width="2.6" stroke-linecap="round"/><path d="M24 14V8" stroke="var(--si)" stroke-width="2.6"/><circle cx="24" cy="7" r="3" fill="var(--si)"/><rect x="4" y="22" width="5" height="8" rx="2" fill="var(--si)"/><rect x="39" y="22" width="5" height="8" rx="2" fill="var(--si)"/>`,
  "money-matters": `<ellipse cx="20" cy="36" rx="13" ry="5" fill="var(--si)"/><rect x="7" y="27" width="26" height="9" fill="var(--si)"/><ellipse cx="20" cy="27" rx="13" ry="5" fill="var(--sc)"/><ellipse cx="30" cy="20" rx="12" ry="5" fill="var(--si)"/><rect x="18" y="12" width="24" height="8" fill="var(--si)"/><ellipse cx="30" cy="12" rx="12" ry="5" fill="var(--sc)"/><path d="M30 9.5v5" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>`,
  "job-interview": `<rect x="6" y="16" width="36" height="24" rx="5" fill="var(--sc)"/><path d="M18 16v-4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4" stroke="var(--si)" stroke-width="2.6" fill="none"/><path d="M6 26h36" stroke="var(--si)" stroke-width="2.6"/><rect x="20" y="23" width="8" height="6" rx="2" fill="#fff"/>`
};
const artSvg = id => ART[id] ? `<svg class="nart" viewBox="0 0 48 48" aria-hidden="true">${ART[id]}</svg>` : "";
const stageColours = st => STAGE_C[((st - 1) % 4) + 1];

/* ---------------- loading the curriculum ---------------- */
async function loadCurriculum() {
  $("#loadState").hidden = false; $("#loadText").textContent = "Loading your lessons…"; $("#retryLoad").hidden = true;
  try {
    S.curriculum = await api("/api/curriculum");
    $("#loadState").hidden = true;
    syncHud();
    if (S.screen === "home") go("home", { force: true, instant: true, keepScroll: true });
  } catch (err) {
    $("#loadText").textContent = `The lessons didn't load. ${err.message}`;
    $("#retryLoad").hidden = false;
  }
}
$("#retryLoad").onclick = loadCurriculum;

/* ============================================================
   HOME: the winding path
   ============================================================ */
let homeActors = [], emmaGutter = null, hereTween = null, fabObs = null;
function ring6(count, total) {
  const R = 47, C = 2 * Math.PI * R, f = total ? Math.max(0, Math.min(1, count / total)) : 0;
  return `<svg class="ring6" viewBox="0 0 108 108" aria-hidden="true"><circle class="bg" cx="54" cy="54" r="${R}"/><circle class="fg" cx="54" cy="54" r="${R}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - f)).toFixed(1)}" ${f === 0 ? 'opacity="0"' : ""}/></svg>`;
}
/* done, current (the next one on the path) or later; every lesson can still be started */
function nodeState(l, done, next) { return done[l.id] ? "done" : next && next.id === l.id ? "current" : "locked"; }
const usedIn = (l, done) => Math.min(l.vocabulary.length, Number(done[l.id] && done[l.id].wordsUsed) || 0);
function buildHome() {
  homeActors.forEach(dropActor); homeActors = [];
  const path = $("#path"); path.innerHTML = "";
  if (!S.curriculum) return;
  const done = progress(), next = nextLesson(), all = lessonOrder();
  S.curriculum.stages.forEach((st, si) => {
    const [c, lp, ink] = stageColours(si + 1);
    const band = document.createElement("section");
    band.className = "band"; band.dataset.stage = si + 1;
    band.style.cssText = `--sc:${c};--sl:${lp};--si:${ink}`;
    band.setAttribute("aria-labelledby", "st" + st.id);
    const sl = all.filter(l => l.stage === st.id), nDone = sl.filter(l => done[l.id]).length;
    const phrases = sl.flatMap(l => l.vocabulary.slice(0, 2).map(v => v.word));
    const level = (S.curriculum.levels && S.curriculum.levels[st.level]) || st.level;
    band.innerHTML = `<header class="banner"><div class="bn-t"><p class="bn-k">Stage ${si + 1} · ${esc(String(level).replace("-", "–"))}</p><h2 id="st${st.id}">${esc(st.title)}</h2></div><span class="bn-n">${nDone}/${sl.length} done</span><button class="guide" type="button" aria-expanded="false"><svg class="ico"><use href="#i-sound"/></svg>Phrases</button></header>
      <div class="band-desc" hidden><p>${esc(st.description)}</p><ul class="kchips" aria-label="Phrases in this stage">${phrases.map(w => `<li>${esc(w)}</li>`).join("")}</ul></div><div class="track"><svg class="road" aria-hidden="true"><path class="base"/><path class="dots"/><path class="flow"/></svg></div>`;
    const track = band.querySelector(".track");
    sl.forEach(l => {
      const i = all.indexOf(l), state = nodeState(l, done, next), used = usedIn(l, done), total = l.vocabulary.length;
      const b = document.createElement("button");
      b.type = "button"; b.className = "node " + state; b.dataset.id = l.id;
      b.setAttribute("aria-label", `Lesson ${i + 1}: ${l.title}. ${state === "done" ? "Finished" : state === "current" ? "Your next lesson" : "Later on the path"}. ${used} of ${total} key words used.`);
      const icon = state === "done" ? "i-star" : state === "current" ? "i-mic" : "i-lock";
      b.innerHTML = `${state !== "locked" ? ring6(used, total) : ""}<span class="nb"><span class="nb-edge"></span><span class="nb-front"><svg class="ico"><use href="#${icon}"/></svg></span></span>
        ${state !== "current" ? `<span class="mbadge" aria-hidden="true"><svg class="ico"><use href="#i-mic"/></svg></span>` : ""}
        ${state === "current" ? `<span class="here" aria-hidden="true">${Object.keys(done).length ? "Next" : "Start"}</span>` : ""}<span class="ntitle">${artSvg(l.id)}<span class="nt-t">${esc(l.title)}${state !== "locked" ? `<small>${used}/${total} key words</small>` : ""}</span></span>`;
      b.addEventListener("click", () => openNodePop(b));
      track.appendChild(b);
    });
    path.appendChild(band);
  });
  if (!next) {
    const fin = document.createElement("p"); fin.className = "card path-done";
    fin.innerHTML = `<b>You finished every lesson.</b> Pick any lesson to practise it again, or switch to free talk.`;
    path.prepend(fin);
  }
  // partners standing beside the path
  const cur = $(".node.current");
  emmaGutter = addGutter(cur ? cur.closest(".band") : $(".band"), "emma", cur || $(".node"));
  const b2 = $('.band[data-stage="2"]'), b4 = $('.band[data-stage="4"]');
  if (b2 && (!cur || cur.closest(".band") !== b2)) addGutter(b2, "jake", b2.querySelectorAll(".node")[1]);
  if (b4) addGutter(b4, "sarah", b4.querySelectorAll(".node")[1]);
  $$(".guide").forEach(g => g.onclick = () => {
    const d = g.closest(".band").querySelector(".band-desc"), open = d.hidden;
    d.hidden = !open; g.setAttribute("aria-expanded", String(open));
    if (open && !calm()) gsap.from(d, { opacity: 0, y: -6, duration: 0.25 });
  });
  layoutHome();
  buildRail();
}
function addGutter(band, key, nearNode) {
  if (!band) return null;
  const g = document.createElement("div");
  g.className = "gutter"; g.dataset.who = key;
  g.innerHTML = `<div class="g-a"></div><p class="g-name">${PERSONAS[key].name}</p>`;
  band.querySelector(".track").appendChild(g);
  const a = makeActor(g.querySelector(".g-a"), key, { decorative: true });
  homeActors.push(a);
  g._actor = a; g._near = nearNode;
  return g;
}
const NODE_GAP = 132;
function layoutHome() {
  $$(".band").forEach((band, bi) => {
    const track = band.querySelector(".track");
    const W = track.clientWidth, amp = Math.min(120, W * 0.2);
    const nodes = $$(".node", track);
    if (!nodes.length) return;
    track.style.height = 96 + (nodes.length - 1) * NODE_GAP + 120 + "px";
    const pts = [];
    const guttered = new Set($$(".gutter", track).map(g => g._near));
    nodes.forEach((n, j) => {
      const gi = bi * 3 + j;
      const x = W / 2 + Math.sin(gi * 1.35 + 0.5) * amp, y = 96 + j * NODE_GAP;
      n.style.left = x + "px"; n.style.top = y - 48 + "px";
      n._x = x; n._y = y;
      // the title sits beside the node on the side with room; a partner may take the open side
      n.classList.remove("lab-l", "lab-r", "lab-b");
      const open = x > W / 2 ? "lab-l" : "lab-r", closed = x > W / 2 ? "lab-r" : "lab-l";
      const closedRoom = x > W / 2 ? W - x - 52 : x - 52;
      n.classList.add(!guttered.has(n) ? open : closedRoom >= 170 ? closed : "lab-b");
      pts.push([x, y]);
    });
    const H = track.clientHeight || parseFloat(track.style.height);
    let d = `M${W / 2} 0 L${pts[0][0]} ${pts[0][1]}`;
    const segs = [`M${W / 2} 0 L${pts[0][0]} ${pts[0][1]}`];
    for (let k = 1; k < pts.length; k++) { const [x0, y0] = pts[k - 1], [x1, y1] = pts[k]; const c = ` C${x0} ${y0 + 60} ${x1} ${y1 - 60} ${x1} ${y1}`; d += c; segs.push(`M${x0} ${y0}` + c); }
    d += ` L${W / 2} ${H}`;
    band.querySelector(".road .base").setAttribute("d", d);
    band.querySelector(".road .dots").setAttribute("d", d);
    const ci = nodes.findIndex(n => n.classList.contains("current"));
    band.querySelector(".road .flow").setAttribute("d", ci >= 0 ? segs[ci] : "");
    placeGutters(track, W, nodes);
  });
}
/* A partner stands beside the path only on a spot that covers no node, no title and no other partner;
   when none is clear (narrow phones) the partner is left out rather than drawn over the path. */
function placeGutters(track, W, nodes) {
  const tr = track.getBoundingClientRect();
  const rel = r => ({ l: r.left - tr.left, t: r.top - tr.top, r: r.right - tr.left, b: r.bottom - tr.top });
  const boxes = nodes.map(n => ({ l: n._x - 54, t: n._y - 62, r: n._x + 54, b: n._y + 46 }))
    .concat($$(".ntitle", track).map(t => rel(t.getBoundingClientRect())))
    .concat($$(".here", track).map(t => rel(t.getBoundingClientRect())));
  const hits = (b, list) => list.some(o => b.l < o.r + 8 && b.r > o.l - 8 && b.t < o.b + 6 && b.b > o.t - 6);
  const H = track.clientHeight;
  $$(".gutter", track).forEach(g => {
    const n = g._near; if (!n) { g.hidden = true; return; }
    const size = phone() ? 96 : 150, h = size * 1.12 + 10;
    g.style.width = size + "px";
    const pref = n._x > W / 2 ? -1 : 1;
    let spot = null;
    for (const side of [pref, -pref]) {
      for (const dy of [0, -24, 24, -48, 48, -72, 72]) {
        const t = Math.max(10, Math.min(H - h - 10, n._y - size * 0.5 + dy));
        for (const dx of [0, 24, 48, 80, 120, 170]) {
          const l = side > 0 ? n._x + 60 + dx : n._x - 60 - size - dx;
          if (l < 0 || l + size > W) continue;
          const b = { l, t, r: l + size, b: t + h };
          if (!hits(b, boxes)) { spot = { b, side }; break; }
        }
        if (spot) break;
      }
      if (spot) break;
    }
    g.hidden = !spot;
    if (!spot) return;
    g.style.left = spot.b.l + "px"; g.style.top = spot.b.t + "px";
    g._side = spot.side;
    boxes.push(spot.b);
  });
}
function buildRail() {
  const next = nextLesson(), all = lessonOrder(), done = progress();
  const cards = [
    next ? { k: `Lesson ${all.indexOf(next) + 1} of ${all.length}`, t: next.title, who: "emma", act: () => startLesson(next.id) } : null,
    { k: "Free talk", t: "Chat with Jake about travel", who: "jake", act: () => { S.partner = "friend"; S.topic = "travel"; saveSettings(); go("free"); } },
    { k: "Interview practice", t: "Answer Sarah's questions", who: "sarah", act: () => { S.partner = "interviewer"; S.topic = "business"; saveSettings(); go("free"); } }
  ].filter(Boolean);
  const cardHtml = (c, i) => {
    const p = PERSONAS[c.who];
    return `<button class="upcard" type="button" data-i="${i}" style="--uc:${p.color};--ul:${p.lip};--ui:${p.ink}"><span class="uc-face mini">${charSvg(c.who, { mini: true, decorative: true })}</span><span><span class="uc-k">${esc(c.k)}</span><span class="uc-t" style="display:block">${esc(c.t)}</span></span></button>`;
  };
  const carousel = `<div class="upcards">${cards.map(cardHtml).join("")}</div><div class="updots">${cards.map((c, i) => `<button type="button" aria-label="Show card ${i + 1}" ${i === 0 ? 'aria-current="true"' : ""}><i></i></button>`).join("")}</div>`;
  const total = all.reduce((n, l) => n + l.vocabulary.length, 0);
  const used = all.reduce((n, l) => n + usedIn(l, done), 0);
  const nDone = all.filter(l => done[l.id]).length;
  $("#upnext").innerHTML = `<h2 class="sr-only">Up next</h2>${carousel}`;
  $("#rail").innerHTML = `<div class="upwrap"><h2 class="sr-only">Up next</h2>${carousel}</div>
    <div class="card bagcard"><h2>Key words</h2><p class="sub">${used} of ${total} key words used in your answers</p>
      <div class="bag-bar" aria-hidden="true" style="grid-template-columns:repeat(${all.length},1fr)">${all.map(l => `<i><b style="height:${(usedIn(l, done) / Math.max(1, l.vocabulary.length)) * 100}%;background:${STAGE_HEX[((stageNo(l) - 1) % 4) + 1]}"></b></i>`).join("")}</div>
      <div class="row"><span class="sub">${nDone} of ${all.length} lessons done</span></div></div>
    <div class="card"><h2>Talk freely</h2><p class="sub">No lesson, just a conversation.</p>
      <div class="partners-mini">${["emma", "jake", "sarah"].map(k => `<button type="button" data-partner="${k}" style="--c:${PERSONAS[k].color}"><span class="mini">${charSvg(k, { mini: true, decorative: true })}</span>${PERSONAS[k].name}</button>`).join("")}</div></div>`;
  [$("#upnext"), $("#rail")].forEach(root => {
    $$(".upcard", root).forEach(b => b.onclick = () => { pressFx(b); SFX.unlock(); cards[+b.dataset.i].act(); });
    const sc = $(".upcards", root); if (!sc) return;
    const dots = $$(".updots button", root);
    dots.forEach((d, i) => d.onclick = () => sc.scrollTo({ left: i * sc.clientWidth, behavior: calm() ? "auto" : "smooth" }));
    sc.addEventListener("scroll", () => { const i = Math.round(sc.scrollLeft / Math.max(1, sc.clientWidth)); dots.forEach((d, k) => d.setAttribute("aria-current", String(k === i))); }, { passive: true });
  });
  $$(".partners-mini button").forEach(b => b.onclick = () => { S.partner = KEY_ROLE[b.dataset.partner]; saveSettings(); go("free"); });
  syncHud();
}
SCREEN_ENTER.home = (opts) => {
  buildHome();
  const nodes = $$(".node");
  if (!calm() && !opts.instant) {
    gsap.from($$(".banner"), { y: 18, opacity: 0, duration: 0.4, stagger: 0.06, ease: "power3.out", clearProps: "all" });
    gsap.from(nodes.map(n => n.querySelector(".nb")), { scale: 0.5, opacity: 0, duration: 0.45, stagger: 0.04, ease: "back.out(2)", delay: 0.1, clearProps: "transform,opacity" });
    gsap.from(".road", { opacity: 0, duration: 0.6, delay: 0.2 });
  }
  if (hereTween) hereTween.kill();
  hereTween = hopCurrent();
  if (emmaGutter) gsap.delayedCall(0.6, () => emmaGutter._actor && emmaGutter._actor.set("wave"));
  const cur = $(".node.current");
  if (fabObs) fabObs.disconnect();
  if (cur && "IntersectionObserver" in window) {
    fabObs = new IntersectionObserver(([e]) => {
      const fab = $("#fab");
      if (S.screen !== "home") return;
      if (!e.isIntersecting) {
        fab.classList.toggle("up", e.boundingClientRect.top < 0);
        if (fab.hidden) { fab.hidden = false; if (!calm()) gsap.fromTo(fab, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.3, ease: "back.out(2)" }); }
      } else if (!fab.hidden) gsap.to(fab, { scale: 0.7, opacity: 0, duration: 0.15, onComplete: () => { fab.hidden = true; gsap.set(fab, { clearProps: "all" }); } });
    }, { threshold: 0.2 });
    fabObs.observe(cur);
  }
  if (cur && !opts.keepScroll) gsap.delayedCall(0.05, () => { const r = cur.getBoundingClientRect(); if (r.top > innerHeight - 140) scrollTo(0, scrollY + r.top - innerHeight / 2); });
};
/* the current lesson hops every few seconds; its label bounces with it and a ring ripples out */
function hopCurrent(delay = 1.2) {
  const cur = $(".node.current"); if (!cur || calm()) return null;
  const nb = cur.querySelector(".nb"), here = cur.querySelector(".here");
  return gsap.timeline({ repeat: -1, repeatDelay: 2.2, delay })
    .add(() => { cur.classList.remove("ripple"); void cur.offsetWidth; cur.classList.add("ripple"); }, 0)
    .to(nb, { y: 4, scaleY: 0.9, scaleX: 1.06, duration: 0.12, ease: "power2.in", transformOrigin: "50% 100%" }, 0)
    .to(nb, { y: -16, scaleY: 1.06, scaleX: 0.96, duration: 0.22, ease: "power2.out" }, 0.12)
    .to(nb, { y: 0, scaleY: 1, scaleX: 1, duration: 0.42, ease: "bounce.out" }, 0.34)
    .to(here, { y: -12, duration: 0.24, ease: "power2.out" }, 0.14)
    .to(here, { y: 0, duration: 0.5, ease: "bounce.out" }, 0.38);
}
SCREEN_LEAVE.home = () => { if (hereTween) hereTween.kill(); $("#fab").hidden = true; homeActors.forEach(dropActor); homeActors = []; };
$("#fab").onclick = () => { const cur = $(".node.current"); if (cur) scrollToEl(cur); };
function scrollToEl(el, dur = 0.7) {
  const r = el.getBoundingClientRect(), target = Math.max(0, scrollY + r.top - innerHeight * 0.45);
  if (calm()) return scrollTo(0, target);
  const o = { y: scrollY }; return gsap.to(o, { y: target, duration: dur, ease: "power2.inOut", onUpdate: () => scrollTo(0, o.y) });
}
let eyeRaf = 0;
addEventListener("scroll", () => {
  if (S.screen !== "home" || eyeRaf) return;
  eyeRaf = requestAnimationFrame(() => {
    eyeRaf = 0;
    $$(".gutter").forEach(g => {
      if (!g._actor || g.hidden) return;
      const r = g.getBoundingClientRect(), dy = (innerHeight / 2 - (r.top + r.height / 2)) / innerHeight;
      g._actor.lookAt(g._side > 0 ? -0.6 : 0.6, Math.max(-1, Math.min(1, -dy * 2.2)), 0.25);
    });
  });
}, { passive: true });
let homeResize = 0;
addEventListener("resize", () => { if (S.screen !== "home") return; cancelAnimationFrame(homeResize); homeResize = requestAnimationFrame(layoutHome); });

function openNodePop(node) {
  const id = node.dataset.id, l = lessonById(id), all = lessonOrder(), i = all.indexOf(l);
  const done = progress(), next = nextLesson(), state = nodeState(l, done, next);
  const was = $(".npop"); closePops();
  if (was && was._id === id) return;
  pressFx(node); SFX.unlock(); SFX.tap();
  const pop = document.createElement("div");
  pop.className = "npop"; pop._id = id;
  pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", l.title);
  const firstSentences = l.description || (l.intro || "").split(/(?<=[.!?])\s/).slice(0, 2).join(" ");
  const st = S.curriculum.stages.find(s => s.id === l.stage);
  pop.innerHTML = `<p class="np-k">Lesson ${i + 1} of ${all.length} · ${esc(l.category || st.title)}</p><h3>${esc(l.title)}</h3>
    <div class="np-who"><span class="mini" id="popFace">${charSvg("emma", { mini: true, decorative: true })}</span><span>With Emma, your teacher · ${l.question_count} questions</span></div>
    <p class="np-intro">${esc(firstSentences)}</p>
    <ul class="kchips" aria-label="Key words">${l.vocabulary.map(v => `<li>${esc(v.word)}</li>`).join("")}</ul>
    ${state === "locked" && next ? `<p class="np-lock"><svg class="ico sm"><use href="#i-lock"/></svg> Your path reaches it after ${esc(next.title)}. You can start it now too.</p>` : ""}
    <button class="b3 b3--wide" type="button" id="startBtn" style="--c:${STAGE_HEX[((stageNo(l) - 1) % 4) + 1]};--lip:var(--s${((stageNo(l) - 1) % 4) + 1}-lip);--t:var(--s${((stageNo(l) - 1) % 4) + 1}-ink)"><span class="b3-edge"></span><span class="b3-front"><svg class="ico"><use href="#i-mic"/></svg>${state === "done" ? "Do this lesson again" : state === "current" ? "Start talking" : "Start this lesson"}</span></button>`;
  $("#popLayer").appendChild(pop);
  const nr = node.querySelector(".nb").getBoundingClientRect(), pw = pop.offsetWidth;
  const left = Math.max(12, Math.min(innerWidth - pw - 12, nr.left + nr.width / 2 - pw / 2));
  pop.style.left = left + "px"; pop.style.top = scrollY + nr.bottom + 16 + "px";
  const ax = nr.left + nr.width / 2 - left;
  pop.style.setProperty("--ax", ax + "px");
  gsap.fromTo(pop, { scale: calm() ? 1 : 0.3, opacity: 0, transformOrigin: `${ax}px -10px` }, { scale: 1, opacity: 1, duration: calm() ? 0.15 : 0.26, ease: "back.out(1.7)" });
  const sb = $("#startBtn", pop);
  sb.onclick = () => { pressFx(sb); startLesson(id, { from: $("#popFace", pop) }); };
  sb.focus({ preventScroll: true });
  const r = pop.getBoundingClientRect();
  if (r.bottom > innerHeight - 10) { const o = { y: scrollY }; gsap.to(o, { y: scrollY + r.bottom - innerHeight + 24, duration: calm() ? 0.01 : 0.4, ease: "power2.out", onUpdate: () => scrollTo(0, o.y) }); }
}
document.addEventListener("pointerdown", e => {
  if (e.target.closest(".npop, .node, .pcard, .ed, .tip, .kwd, #goals, #goalsBtn, #kwTray, #kwBtn, #reviewBtn, .fix")) return;
  closePops();
});

/* ============================================================
   FREE TALK picker
   ============================================================ */
let freeActors = [];
const PARTNER_LINE = { emma: "Patient. Explains every fix.", jake: "Talks fast and laughs a lot.", sarah: "Formal. Asks follow-up questions, like a job interview." };
const MODE_LINE = { free_talk: "Anything you like: your day, your plans, your opinions.", grammar: "Everyday talk with an eye on grammar.", vocabulary: "New words, explained as they come up.", travel: "Airports, hotels, directions and trips.", business: "Work, meetings and interviews." };
SCREEN_ENTER.free = () => {
  freeActors.forEach(dropActor); freeActors = [];
  const pk = () => ROLE_KEY[S.partner];
  $("#partners").innerHTML = ["emma", "jake", "sarah"].map(k => {
    const p = PERSONAS[k];
    return `<button class="b3 pc" type="button" role="radio" aria-checked="${pk() === k}" data-k="${k}" style="--pcol:${p.color};--plip:${p.lip}"><span class="b3-edge"></span><span class="b3-front"><span class="pc-stage" data-a="${k}"></span><span><b>${p.name}</b><span class="pc-r" style="display:block">${cap(p.role)}</span><span class="pc-line" style="display:block">${PARTNER_LINE[k]}</span></span></span></button>`;
  }).join("");
  $$("#partners .pc-stage").forEach(el => freeActors.push(makeActor(el, el.dataset.a, { decorative: true })));
  $("#topics").innerHTML = MODES.map(([k, t]) => `<button class="chip" type="button" role="radio" aria-checked="${S.topic === k}" data-k="${k}">${t}</button>`).join("");
  $("#freeLevels").innerHTML = LEVELS.map(([k, t]) => `<button class="chip" type="button" role="radio" aria-checked="${S.level === k}" data-k="${k}">${t}</button>`).join("");
  const sync = () => {
    const k = pk(), p = PERSONAS[k];
    $("#freePrev").innerHTML = `<span class="mini">${charSvg(k, { mini: true, decorative: true })}</span><span><span class="fp-k">${p.name}, your ${p.role}</span><span class="fp-q" style="display:block">${esc(MODE_LINE[S.topic] || "")}</span></span>`;
    if (!calm()) gsap.fromTo("#freePrev .fp-q", { opacity: 0, x: 12 }, { opacity: 1, x: 0, duration: 0.25 });
    $$("#partners .pc").forEach(b => b.setAttribute("aria-checked", String(b.dataset.k === k)));
    $("#callLabel").textContent = `Call ${p.name}`;
    document.body.dataset.partner = k;
    $("#free").dataset.partner = k;
  };
  $$("#partners .pc").forEach((b, i) => b.onclick = () => { S.partner = KEY_ROLE[b.dataset.k]; saveSettings(); sync(); SFX.unlock(); SFX.tap(); const a = freeActors[i]; a && a.set(a.key === "jake" ? "good" : "wave"); });
  $$("#topics .chip").forEach(b => b.onclick = () => { S.topic = b.dataset.k; saveSettings(); $$("#topics .chip").forEach(x => x.setAttribute("aria-checked", String(x === b))); sync(); });
  $$("#freeLevels .chip").forEach(b => b.onclick = () => { S.level = b.dataset.k; applyTr(); saveSettings(); $$("#freeLevels .chip").forEach(x => x.setAttribute("aria-checked", String(x === b))); });
  sync();
  if (!calm()) gsap.from("#partners .pc", { y: 24, opacity: 0, duration: 0.4, stagger: 0.08, ease: "back.out(1.5)", clearProps: "transform,opacity" });
};
SCREEN_LEAVE.free = () => { freeActors.forEach(dropActor); freeActors = []; document.body.dataset.partner = ""; };
$("#callBtn").onclick = () => { pressFx($("#callBtn")); SFX.unlock(); startFreeTalk(); };
$$("[data-go]").forEach(b => b.addEventListener("click", e => {
  e.preventDefault(); SFX.unlock();
  if (S.screen === "talk" && !leaveSession()) return;
  go(b.dataset.go);
}));
