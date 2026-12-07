/* SpeakUp, part 4: corrections in the learner's own sentence (from res.edits: wavy = grammar,
   solid = word choice, dotted = spelling), the suggestion card, Apply, Apply all with Undo, and the
   finish with real numbers: questions answered, fixes applied, key words used, lessons done. */
"use strict";

function edFor(me, i) { return me.querySelector(`.ed[data-i="${i}"]`); }
const TYPE_TR = { grammar: "dil bilgisi", "word choice": "kelime seçimi", spelling: "yazım" };
const typeChip = t => `<span class="tchip" title="${esc(TYPE_TR[t] || "")}">${esc(t)}</span>`;
const toText = e => e.to || "(remove it)";

/* marks drawn in an SVG layer measured with getClientRects */
function drawMarks(me, animate) {
  const bub = me.querySelector(".bubble"), svg = me.querySelector(".marks");
  if (!bub || !svg) return;
  const br = bub.getBoundingClientRect();
  svg.setAttribute("viewBox", `0 0 ${br.width} ${br.height}`);
  svg.setAttribute("width", br.width); svg.setAttribute("height", br.height);
  let html = "";
  $$(".ed", me).forEach(sp => {
    const i = +sp.dataset.i, e = me._edits[i];
    if (!e || e.state === "applied") return;
    const cls = e.type === "grammar" ? "g" : e.type === "word choice" ? "wc" : "sp";
    [...sp.getClientRects()].forEach(r => {
      const x1 = r.left - br.left + 1, x2 = r.right - br.left - 1, y = r.bottom - br.top - 1;
      let d;
      if (cls === "g") { d = `M${x1} ${y}`; for (let x = x1; x < x2; x += 6) d += ` q1.5 -3 3 0 q1.5 3 3 0`; }
      else d = `M${x1 + (cls === "sp" ? 2 : 0)} ${y + (cls === "wc" ? 0.5 : 0)} L${x2} ${y + (cls === "wc" ? 0.5 : 0)}`;
      html += `<path class="${cls}${e.state !== "open" ? " dim" : ""}" data-i="${i}" d="${d}" ${e.state !== "open" ? 'opacity=".3"' : ""}/>`;
    });
  });
  svg.innerHTML = html;
  if (animate && !calm()) {
    $$("path", svg).forEach((p, k) => {
      if (p.classList.contains("sp")) { gsap.from(p, { opacity: 0, duration: 0.35, delay: k * 0.08 }); return; }
      const len = p.getTotalLength();
      gsap.fromTo(p, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 0.35, ease: "power2.out", delay: k * 0.08, onComplete: () => { p.style.strokeDasharray = ""; p.style.strokeDashoffset = ""; } });
    });
  }
}
addEventListener("resize", () => { if (S.screen === "talk") $$(".msg.me").forEach(m => m._edits && m._edits.length && drawMarks(m, false)); });
function drawMarksPositions(me) {
  const bub = me.querySelector(".bubble"), br = bub.getBoundingClientRect();
  $$(".marks path", me).forEach(p => {
    const i = +p.dataset.i, sp = edFor(me, i); if (!sp || me._edits[i].state === "applied") return;
    const r = sp.getClientRects()[0]; if (!r) return;
    const x1 = r.left - br.left + 1, x2 = r.right - br.left - 1, y = r.bottom - br.top - 1;
    if (p.classList.contains("g")) { let d = `M${x1} ${y}`; for (let x = x1; x < x2; x += 6) d += ` q1.5 -3 3 0 q1.5 3 3 0`; p.setAttribute("d", d); }
    else p.setAttribute("d", `M${x1} ${y} L${x2} ${y}`);
  });
}

/* the fixes as a strip of chips right under the learner's own bubble (wide screens; phones use Review) */
function addFixList(me) {
  const ul = document.createElement("ul");
  ul.className = "fixes"; ul.setAttribute("aria-label", "Fixes for what you said");
  ul.innerHTML = me._edits.map((e, i) => `<li class="fix" data-i="${i}" data-t="${esc(e.type)}">
      <div class="fix-row">
      <span class="fx-from">${esc(e.from)}</span><svg class="ico sm" aria-hidden="true"><use href="#i-arrow-right"/></svg><span class="fx-to">${esc(toText(e))}</span>
      ${e.why ? `<button class="mini-btn whybtn" type="button" aria-expanded="false" aria-label="Why ${esc(toText(e))}?">Why<svg class="ico sm" aria-hidden="true"><use href="#i-chevron"/></svg></button>` : ""}
      <button class="fix-apply" type="button" aria-label="Apply ${esc(toText(e))}">Apply</button></div>
      <div class="why" hidden>${typeChip(e.type)}<span>${esc(e.why)}</span>
        <div class="thumbs"><button type="button" class="mini-btn askwhy">Ask why</button></div></div></li>`).join("");
  const old = me.querySelector(".fixes"); if (old) old.remove();
  me.querySelector(".bubble").after(ul);
  me._list = ul;
  $$(".fix", ul).forEach(li => {
    const i = +li.dataset.i;
    li.querySelector(".fix-apply").onclick = () => { applyEdit(me, i); nextOpenFix(me); };
    const wb = li.querySelector(".whybtn"), why = li.querySelector(".why");
    if (wb) wb.onclick = () => toggleWhy(wb, why);
    li.addEventListener("pointerenter", () => { const s = edFor(me, i); s && s.classList.add("focus"); });
    li.addEventListener("pointerleave", () => { const s = edFor(me, i); s && !li.contains(document.activeElement) && s.classList.remove("focus"); });
    li.addEventListener("focusin", () => { $$(".ed.focus").forEach(x => x.classList.remove("focus")); const s = edFor(me, i); s && s.classList.add("focus"); });
    li.addEventListener("focusout", () => { const s = edFor(me, i); s && s.classList.remove("focus"); });
    li.querySelector(".askwhy").onclick = () => askWhy(me, i, li);
    if (me._edits[i].state !== "open") markListItem(me, i, me._edits[i].state === "applied" ? "Applied" : "Kept");
  });
  if (!calm()) gsap.from($$(".fix", ul), { y: -8, scale: 0.9, opacity: 0, duration: 0.32, stagger: 0.08, delay: 0.25, ease: "back.out(2)", clearProps: "transform,opacity" });
}
function markListItem(me, i, label) {
  const li = me._list && me._list.querySelector(`.fix[data-i="${i}"]`); if (!li) return;
  li.classList.add(label === "Applied" ? "applied" : "kept");
  const b = li.querySelector(".fix-apply"); b.disabled = true;
  b.innerHTML = label === "Applied" ? `<svg class="ico sm" aria-hidden="true"><use href="#i-check"/></svg>Applied` : esc(label);
}
function nextOpenFix(me) {
  const k = me._edits.findIndex(x => x.state === "open");
  if (k < 0) return;
  const b = me._list && me._list.querySelector(`.fix[data-i="${k}"] .fix-apply`);
  if (b && getComputedStyle(me._list).display !== "none") gsap.delayedCall(0.3, () => b.focus({ preventScroll: true }));
}
function toggleWhy(btn, panel) {
  const open = btn.getAttribute("aria-expanded") !== "true";
  btn.setAttribute("aria-expanded", String(open));
  if (open) { panel.hidden = false; if (!calm()) gsap.fromTo(panel, { height: 0, opacity: 0 }, { height: "auto", opacity: 1, duration: 0.22, ease: "power2.out" }); }
  else if (calm()) panel.hidden = true;
  else gsap.to(panel, { height: 0, opacity: 0, duration: 0.18, onComplete: () => { panel.hidden = true; gsap.set(panel, { clearProps: "height,opacity" }); } });
}
/* the clause that holds the fix, with every fix inside that clause applied, so the example teaches only
   correct English */
function exampleFor(me, e) {
  const text = me._text;
  const parts = text.split(/(?<=[,.;!?])\s+|\s+(?=(?:and|but|because|when|so)\b)/i);
  let pos = 0, clause = text, start = 0;
  for (const part of parts) {
    const at = text.indexOf(part, pos);
    if (e.a >= at && e.a < at + part.length) { clause = part; start = at; break; }
    pos = at + part.length;
  }
  let out = clause;
  me._edits.filter(x => x.a >= start && x.b <= start + clause.length).sort((a, b) => b.a - a.a)
    .forEach(x => { out = out.slice(0, x.a - start) + x.to + out.slice(x.b - start); });
  out = out.replace(/\s{2,}/g, " ").trim().replace(/^(?:and|but|because|when|so)\s+/i, "").replace(/[,;:]$/, "");
  out = out.charAt(0).toUpperCase() + out.slice(1);
  return /[.!?]$/.test(out) ? out : out + ".";
}
function whyAnswer(me, e) { return `${e.why ? e.why + " " : ""}For example: "${exampleFor(me, e)}"`; }
function typeOut(el, full, delay = 0.5) {
  const o = { n: 0 };
  gsap.to(o, { n: full.length, duration: calm() ? 0.01 : Math.min(1.6, full.length * 0.018), delay: calm() ? 0 : delay, ease: "none", onUpdate: () => el.textContent = full.slice(0, Math.round(o.n)) });
}
function askWhy(me, i, li) {
  const e = me._edits[i];
  if (li.querySelector(".thread")) return;
  const q = document.createElement("p"); q.className = "thread q";
  q.textContent = e.to ? `Why "${e.to}" and not "${e.from}"?` : `Why leave out "${e.from}"?`;
  const a = document.createElement("p"); a.className = "thread";
  li.appendChild(q); li.appendChild(a);
  if (!calm()) gsap.from(q, { y: 8, opacity: 0, duration: 0.25 });
  typeOut(a, whyAnswer(me, e));
  if (actor) actor.set("fix");
}
function wireMe(me) {
  $$(".ed", me).forEach(sp => {
    sp.onclick = () => openFixPop(me, +sp.dataset.i);
    sp.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); openFixPop(me, +sp.dataset.i); } };
  });
}
/* The suggestion card. Wide screens: it opens inside the conversation under the learner's bubble, its
   arrow on the word. Phones: a bottom sheet over a light scrim. Arrows step through the open fixes. */
function openFixPop(me, i) {
  const e = me._edits[i], sp = edFor(me, i);
  if (!e || !sp || e.state !== "open") return;
  $$(".tip, .npop").forEach(p => p.remove());
  const sheet = innerWidth < 600;
  let pop = $(".pcard");
  if (pop && (pop._me !== me || pop.classList.contains("sheetmode") !== sheet)) { closeFixPop(pop, true); pop = null; }
  const fresh = !pop;
  const dir = fresh ? 0 : (i > pop._i ? 1 : -1);
  if (!pop) {
    pop = document.createElement("div"); pop.className = "pcard"; pop.setAttribute("role", "dialog");
    if (sheet) {
      pop.classList.add("sheetmode");
      const sc = document.createElement("div"); sc.className = "scrim"; sc.onclick = () => closeFixPop(pop);
      document.body.appendChild(sc); document.body.appendChild(pop); pop._scrim = sc;
      if (!calm()) gsap.fromTo(sc, { opacity: 0 }, { opacity: 1, duration: 0.2 });
    } else me.querySelector(".bubble").after(pop);
  }
  const open = me._edits.map((x, k) => x.state === "open" ? k : -1).filter(k => k >= 0);
  const pos = open.indexOf(i);
  pop.dataset.t = e.type;
  pop.setAttribute("aria-label", `Suggestion ${pos + 1} of ${open.length}: ${e.from} to ${toText(e)}`);
  pop.innerHTML = `<span class="arrow"></span><div class="pc-top">${typeChip(e.type)}
      <div class="pc-nav"><button class="iconbtn prev" type="button" aria-label="Previous fix" ${pos <= 0 ? "disabled" : ""}><svg class="ico"><use href="#i-chevron"/></svg></button><span>${pos + 1} of ${open.length}</span><button class="iconbtn next" type="button" aria-label="Next fix" ${pos >= open.length - 1 ? "disabled" : ""}><svg class="ico"><use href="#i-chevron"/></svg></button></div>
      <button class="iconbtn" type="button" data-x aria-label="Close"><svg class="ico"><use href="#i-x"/></svg></button></div>
    <div class="pc-swap"><span class="fx-from">${esc(e.from)}</span><svg class="ico" aria-hidden="true"><use href="#i-arrow-right"/></svg>
    <button class="b3 pc-apply" type="button" aria-label="Apply: ${esc(toText(e))}"><span class="b3-edge"></span><span class="b3-front"><span class="ok" aria-hidden="true"><svg class="ico"><use href="#i-check"/></svg></span>${esc(toText(e))}<small aria-hidden="true">Apply</small></span></button></div>
    ${e.why ? `<p class="pc-why">${esc(e.why)}</p>` : ""}
    <div class="pc-more"><button class="chip" type="button" data-keep>${trl("Keep mine", "Benimki kalsın")}</button>${e.type !== "spelling" ? `<button class="chip" type="button" data-mis>${trl("I said it right", "Doğru söyledim")}</button>` : ""}<button class="mini-btn" type="button" data-ask>${trl("Ask why", "Nedenini sor")}</button></div>`;
  $$(".ed.focus").forEach(x => x.classList.remove("focus"));
  sp.classList.add("focus");
  pop._me = me; pop._i = i;
  if (!sheet) {
    // slide the card along under the bubble so its arrow can sit on the word
    const r = [...sp.getClientRects()][0] || sp.getBoundingClientRect();
    const br = me.querySelector(".bubble").getBoundingClientRect(), host = pop.parentElement.getBoundingClientRect();
    const cw = pop.offsetWidth, wc = r.left + r.width / 2;
    const left = Math.max(br.left, Math.min(br.right - cw, wc - 70));
    pop.style.marginLeft = Math.max(0, left - host.left) + "px";
    pop.style.setProperty("--ax", Math.max(18, Math.min(cw - 18, wc - left)) + "px");
  }
  const kids = [...pop.children].filter(k => !k.classList.contains("arrow"));
  if (calm()) { if (!sheet) pop.scrollIntoView({ block: "nearest" }); }
  else if (fresh && sheet) gsap.fromTo(pop, { yPercent: 100 }, { yPercent: 0, duration: 0.26, ease: "power3.out" });
  else if (fresh) gsap.fromTo(pop, { height: 0, opacity: 0, marginTop: 0 }, { height: "auto", opacity: 1, marginTop: 12, duration: 0.28, ease: "power3.out", clearProps: "height,marginTop", onComplete: () => pop.isConnected && pop.scrollIntoView({ block: "nearest", behavior: "smooth" }) });
  else gsap.fromTo(kids, { opacity: 0, x: dir * 16 }, { opacity: 1, x: 0, duration: 0.2, stagger: 0.02, ease: "power2.out" });
  const apply = pop.querySelector(".pc-apply");
  apply.onclick = () => {
    pressFx(apply);
    applyEdit(me, i);
    const next = me._edits.findIndex(x => x.state === "open");
    if (next >= 0) gsap.delayedCall(0.3, () => openFixPop(me, next));
    else gsap.delayedCall(0.25, () => closeFixPop(pop));
  };
  const step = d => { const k = open[pos + d]; if (k != null) { SFX.tap(); openFixPop(me, k); } };
  pop.querySelector(".prev").onclick = () => step(-1);
  pop.querySelector(".next").onclick = () => step(1);
  pop.querySelector("[data-x]").onclick = () => closeFixPop(pop);
  const moveOn = label => {
    SFX.tap(); keepEdit(me, i, label);
    const next = me._edits.findIndex(x => x.state === "open");
    if (next >= 0) openFixPop(me, next); else closeFixPop(pop);
  };
  pop.querySelector("[data-keep]").onclick = () => moveOn("Kept");
  const mis = pop.querySelector("[data-mis]"); if (mis) mis.onclick = () => moveOn("Misheard");
  pop.querySelector("[data-ask]").onclick = () => {
    const li = me._list && me._list.querySelector(`.fix[data-i="${i}"]`);
    if (sheet || !li || getComputedStyle(me._list).display === "none") {
      if (pop.querySelector(".thread")) return;
      const q = document.createElement("p"); q.className = "thread q"; q.textContent = e.to ? `Why "${e.to}" and not "${e.from}"?` : `Why leave out "${e.from}"?`;
      const a = document.createElement("p"); a.className = "thread";
      pop.querySelector(".pc-more").before(q, a);
      typeOut(a, whyAnswer(me, e), 0.3);
      if (!calm()) gsap.from(q, { y: 8, opacity: 0, duration: 0.25 });
      return;
    }
    closeFixPop(pop);
    const wb = li.querySelector(".whybtn"); if (wb && wb.getAttribute("aria-expanded") !== "true") toggleWhy(wb, li.querySelector(".why"));
    else if (!wb) li.querySelector(".why").hidden = false;
    askWhy(me, i, li); li.scrollIntoView({ block: "nearest", behavior: calm() ? "auto" : "smooth" });
  };
  apply.focus({ preventScroll: true });
}
function closeFixPop(pop, now) {
  if (!pop || !pop.isConnected) return;
  $$(".ed.focus").forEach(x => x.classList.remove("focus"));
  const sc = pop._scrim;
  const gone = () => { pop.remove(); sc && sc.remove(); };
  if (calm() || now) return gone();
  if (sc) gsap.to(sc, { opacity: 0, duration: 0.18 });
  if (pop.classList.contains("sheetmode")) gsap.to(pop, { yPercent: 100, duration: 0.2, onComplete: gone });
  else gsap.to(pop, { height: 0, opacity: 0, marginTop: 0, paddingTop: 0, paddingBottom: 0, duration: 0.2, ease: "power2.in", onComplete: gone });
}
function keepEdit(me, i, label) {
  const e = me._edits[i]; e.state = "kept";
  const sp = edFor(me, i); sp.classList.add("kept"); sp.removeAttribute("role"); sp.tabIndex = -1;
  drawMarks(me, false);
  markListItem(me, i, label);
  refreshTray(me);
}
/* Apply: strike, the old word folds away, the new word grows in its place */
function applyEdit(me, i, { step = 0 } = {}) {
  const e = me._edits[i]; if (!e || e.state !== "open") return gsap.timeline();
  e.state = "applied";
  const sp = edFor(me, i), old = sp.querySelector(".old");
  const strike = document.createElement("i"); strike.className = "strike"; sp.appendChild(strike);
  const nw = document.createElement("span"); nw.className = "new"; nw.textContent = e.to; sp.appendChild(nw);
  const wNew = nw.offsetWidth;
  sp.removeAttribute("role"); sp.tabIndex = -1; sp.classList.remove("focus");
  const paths = $$(`.marks path[data-i="${i}"]`, me);
  SFX.apply(step);
  const tl = gsap.timeline({
    onUpdate: () => drawMarksPositions(me),
    onComplete: () => { old.remove(); strike.remove(); gsap.set(nw, { clearProps: "width" }); sp.classList.add("applied"); if (!e.to) sp.classList.add("removed"); drawMarks(me, false); }
  });
  if (calm()) tl.set(old, { width: 0, opacity: 0 }).set(nw, { width: wNew, opacity: 1 });
  else {
    gsap.set(nw, { width: 0, opacity: 0 });
    tl.to(strike, { scaleX: 1, duration: 0.12, ease: "power2.out" })
      .to(paths, { stroke: "#2EC4A0", duration: 0.1 }, 0)
      .to([old, strike], { width: 0, opacity: 0, y: 4, duration: 0.22, ease: "power2.in" }, 0.12)
      .fromTo(nw, { width: 0, opacity: 0 }, { width: wNew, opacity: 1, duration: 0.22, ease: "power2.out" }, 0.16)
      .to(paths, { opacity: 0, duration: 0.3 }, 0.2)
      .fromTo(sp, { backgroundColor: "rgba(46,196,160,.45)" }, { backgroundColor: "rgba(46,196,160,0)", duration: 0.6 }, 0.3)
      .fromTo(nw, { y: -6 }, { y: 0, duration: 0.4, ease: "back.out(3)" }, 0.16)
      .add(() => { const r = sp.getBoundingClientRect(); sparkleAt(r.left + r.width / 2, r.top + r.height / 2, "#2EC4A0", 110); }, 0.2);
  }
  const li = me._list && me._list.querySelector(`.fix[data-i="${i}"]`);
  if (li) {
    li.classList.add("applied");
    const btn = li.querySelector(".fix-apply"); btn.disabled = true;
    if (calm()) btn.textContent = "Applied";
    else gsap.timeline().to(btn, { rotationX: 90, duration: 0.12, ease: "power2.in" }).add(() => { btn.innerHTML = `<svg class="ico sm" aria-hidden="true"><use href="#i-check"/></svg>Applied`; }).to(btn, { rotationX: 0, duration: 0.2, ease: "back.out(2)" });
  }
  live(`Applied: ${toText(e)}`);
  refreshTray(me);
  return tl;
}
function refreshTray(me) {
  if (!T) return;
  const open = me._edits.filter(e => e.state === "open").length;
  const tray = $("#tray");
  const isCurrent = T.results.length && T.results[T.results.length - 1].me === me;
  if (tray.hidden || !isCurrent) { countPolished(me); return; }
  $("#applyAll").hidden = open < 2 || me._polishing;
  $("#applyAll .b3-front").innerHTML = trl(phone() ? "Apply all" : `Apply all (${open})`, "Hepsini uygula");
  $("#reviewBtn .b3-front").textContent = `Review ${open}`;
  if (open > 0 && tray.classList.contains("is-fix") && !me._polishing) $("#trayH").textContent = open === 1 ? "1 fix left" : `${open} fixes left`;
  if (open === 0 && tray.classList.contains("is-fix") && !me._polishing) {
    const applied = me._edits.filter(e => e.state === "applied").length;
    $("#trayH").textContent = applied ? "Polished!" : "Kept as you said it";
    $("#trayP").textContent = applied ? `${applied === 1 ? "1 fix" : applied + " fixes"} applied. Your sentence is ready.` : "Fine. Let's keep going.";
    tray.classList.remove("is-fix");
    tray.classList.toggle("is-polished", !!applied);
    $("#reviewBtn").hidden = true;
    $("#trayIco").innerHTML = `<svg viewBox="0 0 32 32"><path d="M7 16.5l6 6L25.5 10"/></svg>`;
    if (!calm()) gsap.fromTo("#trayIco", { scale: 0.4, rotation: -20 }, { scale: 1, rotation: 0, duration: 0.5, ease: "back.out(3)" });
    if (applied) {
      SFX.polished(); SFX.vibrate([10, 30, 10, 30, 20]);
      if (actor && !busy.tts) actor.set("clap", { hold: 2.4 });
      $$(".ed.applied", me).forEach((sp, k) => sp.style.setProperty("--d", k * 0.12 + "s"));
      me.classList.add("shine");
      if (!calm()) {
        const r = $("#trayIco").getBoundingClientRect(); burstAt(r.left + r.width / 2, r.top + r.height / 2, "#2EC4A0");
        gsap.fromTo("#nextQ", { scale: 1 }, { scale: 1.07, duration: 0.32, yoyo: true, repeat: 3, ease: "sine.inOut", delay: 0.9 });
      }
      $("#nextQ").classList.add("nudge");
    }
    if (applied && !me._counted) { countPolished(me); polishedFly(); }
  }
}
/* a sentence counts as polished once all its fixes are handled and at least one was applied */
function countPolished(me) {
  if (me._counted) return;
  const applied = me._edits.filter(e => e.state === "applied").length;
  if (!applied || me._edits.some(e => e.state === "open")) return;
  me._counted = true; T.polished++; T.fixesApplied += applied;
  $("#polishedN").textContent = T.polished; $("#polished").classList.add("has");
}
/* a "+1" pencil badge flies from the tray to the polished counter */
function polishedFly() {
  const r = $("#trayIco").getBoundingClientRect(), target = $("#polished");
  $("#polishedN").textContent = T.polished - 1;
  gsap.delayedCall(0.3, () => flyTo("+1", { left: r.left, top: r.top }, target, "pencil", () => {
    if (!T) return;
    $("#polishedN").textContent = T.polished;
    target.classList.add("has");
    if (!calm()) { gsap.fromTo(target, { scale: 1 }, { scale: 1.22, duration: 0.14, yoyo: true, repeat: 1 }); const t = target.getBoundingClientRect(); burstAt(t.left + t.width / 2, t.top + t.height / 2, "#2EC4A0"); }
  }));
}
/* Apply all: preview first, then one timeline, left to right, with Undo */
function previewAll(me, on) {
  $$(".ed", me).forEach(sp => {
    const e = me._edits[+sp.dataset.i]; if (!e || e.state !== "open") return;
    let s = sp.querySelector(".strike"), g = sp.querySelector(".ghost");
    if (on) {
      if (!s) { s = document.createElement("i"); s.className = "strike"; sp.appendChild(s); }
      if (!g) { g = document.createElement("span"); g.className = "ghost"; g.textContent = e.to; sp.appendChild(g); }
      gsap.to(s, { scaleX: 1, duration: 0.15 }); gsap.fromTo(g, { opacity: 0 }, { opacity: 0.5, duration: 0.2 });
    } else { s && s.remove(); g && g.remove(); }
  });
}
function applyAll(me) {
  const open = me._edits.map((e, i) => e.state === "open" ? i : -1).filter(i => i >= 0);
  if (!open.length || me._polishing) return;
  previewAll(me, false); closePops();
  const before = { html: me.querySelector(".said").innerHTML, states: me._edits.map(e => e.state), polished: T.polished, counted: me._counted, fixes: T.fixesApplied };
  SFX.applyAll();
  me._polishing = true;
  $("#applyAll").hidden = true; $("#reviewBtn").hidden = true;
  $("#trayH").textContent = "Polishing…";
  $("#trayP").textContent = open.length === 1 ? "1 fix" : `${open.length} fixes, one by one.`;
  const chipsShown = me._list && getComputedStyle(me._list).display !== "none";
  const src = $("#applyAll").getBoundingClientRect().width ? $("#applyAll").getBoundingClientRect() : $("#tray .tray-in").getBoundingClientRect();
  const gap = calm() ? 0 : 0.34;
  const tl = gsap.timeline({ onComplete: () => { me._polishing = false; refreshTray(me); } });
  open.forEach((i, k) => {
    const sp = edFor(me, i), e = me._edits[i];
    tl.add(() => {
      if (calm()) { applyEdit(me, i, { step: k }); return; }
      const li = chipsShown && me._list.querySelector(`.fix[data-i="${i}"] .fx-to`);
      const from = li ? li.getBoundingClientRect() : { left: src.left + src.width / 2 - 20, top: src.top };
      const to = sp.getBoundingClientRect();
      const f = document.createElement("span"); f.className = "flyer fixfly"; f.textContent = toText(e);
      $("#flyers").appendChild(f);
      gsap.set(f, { x: from.left, y: from.top, scale: 1 });
      if (li) gsap.to(li.closest(".fix"), { scale: 0.94, duration: 0.1, yoyo: true, repeat: 1 });
      gsap.timeline({ onComplete: () => { f.remove(); applyEdit(me, i, { step: k }); } })
        .to(f, { motionPath: { path: [{ x: from.left, y: from.top }, { x: (from.left + to.left) / 2, y: Math.min(from.top, to.top) - 40 }, { x: to.left, y: to.top }], curviness: 1.3 }, duration: 0.36, ease: "power2.inOut" })
        .to(f, { scale: 1.2, duration: 0.18, yoyo: true, repeat: 1, ease: "sine.inOut" }, 0);
    }, k * gap);
  });
  tl.to({}, { duration: calm() ? 0 : 0.75 });
  // Undo lives inside the tray as its secondary action, with a 6 s timer bar
  const ub = $("#undoBtn");
  ub.hidden = false;
  if (!calm()) gsap.fromTo(ub, { scale: 0.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.3, ease: "back.out(2)", delay: 0.25 });
  gsap.fromTo(ub.querySelector(".bar"), { scaleX: 1 }, { scaleX: 0, duration: 6, ease: "none" });
  if (undoT) undoT.kill();
  const hideUndo = () => { if (undoT) undoT.kill(); undoT = null; if (ub.hidden) return; if (calm()) { ub.hidden = true; return; } gsap.to(ub, { scale: 0.7, opacity: 0, duration: 0.18, onComplete: () => { ub.hidden = true; gsap.set(ub, { clearProps: "all" }); } }); };
  undoT = gsap.delayedCall(6, hideUndo);
  ub.onclick = () => { tl.progress(1); hideUndo(); undoAll(me, before); };
  live(`Applying ${open.length} fixes. Undo is available for a few seconds.`);
}
function undoAll(me, b) {
  me.querySelector(".said").innerHTML = b.html;
  me._edits.forEach((e, i) => e.state = b.states[i]);
  me._counted = b.counted; T.polished = b.polished; T.fixesApplied = b.fixes;
  if (me._list) addFixList(me);
  me.classList.remove("shine"); $("#nextQ").classList.remove("nudge"); $("#tray").classList.remove("is-polished");
  $("#polishedN").textContent = T.polished; $("#polished").classList.toggle("has", T.polished > 0);
  SFX.tap(); live("Fixes undone.");
  wireMe(me); drawMarks(me, true);
  const tray = $("#tray");
  const reopened = me._edits.filter(e => e.state === "open").length;
  if (!tray.hidden) {
    tray.classList.add("is-fix"); $("#trayH").textContent = reopened === 1 ? "1 fix left" : `${reopened} fixes left`; $("#trayP").textContent = "Tap an underlined word, or apply them all.";
    $("#reviewBtn").hidden = false; $("#trayIco").innerHTML = `<svg viewBox="0 0 32 32"><path d="M8 24l3-1 12-12-2-2L9 21zM19 9l4 4"/></svg>`; refreshTray(me);
  }
  if (actor) actor.set("fix", { hold: 3 });
}
const curMe = () => T && T.results.length && T.results[T.results.length - 1].me;
(() => {
  const b = $("#applyAll");
  b.addEventListener("pointerenter", () => { const me = curMe(); if (me && !busy.mic) previewAll(me, true); });
  b.addEventListener("pointerleave", () => { const me = curMe(); if (me) previewAll(me, false); });
  b.addEventListener("focus", () => { const me = curMe(); if (me && !busy.mic) previewAll(me, true); });
  b.addEventListener("blur", () => { const me = curMe(); if (me) previewAll(me, false); });
  b.onclick = () => { const me = curMe(); if (me) applyAll(me); };
})();
$("#reviewBtn").onclick = () => { const me = curMe(); if (!me) return; const i = me._edits.findIndex(e => e.state === "open"); if (i >= 0) openFixPop(me, i); };
$("#nextQ").onclick = () => run(nextQuestion());

/* ============================================================
   FINISH: the celebration
   ============================================================ */
let doneActor = null, doneTl = null, celeAnim = null, burstData = null;
fetch("assets/lottie/confetti-burst.json").then(r => r.ok ? r.json() : null).then(d => { burstData = d; }).catch(() => {});
function buildDone() {
  const isLesson = T.kind === "lesson";
  const answered = T.results.length;
  const totalEdits = T.results.reduce((n, r) => n + r.edits.length, 0);
  const pips = (on, n) => `<span class="pips" aria-hidden="true">${Array.from({ length: n }, (_, k) => `<i class="${k < on ? "on" : ""}"></i>`).join("")}</span>`;
  const card = (icon, sc, n, label, extra = "", id = "") => `<div class="stat" style="--sc:var(--${sc});--sl:var(--${sc}-lip);--si:var(--${sc}-ink)"><span class="st-i"><svg class="ico"><use href="#${icon}"/></svg></span><div><p class="st-n"${id ? ` id="${id}"` : ""}>${n}</p><p class="st-l">${label}</p>${extra}</div></div>`;
  const fixes = T.fixesApplied;
  const fixSub = totalEdits === 0 ? "" : fixes ? `<p class="st-k">in ${T.polished === 1 ? "1 sentence" : T.polished + " sentences"}</p>` : `<p class="st-k">you kept your own words</p>`;
  $("#stats").innerHTML =
    card("i-chat", "s2", isLesson ? `${Math.min(answered, T.total)}/${T.total}` : String(answered), isLesson ? "questions answered" : answered === 1 ? "answer" : "answers", isLesson ? pips(Math.min(answered, T.total), T.total) : "") +
    card("i-pencil", "s4", "0", totalEdits === 0 ? "nothing to fix" : fixes === 1 ? "fix applied" : "fixes applied", fixSub, "polCount") +
    (T.vocab.length ? card("i-bag", "s1", `0/${T.vocab.length}`, "key words used", pips(T.used.size, T.vocab.length), "bagCount") : "");
  $("#doneWords").innerHTML = T.vocab.map(w => `<li class="${T.used.has(w) ? "" : "miss"}">${esc(w)}</li>`).join("");
  $("#doneWords").hidden = !T.vocab.length;
  // each answer as the learner left it: applied fixes struck and replaced, kept ones named as kept
  $("#turnList").innerHTML = T.results.map(r => {
    const applied = r.edits.filter(e => e.state === "applied"), other = r.edits.filter(e => e.state !== "applied");
    const fixed = applied.length > 0;
    let body = "", pos = 0;
    applied.slice().sort((a, b) => a.a - b.a).forEach(e => { body += esc(r.text.slice(pos, e.a)) + `<s>${esc(e.from)}</s>${e.to ? ` <ins>${esc(e.to)}</ins>` : ""}`; pos = e.b; });
    body += esc(r.text.slice(pos));
    const note = fixed ? esc(applied[0].why) : other.length ? `Suggested: ${other.map(e => `${esc(e.from)} → ${esc(toText(e))}`).join(", ")}. You kept yours.` : "";
    return `<li class="${fixed ? "fixd" : ""}"><svg class="t-ico" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="11.5"/>${fixed ? `<path d="M8 17l2.5-.8 7-7-1.7-1.7-7 7z"/>` : `<path d="M7.5 13.5l3.6 3.6 7.4-7.6"/>`}</svg><span><span class="t-b">${body}</span>${note ? `<span class="t-why">${note}</span>` : ""}</span></li>`;
  }).join("");
  $("#turnsH").hidden = !T.results.length;
  $("#doneTitle").textContent = isLesson ? (totalEdits === 0 ? "Perfect lesson!" : "Lesson done!") : "Nice chat!";
  if (!doneActor || doneActor.key !== T.partner) { dropActor(doneActor); doneActor = makeActor($("#doneActor"), T.partner); }
  return { isLesson, totalEdits };
}
/* built while the last reply is spoken: the summary, and the confetti Lottie parsed ahead */
function prepDone() {
  if (!T || T._prepped) return;
  T._prepped = true; buildDone();
  if (!calm() && burstData && window.lottie && !celeAnim) celeAnim = lottie.loadAnimation({ container: $("#celeBurst"), renderer: "svg", loop: false, autoplay: false, animationData: burstData, rendererSettings: { preserveAspectRatio: "xMidYMid slice" } });
}
/* The finish. The title, confetti and the partner cheering; then the key words used count up and fly into
   the key words count; then the lesson ticks over on the row of lessons and flies into the lessons
   count. Every number is real. Then the cards fill in. Tapping skips to the end. */
async function finishSession() {
  stopSpeech();
  setMic("partner");
  const info = buildDone();
  const { isLesson } = info;
  const all = lessonOrder();
  const words0 = wordsUsedTotal(), lessons0 = all.filter(l => progress()[l.id]).length;
  const wasDone = isLesson && !!progress()[T.id];
  if (isLesson) saveLessonResult(T.id, { completedAt: new Date().toISOString(), corrections: T.corrections, wordsUsed: T.used.size });
  const words1 = wordsUsedTotal(), lessons1 = all.filter(l => progress()[l.id]).length;
  syncHud();
  const next = isLesson ? nextLesson() : null;
  T.next = next;
  const d = $("#done"); d.hidden = false; $("#doneScroll").scrollTop = 0;
  $("#doneWordsN").textContent = words0; $("#doneLessonsN").textContent = lessons0; $("#doneLessonsOf").textContent = "/" + all.length;
  $("#doneLessons").hidden = !isLesson; $("#doneWordsHud").hidden = !isLesson;
  $("#doneNext .b3-front").innerHTML = isLesson ? `${next ? esc(phone() ? "Next lesson" : `Next: ${next.title}`) : "Back to the path"}<svg class="ico"><use href="#i-arrow-right"/></svg>` : `Talk again<svg class="ico"><use href="#i-arrow-right"/></svg>`;
  $("#doneBack").textContent = isLesson ? "Back to the path" : "Close";
  $("#doneAgain").hidden = !isLesson;
  const unused = T.vocab.filter(w => !T.used.has(w));
  const summary = (T.summary || "").trim() || (isLesson
    ? `You answered all ${T.total} questions. ${unused.length ? `Next time, try the word "${unused[0]}".` : "You used every key word."} Look back at the corrections, and try the key words you missed in the next lesson.`
    : `Good talk! You gave ${T.results.length} ${T.results.length === 1 ? "answer" : "answers"}.`);
  $("#doneSay").textContent = "";
  const fixes = T.fixesApplied, used = T.used.size, answered = T.results.length;
  // the big number: key words used, or the answers given when no key word was used
  const showWords = isLesson && T.vocab.length && used > 0;
  const big = showWords ? used : answered;
  $("#celeXpN").textContent = "+0";
  $("#celeXpL").textContent = showWords ? (big === 1 ? "key word" : "key words") : (big === 1 ? "answer" : "answers");
  $("#celeXp use").setAttribute("href", showWords ? "#i-bag" : "#i-chat");
  $("#celeStreakN").textContent = lessons0;
  $("#celeStreakL").textContent = `of ${all.length} lessons done`;
  $("#celeDots").innerHTML = all.map(l => `<i class="${progress()[l.id] && (l.id !== T.id || wasDone) ? "on" : ""}${l.id === T.id ? " now" : ""}"></i>`).join("");
  const lessonsLive = `${lessons1} of ${all.length} lessons done.`;
  const setFinal = () => {
    d.classList.remove("is-hero");
    $("#doneWordsN").textContent = words1; $("#doneLessonsN").textContent = lessons1;
    const pc = $("#polCount"); if (pc) pc.textContent = fixes;
    const bc = $("#bagCount"); if (bc && T) bc.textContent = `${used}/${T.vocab.length}`;
    $("#doneSay").textContent = summary;
    gsap.set("#cele", { autoAlpha: 0 });
  };
  if (doneTl) doneTl.kill();
  live($("#doneTitle").textContent + " " + (isLesson ? lessonsLive : ""));
  if (calm()) {
    gsap.set(["#done", "#doneTitle", ".done-bar", ".done-top .hud", ".done-hero", ".stat", "#doneWords li", "#turnsH", "#turnList li", ".done-say"], { clearProps: "transform,opacity,visibility" });
    setFinal(); gsap.set("#doneSkip", { opacity: 0 });
    doneActor.set("good", { hold: 2 }); SFX.fanfare();
    doneTl = gsap.timeline();
    $("#doneNext").focus({ preventScroll: true });
    return;
  }
  d.classList.add("is-hero");
  gsap.set("#cele", { autoAlpha: 1 });
  gsap.set(["#celeXp", "#celeStreak"], { autoAlpha: 0 });
  gsap.set([".stat", "#doneWords li", "#turnsH", "#turnList li", ".done-say"], { opacity: 0 });
  const tl = doneTl = gsap.timeline();
  tl.add(() => { doneActor.set("cheer", { hold: 1.6 }); SFX.fanfare(); celeBurst(); }, 0)
    .fromTo(d, { opacity: 0 }, { opacity: 1, duration: 0.25 }, 0)
    .fromTo("#doneTitle", { scale: 0.2, opacity: 0, rotation: -6 }, { scale: 1, opacity: 1, rotation: 0, duration: 0.6, ease: "back.out(2.4)" }, 0.1)
    .fromTo("#doneActor", { y: 120, scale: 0.6, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.55, ease: "back.out(1.8)" }, 0.15)
    .fromTo(".done-top .hud", { y: -20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, stagger: 0.08, ease: "back.out(2)" }, 0.3)
    .fromTo(".done-bar", { yPercent: 100 }, { yPercent: 0, duration: 0.4, ease: "power3.out" }, 0.4);
  const xo = { v: 0 }; let lastTick = -1;
  tl.fromTo("#celeXp", { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 1, scale: 1, duration: 0.4, ease: "back.out(2.5)" }, 0.85)
    .to(xo, { v: big, duration: Math.min(1, 0.25 + big * 0.14), ease: "power1.out", onUpdate: () => { const v = Math.round(xo.v); $("#celeXpN").textContent = "+" + v; if (v !== lastTick) { lastTick = v; if (v) SFX.tick(v); } } }, 0.95)
    .to("#celeXp", { scale: 1.15, duration: 0.14, yoyo: true, repeat: 1, ease: "power2.out" }, 1.95)
    .add(() => { doneActor.set("good", { hold: 2.2 }); }, 1.95)
    .add(() => {
      if (showWords) flyHud("#celeXp", "#doneWordsHud", () => {
        const o = { v: words0 };
        gsap.to(o, { v: words1, duration: 0.5, ease: "power2.out", onUpdate: () => $("#doneWordsN").textContent = Math.round(o.v) });
        SFX.keyword(3);
      });
      else gsap.to("#celeXp", { autoAlpha: 0, y: -20, duration: 0.3 });
    }, 2.35);
  if (isLesson) {
    tl.fromTo("#celeStreak", { autoAlpha: 0, y: 60, scale: 0.85 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.45, ease: "back.out(1.8)" }, 2.8)
      .fromTo("#celeDots i", { scale: 0.3, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.25, stagger: 0.03, ease: "back.out(2.5)" }, 2.95)
      .add(() => {
        const dot = $("#celeDots i.now");
        if (dot && !wasDone) {
          dot.classList.add("on");
          gsap.fromTo(dot, { scale: 2.2 }, { scale: 1, duration: 0.5, ease: "back.out(3)" });
          const r = dot.getBoundingClientRect(); burstAt(r.left + r.width / 2, r.top + r.height / 2, "#2EC4A0");
        }
        const el = $("#celeStreakN");
        if (lessons1 !== lessons0) {
          gsap.timeline().to(el, { yPercent: -70, opacity: 0, duration: 0.16, ease: "power2.in" }).add(() => el.textContent = lessons1)
            .fromTo(el, { yPercent: 70, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.3, ease: "back.out(2.5)" })
            .to(el, { scale: 1.2, duration: 0.16, yoyo: true, repeat: 1, ease: "sine.inOut" });
        }
        SFX.lesson();
      }, 3.5)
      .add(() => flyHud("#celeStreak", "#doneLessons", () => { $("#doneLessonsN").textContent = lessons1; SFX.clean(2); }), 4.55);
  }
  const t4 = isLesson ? 5.0 : 3.0;
  tl.add(() => {
    const els = ["#doneTitle", "#doneActor"].map(q => $(q));
    const first = els.map(e => e.getBoundingClientRect());
    d.classList.remove("is-hero");
    els.forEach((e, k) => {
      const last = e.getBoundingClientRect();
      gsap.fromTo(e, { x: first[k].left - last.left, y: first[k].top - last.top, scale: first[k].width / Math.max(1, last.width), transformOrigin: "0 0" }, { x: 0, y: 0, scale: 1, duration: 0.6, ease: "power3.inOut", clearProps: "transform" });
    });
    gsap.to("#cele", { autoAlpha: 0, duration: 0.3 });
  }, t4)
    .to(".done-say", { opacity: 1, duration: 0.3 }, t4 + 0.45)
    .add(() => typeSummary(summary), t4 + 0.5)
    .fromTo(".stat", { y: 30, scale: 0.85, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: 0.42, stagger: 0.12, ease: "back.out(1.6)" }, t4 + 0.5)
    .fromTo(".stat .pips i.on", { scale: 0 }, { scale: 1, duration: 0.25, stagger: 0.04, ease: "back.out(3)" }, t4 + 0.8);
  const pc = { n: 0 };
  tl.to(pc, { n: fixes, duration: Math.max(0.2, fixes * 0.15), ease: "none", onUpdate() { const el = $("#polCount"); const v = Math.round(pc.n); if (el && el.textContent !== String(v)) { el.textContent = v; SFX.tap(); gsap.fromTo(el, { scale: 1.4 }, { scale: 1, duration: 0.2 }); } } }, t4 + 0.9);
  const bag = $("#bagCount");
  let bagN = 0;
  $$("#doneWords li").forEach((li, i) => tl.fromTo(li, { scale: 1.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.25, ease: "back.out(2)" }, t4 + 1.0 + i * 0.08));
  $$("#doneWords li:not(.miss)").forEach((li, i) => tl.add(() => {
    if (!bag || !T) return;
    const r = li.getBoundingClientRect();
    flyTo(li.textContent, { left: r.left, top: r.top }, bag.closest(".stat"), "kw", () => { if (!T) return; bagN++; bag.textContent = `${bagN}/${T.vocab.length}`; SFX.keyword(bagN); gsap.fromTo(bag, { scale: 1.35 }, { scale: 1, duration: 0.25, ease: "back.out(3)" }); });
  }, t4 + 1.5 + i * 0.16));
  tl.fromTo("#turnsH", { opacity: 0 }, { opacity: 1, duration: 0.3 }, t4 + 1.9)
    .fromTo("#turnList li", { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, stagger: 0.06, ease: "power2.out" }, t4 + 1.95)
    .fromTo("#turnList li > svg path", { strokeDasharray: 30, strokeDashoffset: 30 }, { strokeDashoffset: 0, duration: 0.4, stagger: 0.06 }, t4 + 2.05)
    .to("#doneSkip", { opacity: 0, duration: 0.3 }, t4 + 2.4)
    .eventCallback("onComplete", () => { setFinal(); });
  gsap.set("#doneSkip", { opacity: 1 });
  $("#doneNext").focus({ preventScroll: true });
}
function flyHud(fromSel, toSel, onLand) {
  const f = $(fromSel), to = $(toSel);
  const fr = f.getBoundingClientRect(), tr = to.getBoundingClientRect();
  const dx = tr.left + tr.width / 2 - (fr.left + fr.width / 2), dy = tr.top + tr.height / 2 - (fr.top + fr.height / 2);
  SFX.whoosh();
  gsap.timeline({ onComplete: () => { gsap.set(f, { autoAlpha: 0, clearProps: "x,y,scale" }); burstAt(tr.left + tr.width / 2, tr.top + tr.height / 2, getComputedStyle(to).color); gsap.fromTo(to, { scale: 1 }, { scale: 1.25, duration: 0.14, yoyo: true, repeat: 1 }); onLand && onLand(); } })
    .to(f, { motionPath: { path: [{ x: 0, y: 0 }, { x: dx * 0.4, y: dy * 0.2 - 60 }, { x: dx, y: dy }], curviness: 1.2 }, scale: Math.max(0.12, tr.height / fr.height), duration: 0.55, ease: "power2.in" });
}
function celeBurst() {
  if (calm()) return;
  if (!celeAnim && burstData && window.lottie) celeAnim = lottie.loadAnimation({ container: $("#celeBurst"), renderer: "svg", loop: false, autoplay: false, animationData: burstData, rendererSettings: { preserveAspectRatio: "xMidYMid slice" } });
  if (celeAnim) celeAnim.goToAndPlay(0, true);
  gsap.delayedCall(0.3, confettiFx);
}
function typeSummary(text) {
  const el = $("#doneSay"); const o = { n: 0 };
  if (calm()) { el.textContent = text; return; }
  gsap.to(o, { n: text.length, duration: Math.min(1.6, text.length * 0.012), ease: "none", onUpdate: () => { el.textContent = text.slice(0, Math.round(o.n)); if (doneActor) doneActor.speakFrame(Math.abs(Math.sin(o.n * 0.9)) * 0.8, text[Math.round(o.n)] || ""); }, onComplete: () => doneActor && doneActor.setMouth("smile") });
}
$("#done").addEventListener("click", e => { if (doneTl && doneTl.isActive() && !e.target.closest("button")) skipDone(); });
function skipDone() {
  doneTl.progress(1);
  $("#done").classList.remove("is-hero");
  gsap.set("#cele", { autoAlpha: 0 });
  gsap.set(["#doneTitle", "#doneActor", ".stat", "#doneWords li", "#turnsH", "#turnList li", ".done-say"], { clearProps: "transform,opacity" });
}
$("#doneNext").onclick = () => {
  const t = T;
  if (!t) return go("home");
  if (t.kind === "free") { endTalk(false); return startFreeTalk(); }
  const next = t.next;
  endTalk(false);
  if (next) startLesson(next.id); else go("home", { force: true });
};
$("#doneBack").onclick = () => { endTalk(false); go("home", { force: true }); };
$("#doneAgain").onclick = () => { const id = T && T.id; endTalk(false); if (id) startLesson(id); };
SCREEN_LEAVE.done = null;
/* confetti: canvas-confetti (ISC), two side cannons in SpeakUp's palette, fewer pieces on small or slow
   devices */
const confettiFx = (() => {
  const make = window.confetti && window.confetti.create ? window.confetti.create($("#confetti"), { resize: true, useWorker: false }) : null;
  const cols = ["#FFB627", "#3AA8F5", "#F0628A", "#2EC4A0", "#FFFFFF"];
  const burst = () => {
    if (!make || calm()) return;
    const small = innerWidth < 700 || (navigator.hardwareConcurrency || 8) <= 4;
    [[0, 60], [1, 120]].forEach(([x, angle]) => make({ particleCount: small ? 45 : 100, angle, spread: 58, startVelocity: small ? 55 : 72, origin: { x, y: 0.82 }, colors: cols, ticks: 260, scalar: small ? 0.9 : 1.1, gravity: 1.1 }));
    gsap.delayedCall(0.45, () => make({ particleCount: small ? 24 : 60, spread: 100, startVelocity: 38, origin: { x: 0.5, y: 0.32 }, colors: cols, shapes: ["star", "circle"], ticks: 220, scalar: 1.2 }));
  };
  burst.clear = () => { if (make) make.reset(); };
  return burst;
})();
