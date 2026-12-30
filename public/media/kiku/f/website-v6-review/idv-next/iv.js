/* Identity verification family (idv-next): the phone's screens, the step lists, the console pieces' second state, the face-match
   threshold, the copy button and the follow-ups story. No library; class toggles, transform and opacity only. Reduced motion: nothing
   plays by itself, states still change on a click. The bento stages (hero ID, liveness) run from bento.js. */
(() => {
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const once = (el, fn, threshold = .45) => new IntersectionObserver(([en], o) => { if (en.isIntersecting) { o.disconnect(); fn(); } }, { threshold }).observe(el);

  /* a phone: one iframe (or drawn screen) per screen, cross-faded; a selfie screen fills its logo sticks, the last screen draws its tick */
  const phone = (root) => {
    const frames = $$(".iv-scr-cv>[data-screen]", root);
    const fill = (f) => { const d = f.tagName === "IFRAME" && f.contentDocument; if (!d) return;
      d.querySelector("[data-hp-ring]")?.animate({ "--hp-a": ["0deg", "420deg"] }, { duration: RM ? 0 : 2000, delay: RM ? 0 : 500, easing: "cubic-bezier(.65,0,.35,1)", fill: "both" });
      const v = d.querySelector("video"); if (v && !RM) { v.currentTime = 0; v.play?.().catch(() => {}); }
      const c = d.querySelector("[data-hp-check]"); if (c) { c.classList.remove("go"); void c.getBoundingClientRect(); c.classList.add(RM ? "done" : "go"); } };
    const waiting = frames.filter((f) => f.dataset.src);
    const warm = () => { const f = waiting.shift(); if (f && !f.src) f.src = f.dataset.src; };   // the next screen, once the one before has loaded
    frames.forEach((f) => f.tagName === "IFRAME" && f.addEventListener("load", () => { root._onload?.(f); f.classList.contains("on") && fill(f); if (f.src) warm(); }));
    return (name) => frames.forEach((f) => { const on = f.dataset.screen === name, was = f.classList.contains("on");
      if (on && !f.src && f.dataset.src) f.src = f.dataset.src;
      f.classList.toggle("was", !on && was); f.classList.toggle("on", on); if (on && !was) fill(f); });   // .was: the screen leaving in a push (the hero's and the flow's phones)
  };

  /* a step list: press to pick; the pressed step's line also shows under the row on phones */
  const stepper = (box, onPick) => {
    const steps = $$(".iv-step", box), line = box.querySelector(".iv-step-line");
    const set = (i) => { steps.forEach((s, k) => { s.classList.toggle("on", k === i); s.setAttribute("aria-pressed", k === i); });
      if (line) line.textContent = steps[i].querySelector(".iv-step-t>span").textContent; onPick(i); };
    return { steps, set };
  };

  /* the flow: a step plays its screens; the first time it is seen, it walks through all four once (2.6 s a screen), then holds */
  $$("[data-iv-flow]").forEach((box) => {
    const show = phone(box); let t = 0, t2 = 0, auto = !RM;
    // the hero's camera screen in this phone: a still of the card the hero has on show; the lens focuses, "Hold still...", then the shot
    const ph = box.querySelector(".ivf"), scan = ph?.querySelector(".ivh-scan");
    const lite = (n) => ph && ph.toggleAttribute("data-lite", !/^(scan|i-selfcam)$/.test(n));
    const shoot = () => { if (!scan) return; const im = document.querySelector("[data-ivh] .bn-stage .bn-id-fr img"), u = im && (im.currentSrc || im.getAttribute("src") || im.dataset.src);
      if (u) scan.querySelector(".ivf-card").src = u; const d = document.querySelector("[data-ivh] .ivh-scan .ivh-s-d")?.textContent; if (d) scan.querySelector(".ivh-s-d").textContent = d;
      scan.classList.remove("go", "ok"); void scan.offsetWidth; scan.classList.add("go"); clearTimeout(t2); if (RM) scan.classList.add("ok"); else t2 = setTimeout(() => scan.classList.add("ok"), 1600); };
    lite("i-docsel");
    const st = stepper(box, (i) => { clearTimeout(t); const list = st.steps[i].dataset.screens.split(","); let k = 0;
      const last = i === st.steps.length - 1, ms = (list.length - 1) * 2600 + (last ? 0 : 3000);   // the rail fills for as long as the step plays
      st.steps[i].style.setProperty("--dur", auto && !RM && ms ? ms + "ms" : ".45s"); st.steps[i].style.setProperty("--ease", auto && !RM && ms ? "linear" : "");
      const run = () => { show(list[k]); lite(list[k]); if (list[k] === "scan") shoot(); if (++k < list.length && !RM) t = setTimeout(run, 2600);
        else if (auto && i < st.steps.length - 1) t = setTimeout(() => st.set(i + 1), 3000); };
      run(); });
    st.steps.forEach((s, i) => s.addEventListener("click", () => { auto = false; st.set(i); }));
    if (auto) once(box, () => st.set(0));
  });

  /* console pieces: the rest of the rows and the second words on hover (mouse), tap (touch) or focus. The tile keeps the height of
     its richer state, so nothing around it moves. */
  const more = $$("[data-iv-more]");
  const sizes = () => { more.forEach((t) => { t.style.minHeight = ""; t._was = t.classList.contains("on"); t.classList.add("on", "bn-w-msr"); });
    const h = more.map((t) => t.offsetHeight);
    more.forEach((t, i) => { t.classList.toggle("on", t._was); t.style.minHeight = h[i] + "px"; requestAnimationFrame(() => t.classList.remove("bn-w-msr")); }); };
  if (more.length) { sizes(); new ResizeObserver(() => { clearTimeout(sizes._t); sizes._t = setTimeout(sizes, 120); }).observe(document.body); document.fonts?.ready.then(sizes); }
  more.forEach((t) => {
    t.addEventListener("pointerenter", (e) => e.pointerType === "mouse" && t.classList.add("on"));
    t.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && !t.contains(document.activeElement) && t.classList.remove("on"));
    t.addEventListener("click", (e) => { if (e.pointerType !== "mouse" && !e.target.closest("button,a,.cz-bd")) t.classList.toggle("on"); });
    t.addEventListener("focusin", () => t.classList.add("on"));
    t.addEventListener("focusout", (e) => !t.contains(e.relatedTarget) && !t.matches(":hover") && t.classList.remove("on"));
  });

  /* the result (16 Dec): the switch sets the sheet's outcome. Click, or arrow keys inside the switch. The first time it is seen it shows the
     three outcomes once and comes back to Approved; any touch stops that for good. Each change pulses the Webhook line's event name. */
  $$("[data-rsx]").forEach((box) => {
    const btns = $$(".rsx-seg button", box), keys = btns.map((b) => b.dataset.s), ping = document.querySelector("#result .iv-ways li:first-child code");
    let demo = [], stopped = false;
    const stop = () => { stopped = true; demo.forEach(clearTimeout); };
    const seg = box.querySelector(".rsx-seg"), fit = () => { const b = btns[keys.indexOf(box.dataset.s)]; seg.style.setProperty("--x", b.offsetLeft + "px"); seg.style.setProperty("--w", b.offsetWidth + "px"); };
    new ResizeObserver(fit).observe(seg); document.fonts?.ready.then(fit);
    const set = (n, user) => { if (user) stop();
      box.dataset.s = keys[n]; fit();
      btns.forEach((b, i) => { b.setAttribute("aria-checked", i === n); b.tabIndex = i === n ? 0 : -1; });
      if (ping && !RM) { ping.classList.add("rsx-ping"); setTimeout(() => ping.classList.remove("rsx-ping"), 260); } };
    btns.forEach((b, i) => b.addEventListener("click", () => set(i, true)));
    box.querySelector(".rsx-seg").addEventListener("keydown", (e) => { const d = /Arrow(Right|Down)/.test(e.key) ? 1 : /Arrow(Left|Up)/.test(e.key) ? -1 : 0; if (!d) return;
      e.preventDefault(); const n = (keys.indexOf(box.dataset.s) + d + 3) % 3; set(n, true); btns[n].focus(); });
    box.addEventListener("pointerdown", stop);
    if (!RM) once(box, () => { if (!stopped) demo = [[1500, 1], [3700, 2], [5900, 0]].map(([t, n]) => setTimeout(() => stopped || set(n), t)); }, .6);
  });

  /* the flag ring (16 Dec, fifth build), measured on the reference at t = 0.75, 2.6, 4.5 and 6.4 s. D = coin diameter, t = the coin's angle,
     z = sin t (1 front, -1 back). Position: x = -cos t * Rx, neighbours 0.95 D apart at the front, so the cluster is compact and overlapping;
     y = -sin 2t * 0.25 D: a figure of eight, so a coin comes in high at the front left, sinks as it crosses to the right, goes behind, and
     crosses back high on the right and low on the left (the up-down zig-zag). Size 0.72 (back) to 1 (front). It rolls like a coin, about
     -16 degrees on the left to +16 on the right, each a little off. Back half: the soft copy. Front passes at 0.5 D a second.
     Landing: arrives fast and tight, opens and slows to that pace in about a second and a half. No pointer effect (Francesc, 16 Dec).
     Runs only while its sheet is shown and on screen; reduced motion: one frame. */
  $$("[data-ring]").forEach((ring) => {
    const coins = $$(".cvx-coin", ring), N = coins.length, pane = ring.closest("section"), orbit = ring.querySelector(".cvx-orbit");
    let a = .5, v = 0, vb = .28, last = 0, raf = 0, seen = false, land = 1;
    const draw = () => { const W = ring.clientWidth, D = coins[0].offsetWidth || 104, e = 1 - Math.pow(1 - land, 3);
      const Rx = Math.min(1.1 * D * N / (2 * Math.PI), W / 2 - D * .5) * (.9 + .1 * e); vb = .5 * D / Rx;   /* 1.1 D apart: neighbours clear each other, also while it lands (Francesc, 16 Dec) */
      coins.forEach((c, i) => { const t = a + i / N * Math.PI * 2, z = Math.sin(t), d = (z + 1) / 2, k = d * d * (3 - 2 * d), s = (.72 + .28 * k) * (.88 + .12 * e);
        const x = -Math.cos(t) * Rx, y = -Math.sin(2 * t) * D * .25 + z * D * .04, roll = -Math.cos(t) * 16 + Math.sin(i * 2.4) * 6;
        c.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${roll.toFixed(2)}deg) scale(${s.toFixed(3)})`;
        c.style.zIndex = Math.round(d * 100); c.style.opacity = e.toFixed(3); c.style.setProperty("--g", (50 + Math.cos(t + i * .5) * 58).toFixed(1) + "%"); c.style.setProperty("--h", (34 + Math.sin(2 * t + i * .5) * 22).toFixed(1) + "%");
        const f = Math.min(1, Math.max(0, (.62 - d) / .5)), q = f * f * (3 - 2 * f);   /* focus falls off smoothly with depth: sharp in front, 9 % of D at the very back, and lighter there */
        c.style.filter = q > .01 ? `blur(${(q * D * .09).toFixed(2)}px) brightness(${(1 + q * .1).toFixed(3)})` : ""; });
      const mb = Math.max(0, Math.abs(v) - 1) * .5; orbit.style.filter = mb > .05 ? `blur(${mb.toFixed(2)}px)` : ""; };
    const step = (now) => { const dt = Math.min(64, now - (last || now)) / 1000; last = now;
      land = Math.min(1, land + dt / 1.1); v += (vb - v) * (1 - Math.exp(-dt / .5)); a += v * dt; draw();
      raf = seen && pane.classList.contains("is") ? requestAnimationFrame(step) : 0; if (!raf) last = 0; };
    const go = (fresh) => { if (RM || !seen || !pane.classList.contains("is")) return; if (fresh && !raf) { land = 0; v = 2.6; } if (!raf) raf = requestAnimationFrame(step); };
    draw(); new ResizeObserver(draw).observe(ring);
    if (RM) return;
    new IntersectionObserver(([en]) => { const was = seen; seen = en.isIntersecting; if (seen && !was) go(true); }, { threshold: .25 }).observe(ring);
    new MutationObserver(() => go(true)).observe(pane, { attributes: true, attributeFilter: ["class"] });
  });

  /* the non-document lookup, played with DS components (16 Dec). The script only switches the components' own states, so the DS's own transitions
     do the moving: focus (label floats, focus ring) -> typed, one character every 95 ms in a 4-4-3 rhythm (dots: no number is invented) -> blur ->
     the chip In progress (DS pulse) -> Approved -> the compared fields one by one (140 ms apart) -> rest -> one fade -> again (8.6 s).
     Runs only while its sheet is shown and on screen; reduced motion: the finished state, untouched. */
  $$("[data-nd]").forEach((nd) => {
    if (RM) { const i = nd.querySelector(".dd-ctl-input"); i.value = "\u2022\u2022\u2022\u2022 \u2022\u2022\u2022\u2022 \u2022\u2022\u2022"; i.parentElement.classList.add("is-filled"); return; }
    const pane = nd.closest("section"), ctl = nd.querySelector(".dd-ctl"), inp = ctl.querySelector("input"), st = nd.querySelector(".cvx-nd-st"), chip = st.firstElementChild, rows = $$(".cvx-nd-cmp .dd-cx-kv-r", nd);
    const TXT = "\u2022\u2022\u2022\u2022 \u2022\u2022\u2022\u2022 \u2022\u2022\u2022"; let timers = [], on = false, seen = false;
    const at = (ms, f) => timers.push(setTimeout(f, ms));
    const reset = () => { inp.value = ""; ctl.classList.remove("is-focus", "is-filled"); st.classList.remove("on"); rows.forEach((r) => r.classList.remove("on")); chip.className = "dd-cx-st is-progress has-pulse"; };
    const play = () => { timers.forEach(clearTimeout); timers = []; reset(); nd.classList.add("play"); nd.classList.remove("out");
      at(500, () => ctl.classList.add("is-focus"));
      [...TXT].forEach((c, i) => at(900 + i * 95, () => { inp.value = TXT.slice(0, i + 1); ctl.classList.add("is-filled"); }));
      at(2350, () => ctl.classList.remove("is-focus"));
      at(2600, () => st.classList.add("on"));
      at(3900, () => { chip.className = "dd-cx-st is-approved"; });
      rows.forEach((r, i) => at(4250 + i * 140, () => r.classList.add("on")));
      at(8000, () => nd.classList.add("out"));
      at(8600, () => on && play()); };
    const live = () => { const go = seen && pane.classList.contains("is") && !document.hidden; if (go === on) return; on = go; timers.forEach(clearTimeout); timers = []; if (on) play(); };
    new IntersectionObserver(([en]) => { seen = en.isIntersecting; live(); }, { threshold: .2 }).observe(nd);
    new MutationObserver(live).observe(pane, { attributes: true, attributeFilter: ["class"] }); document.addEventListener("visibilitychange", live);
  });

  /* coverage (16 Dec): the three ways are a switch for the sheet beside them. Click or arrow keys. Sheets that are not shown are inert.
     The first time it is seen it shows each way once and returns to the first; any touch stops that. */
  $$("[data-cvx]").forEach((box) => {
    const btns = $$(".cvx-ways button", box), keys = btns.map((b) => b.dataset.w), panes = $$(".cvx-card>section", box);
    let demo = [], stopped = false;
    const stop = () => { stopped = true; demo.forEach(clearTimeout); };
    const set = (n, user) => { if (user) stop(); box.dataset.w = keys[n];
      btns.forEach((b, i) => { b.setAttribute("aria-checked", i === n); b.tabIndex = i === n ? 0 : -1; });
      panes.forEach((p) => { const on = p.dataset.w === keys[n]; p.inert = !on; p.classList.toggle("is", on); }); };
    set(0);
    btns.forEach((b, i) => b.addEventListener("click", () => set(i, true)));
    box.querySelector(".cvx-ways").addEventListener("keydown", (e) => { const d = /Arrow(Right|Down)/.test(e.key) ? 1 : /Arrow(Left|Up)/.test(e.key) ? -1 : 0; if (!d) return;
      e.preventDefault(); const n = (keys.indexOf(box.dataset.w) + d + 3) % 3; set(n, true); btns[n].focus(); });
    box.addEventListener("pointerdown", stop);
    if (!RM) once(box, () => { if (!stopped) demo = [[7000, 1], [11000, 2], [15000, 0]].map(([t, n]) => setTimeout(() => stopped || set(n), t)); }, .5);
  });

  /* ways to start (16 Dec): three tabs, one panel. Click or arrow keys; panes that are not shown are inert. */
  $$("[data-stx]").forEach((box) => {
    const btns = $$(".stx-tabs button", box), keys = btns.map((b) => b.dataset.w), panes = $$(".stx-card>section", box), seg = box.querySelector(".stx-tabs");
    const fit = () => { const b = btns[keys.indexOf(box.dataset.w)]; seg.style.setProperty("--x", b.offsetLeft + "px"); seg.style.setProperty("--w", b.offsetWidth + "px"); };   // the thumb hugs the picked tab
    const set = (n) => { box.dataset.w = keys[n];
      btns.forEach((b, i) => { b.setAttribute("aria-checked", i === n); b.tabIndex = i === n ? 0 : -1; }); fit();
      panes.forEach((p) => { const on = p.dataset.w === keys[n]; p.inert = !on; p.classList.toggle("is", on); }); };
    set(0); new ResizeObserver(fit).observe(seg); document.fonts?.ready.then(fit);
    btns.forEach((b, i) => b.addEventListener("click", () => set(i)));
    seg.addEventListener("keydown", (e) => { const d = /Arrow(Right|Down)/.test(e.key) ? 1 : /Arrow(Left|Up)/.test(e.key) ? -1 : 0; if (!d) return;
      e.preventDefault(); const n = (keys.indexOf(box.dataset.w) + d + 3) % 3; set(n); btns[n].focus(); });
  });

  /* pricing (16 Dec): the add-on switches. On: the add-on's row opens in the sheet, the total rolls to the new sum (only the digits that change
     move) and the credit left follows. Cents are summed as whole numbers, never as floats. */
  $$("[data-prx]").forEach((box) => {
    const num = box.querySelector(".prx-num"), left = box.querySelector(".prx-left"), sw = $$('.prx-adds [role="switch"]', box);
    const fmt = (c) => "$" + (c / 100).toFixed(2);
    const draw = (txt) => { const old = [...num.children].map((x) => x.textContent); num.innerHTML = [...txt].map((ch) => `<i>${ch}</i>`).join("");
      if (RM || !old.length) return; [...num.children].forEach((el, i) => { if (old[i] !== el.textContent) el.animate([{ opacity: 0, transform: "translateY(.35em)", filter: "blur(4px)" }, { opacity: 1, transform: "none", filter: "blur(0)" }], { duration: 400, easing: "cubic-bezier(.23,1,.32,1)" }); }); };
    const sum = () => { const c = 33 + sw.filter((b) => b.getAttribute("aria-checked") === "true").reduce((a, b) => a + Math.round(parseFloat(b.dataset.p) * 100), 0);
      draw(fmt(c)); left.textContent = fmt(1000 - c); };
    draw("$0.33");
    sw.forEach((b) => b.addEventListener("click", () => { const on = b.getAttribute("aria-checked") !== "true"; b.setAttribute("aria-checked", on);
      box.querySelector(`.prx-add[data-k="${b.dataset.k}"]`).classList.toggle("on", on); sum(); }));
  });

  /* the result's outcomes: a click picks one and its line */
  document.addEventListener("click", (e) => { const b = e.target.closest(".vz-seg>button"); if (!b) return;
    const g = [...b.parentElement.children], n = g.indexOf(b);
    g.forEach((x, i) => { x.classList.toggle("is", i === n); x.setAttribute("aria-pressed", i === n); });
    b.closest(".vz").querySelectorAll(".vz-meta>div").forEach((l, i) => l.classList.toggle("is", i === n)); });

  /* face match: drag your threshold along the score bar (pointer capture keeps it while the pointer leaves the bar) */
  let drag = null;
  const setTh = (e) => { const r = drag.querySelector(".vz-bar").getBoundingClientRect(), th = Math.max(5, Math.min(95, Math.round((e.clientX - r.left) / r.width * 100)));
    drag.style.setProperty("--th", th); drag.classList.toggle("no", th > 91); };
  document.addEventListener("pointerdown", (e) => { const b = e.button === 0 && e.target.closest(".vz-fm .cz-bd"); if (!b) return;
    drag = b.closest(".vz-fm"); drag.classList.add("drag"); b.setPointerCapture(e.pointerId); b.closest("[data-iv-more]")?.classList.add("on"); setTh(e); });
  document.addEventListener("pointermove", (e) => drag && setTh(e));
  const drop = () => { if (drag) { drag.classList.remove("drag"); drag = null; } };
  document.addEventListener("pointerup", drop); document.addEventListener("pointercancel", drop);

  /* copy: the code next to the button; the button says it worked */
  const live = Object.assign(document.createElement("p"), { className: "dx-live" }); live.setAttribute("role", "status");
  Object.assign(live.style, { position: "absolute", width: "1px", height: "1px", overflow: "hidden", clipPath: "inset(50%)" }); document.body.append(live);
  document.addEventListener("click", async (e) => { const b = e.target.closest("[data-copy]"); if (!b) return;
    const code = b.closest("[data-copy-src]")?.querySelector("pre")?.textContent.trim() || "";
    try { await navigator.clipboard.writeText(code); window.dispatchEvent(new Event("didit:copied")); } catch { return; }
    b.textContent = "Copied"; clearTimeout(b._t); b._t = setTimeout(() => { b.textContent = "Copy"; }, 1700);
    live.textContent = ""; requestAnimationFrame(() => { live.textContent = "Copied"; }); });

  /* follow-ups, the hero scene (16 Dec): one loop of the page's idea on Maria's phone, the session's status beside it as DS StatusChips.
     Lock screen -> the tip arrives -> she opens the fresh link (a press) -> the camera retakes -> approved -> rest -> again (11.8 s).
     The phone follows the pointer a little (0.6 s time constant, as on the identity verification hero). Runs only on screen and in a
     visible tab; reduced motion: the approved state, still. */
  $$("[data-fuh]").forEach((box) => {
    const show = phone(box), ph = box.querySelector(".ivf"), scan = ph.querySelector(".ivh-scan"), chips = $$(".fuh-c", box);
    scan.querySelector(".ivf-card").src = "/media/kiku/assets/bento/id-front.webp";
    const step = (k) => chips.forEach((c, i) => { c.classList.toggle("on", i === k); c.classList.toggle("was", i < k); });
    const scr = (n) => { show(n); ph.toggleAttribute("data-lite", n !== "scan"); };
    if (RM) { scr("done"); step(3); return; }
    let timers = [], on = false, seen = false; const at = (ms, f) => timers.push(setTimeout(f, ms));
    const play = () => { timers.forEach(clearTimeout); timers = []; box.classList.remove("fu-sent", "tap", "out"); scan.classList.remove("go", "ok"); scr("lock"); step(0);
      at(1300, () => { box.classList.add("fu-sent"); step(1); });
      at(3900, () => box.classList.add("tap")); at(4150, () => box.classList.remove("tap"));
      at(4300, () => { scr("scan"); step(2); void scan.offsetWidth; scan.classList.add("go"); });
      at(5900, () => scan.classList.add("ok"));
      at(7400, () => { scr("done"); step(3); });
      at(11200, () => box.classList.add("out")); at(11800, () => on && play()); };
    const live = () => { const go = seen && !document.hidden; if (go === on) return; on = go; timers.forEach(clearTimeout); timers = []; if (on) play(); };
    scr("lock"); step(0);
    new IntersectionObserver(([en]) => { seen = en.isIntersecting; live(); }, { threshold: .3 }).observe(box); document.addEventListener("visibilitychange", live);
    if (matchMedia("(hover:hover) and (pointer:fine)").matches) { const hero = box.closest("section"), mv = box.querySelector(".fuh-ph"); let tx = 0, ty = 0, x = 0, y = 0, raf = 0, last = 0;
      const tick = (now) => { const dt = Math.min(64, now - (last || now)) / 1000; last = now; const k = 1 - Math.exp(-dt / .6); x += (tx - x) * k; y += (ty - y) * k;
        mv.style.transform = `translate3d(${(x * 10).toFixed(2)}px,${(y * 8).toFixed(2)}px,0) rotate(${(x * 1.2).toFixed(3)}deg)`;
        raf = Math.abs(tx - x) + Math.abs(ty - y) > .002 ? requestAnimationFrame(tick) : 0; if (!raf) last = 0; };
      hero.addEventListener("pointermove", (e) => { const r = hero.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width * 2 - 1; ty = (e.clientY - r.top) / r.height * 2 - 1; if (!raf) raf = requestAnimationFrame(tick); });
      hero.addEventListener("pointerleave", () => { tx = ty = 0; if (!raf) raf = requestAnimationFrame(tick); }); }
  });

  /* follow-ups: Maria's five steps. A step sets the phone (her flow, or her lock screen where the tip arrives) and the console card.
     The first time the story is seen it plays once, 4.2 s a step, and stops for good at any touch. */
  $$("[data-fu-story]").forEach((box) => {
    const D = JSON.parse(box.querySelector(".fu-data").textContent), show = phone(box), card = box.querySelector(".fu-card");
    const rows = $$(".fu-rows li", card), pill = card.querySelector(".fu-st"), boxEl = card.querySelector(".fu-box"), cap = box.querySelector(".fu-cap");
    const totK = card.querySelector(".fu-tot-k"), totV = card.querySelector(".fu-tot-v"), hook = card.querySelector(".fu-hook"), hk = card.querySelector(".fu-hk");
    const prev = box.querySelector(".fu-prev"), next = box.querySelector(".fu-next"), TONE = { "dd-status-review": "rv", "dd-status-progress": "pr", "dd-status-approved": "ok" };
    let cur = 0, t = 0, auto = !RM;
    let quiet = false;   // set while the stage measures its tallest step: text lands at once
    const text = (el, v) => { if (el._v === v || (el._v === undefined && el.textContent === v)) return; el._v = v;
      if (RM || quiet) { el.getAnimations().forEach((x) => x.cancel()); el.textContent = v; return; }
      el.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-4px)" }], { duration: 140, easing: "ease-in" }).onfinish = () => {
        el.textContent = el._v; el.animate([{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(.23,1,.32,1)" }); }; };
    /* Maria's phone is the hero's phone (16 Dec): the same camera screen, with the Spanish specimen card in it. Step 1 shows the photo she took,
       blurry, the camera still asking; at the retake the lens holds, the shot lands and the card is sharp. */
    const ph = box.querySelector(".ivf"), scan = ph.querySelector(".ivh-scan"); let t2 = 0;
    scan.querySelector(".ivf-card").src = "/media/kiku/assets/bento/id-front.webp";
    const cam = (i) => { const n = D[i].screen; ph.toggleAttribute("data-lite", n !== "scan"); if (n !== "scan") return; clearTimeout(t2);
      scan.classList.toggle("fu-blur", i === 0); scan.classList.remove("go", "ok"); void scan.offsetWidth; scan.classList.add("go");
      if (i !== 0) { if (RM) scan.classList.add("ok"); else t2 = setTimeout(() => scan.classList.add("ok"), 1600); } };
    const render = (i) => { const s = D[i];
      s.nav.forEach((n, k) => { rows[k].className = n.cls; text(rows[k].querySelector(".fu-v"), n.val); });
      pill.parentElement.className = "dd-cx-st is-" + s.statusCls.split("-").pop(); text(pill, s.statusLabel);
      boxEl.hidden = !s.box;
      if (s.box) { boxEl.querySelector(".fu-box-t").textContent = s.boxT; boxEl.querySelector(".fu-box-x").textContent = s.boxX;
        boxEl.querySelector("dl").innerHTML = s.box.map((r) => `<dt>${r.a}</dt><dd>${r.b}</dd>`).join(""); }
      text(totK, s.totalK); text(totV, s.total); text(hk, s.hookState); hook.classList.toggle("sent", s.hookState === "Done"); text(cap, s.note);
      prev.disabled = i === 0; next.disabled = i === D.length - 1; };
    /* the stage keeps the height of its tallest step, so the buttons under it never move */
    const stage = box.querySelector(".fu-stage");
    const fit = () => { quiet = true; stage.style.minHeight = ""; let h = 0;
      D.forEach((_, i) => { render(i); h = Math.max(h, stage.offsetHeight); }); render(cur); quiet = false; stage.style.minHeight = h + "px"; };
    fit(); new ResizeObserver(() => { clearTimeout(fit._t); fit._t = setTimeout(fit, 150); }).observe(box); document.fonts?.ready.then(fit);
    const st = stepper(box, (i) => { cur = i; show(D[i].screen); cam(i); box.classList.toggle("fu-sent", i >= 2); render(i); });
    show(D[0].screen); cam(0);
    const stop = () => { auto = false; clearTimeout(t); };
    const play = () => { if (!auto || cur >= D.length - 1) return; t = setTimeout(() => { if (!auto) return; st.set(cur + 1); play(); }, 4200); };
    st.steps.forEach((s, i) => s.addEventListener("click", () => { stop(); st.set(i); }));
    prev.addEventListener("click", () => { stop(); cur > 0 && st.set(cur - 1); });
    next.addEventListener("click", () => { stop(); cur < D.length - 1 && st.set(cur + 1); });
    box.addEventListener("pointerdown", stop);
    if (auto) once(box, play, .5);
  });
})();

// arrivals (index): each [data-rv] block rises once into place as it comes on screen (Pricing's way); reduced motion: there at once
(() => {
  const els = document.querySelectorAll(".ivx [data-rv]"); if (!els.length) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { els.forEach((n) => n.classList.add("in")); return; }
  const io = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } }), { rootMargin: "0px 0px -8% 0px" });
  els.forEach((n) => io.observe(n));
})();

/* the hero (16 Dec, round 2): the phone scans the 3D card (front, then back), then the selfie; chips pop beside each check; the
   decision pops out of the phone. The card, its tilt and its flag dock are bento.js's; this flips it with its own turn button. The
   decision's name follows the card on show (bento.js writes the read fields into its hidden rows). Reduced motion: the end state. */
(() => {
  const box = document.querySelector("[data-ivh]"); if (!box) return;
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // the panel shows while anything is in it; --n is how many checks are in (the ring and the "n of 5" read it)
  const chip = (k, on) => { box.querySelector(`.ivh-c-${k}`).classList.toggle("on", on); const n = box.querySelectorAll(".ivh-chip.on").length;
    box.style.setProperty("--n", n); if (n) box.classList.add("s-pan"); };
  const frames = [...box.querySelectorAll(".iv-scr-cv>iframe")];
  frames.forEach((f) => { if (!f.src && f.dataset.src) f.src = f.dataset.src; });
  const doc = (n) => frames.find((f) => f.dataset.screen === n)?.contentDocument;
  const scan = box.querySelector(".ivh-scan"), sT = scan.querySelector(".ivh-s-t"), sD = scan.querySelector(".ivh-s-d");
  let back = false, shown = false;   // our own count of the turns we asked for; the face the camera screen is showing
  const view = (b) => { shown = b; sT.textContent = b ? "Back of your ID" : "Front of your ID"; scan.classList.remove("go", "ok");
    const t = box.querySelector(".bn-id-rows .bn-land")?.textContent.trim(); if (t) sD.textContent = t; };
  const scanGo = () => { scan.classList.remove("go"); void scan.offsetWidth; scan.classList.add("go"); };
  const screens = [...box.querySelectorAll(".iv-scr-cv>[data-screen]")];
  const screen = (n) => { screens.forEach((el) => el.classList.toggle("was", el.dataset.screen !== n && el.classList.contains("on")));   // the one leaving slips left under the next
    frames.forEach((f) => f.classList.toggle("on", f.dataset.screen === n)); scan.classList.toggle("on", n === "scan"); box.querySelector(".ivh-done").classList.toggle("on", n === "done");
    if (n === "i-selfcam") { const d = doc(n); d?.querySelector("[data-hp-ring]")?.animate({ "--hp-a": ["0deg", "420deg"] }, { duration: RM ? 0 : 2000, delay: RM ? 0 : 850, easing: "cubic-bezier(.65,0,.35,1)", fill: "both" });   // starts once the phone has landed; past 360: the sharp fill trails the soft front
      const v = d?.querySelector("video"); if (v && !RM) { v.currentTime = 0; v.play?.().catch(() => {}); } }
    if (n === "i-approved") { const c = doc(n)?.querySelector("[data-hp-check]"); if (c) { c.classList.remove("go", "done"); void c.getBoundingClientRect(); c.classList.add(RM ? "done" : "go"); } } };
  // the decision follows the card: name, country, document type
  const who = box.querySelector(".ivh-who"), av = box.querySelector(".ivh-av"), dataB = box.querySelector(".ivh-c-data b");
  const sync = () => { const v = [...box.querySelectorAll(".bn-id-rows .bn-land")].map((x) => x.textContent.trim()); if (v.length < 3) return;
    const name = `${v[2].split(/[ ,]/)[0]} ${v[1].split(" ")[0]}`, c = box.querySelector(".bn-id-bar [aria-pressed=true]")?.getAttribute("aria-label") || "Spain";
    who.querySelector("b").textContent = name; dataB.textContent = name; av.textContent = (v[2][0] || "") + (v[1][0] || "");
    const em = who.querySelectorAll("em"); em[0].textContent = c; em[1].textContent = v[0] || "Identity Card";
    if (v[0]) sD.textContent = v[0]; };
  const rowsBox = box.querySelector(".bn-id-rows"); if (rowsBox) new MutationObserver(sync).observe(rowsBox, { subtree: true, childList: true, characterData: true });
  box.querySelector(".bn-id-bar")?.addEventListener("click", () => setTimeout(sync, 0));
  // the camera is live: the 3D card is mirrored into the phone's feed (same tilt, same turn, same highlights), at the camera's zoom.
  // Attribute changes are copied node to node; a change of structure (another country's fields) makes a fresh copy.
  const srcSc = box.querySelector(".bn-stage .bn-id-sc"), world = scan.querySelector(".ivh-world");
  if (srcSc && world) {
    let clone = world.firstElementChild, map;
    const place = () => { world.style.width = box.clientWidth + "px"; world.style.height = box.clientHeight + "px";
      const w = clone?.offsetWidth; if (w) world.style.setProperty("--s", (338 / w).toFixed(4)); };   // the card fills the frame: 338 px of the 402 px screen
    const copy = () => { clone?.remove(); clone = srcSc.cloneNode(true); clone.querySelectorAll("img").forEach((i) => i.removeAttribute("loading")); world.append(clone);
      const a = [srcSc, ...srcSc.querySelectorAll("*")], b = [clone, ...clone.querySelectorAll("*")]; map = new WeakMap(a.map((n, i) => [n, b[i]])); place(); };
    new MutationObserver((ms) => { if (ms.some((m) => m.type !== "attributes" || !map.get(m.target))) return copy();
      for (const m of ms) { const c = map.get(m.target), v = m.target.getAttribute(m.attributeName); v == null ? c.removeAttribute(m.attributeName) : c.setAttribute(m.attributeName, v); } })
      .observe(srcSc, { subtree: true, attributes: true, childList: true, characterData: true });
    new ResizeObserver(place).observe(box); copy();
  }
  const rot = () => box.querySelector(".bn-id-rot");
  // the visitor's own country leads the dock (bento.js picks it; in this prototype from the browser's time zone and language, on the live site from the request's country)
  const lead = () => { const bar = box.querySelector(".bn-id-bar"), mine = bar?.querySelector("[data-c][aria-pressed=true]"), head = bar?.querySelector("[data-c]"); if (mine && head && mine !== head) head.before(mine); };
  // the dock's one ring glides to the picked flag (wide screens; the CSS shows it only there)
  const ringTo = () => { const bar = box.querySelector(".bn-id-bar"), mine = bar?.querySelector("[data-c][aria-pressed=true]"); if (!bar) return; bar.style.setProperty("--on", mine && mine.offsetParent ? 1 : 0); if (mine) bar.style.setProperty("--y", mine.offsetTop + "px"); };
  const flip = () => { const r = rot(); if (r && !r.disabled) { r.click(); back = !back; } };
  const end = () => { ["doc", "data", "live", "match", "dev"].forEach((k) => chip(k, true)); box.classList.add("s-in", "s-pan", "s-face", "s-open", "s-end", "s-ok"); screen("done"); };   // the scan screen's rest state (no .go) is never on show: it is reset, then played
  // The phone mirrors the card into a second image. Wait for both surfaces and
  // the phone frame before the first animation, even on a cold cache.
  const front = box.querySelector(".bn-stage .bn-id-fr img");
  const frame = box.querySelector(".ivh-ph img[src*='iphone17-white']");
  front.loading = "eager";
  const loaded = front.complete && front.naturalWidth ? Promise.resolve() :
    new Promise(resolve => front.addEventListener("load", resolve, { once: true }));
  const ready = loaded.then(async () => {
    const preview = world.querySelector(".bn-id-fr img");
    await Promise.all([front, preview, frame].map(img => img.decode()));
    box.classList.add("s-in");
    box.style.removeProperty("visibility");
  });
  if (RM) { ready.then(() => { sync(); end(); }); return; }
  // rounds 3 and 7: the phone gives a little when the shot is taken, and lifts a little while it travels (WAAPI: interruptible, off the main thread)
  const body = box.querySelector(".ivh-ph .iv-ph"), EO = "cubic-bezier(.23,1,.32,1)", EIO = "cubic-bezier(.65,0,.35,1)";
  const tap = () => body.animate([{ transform: "scale(.992)" }, { transform: "scale(1)" }], { duration: 400, easing: EO });   // = --d-in
  const lift = () => body.animate([{ transform: "scale(1)" }, { transform: "scale(1.02)" }, { transform: "scale(1)" }], { duration: 1100, easing: EIO });   // with the travel: same time, same curve
  // the phone follows the pointer a little, and so does what its camera sees: move the phone right and the card slides left in the view,
  // by the camera's zoom (--s). Damped towards the pointer each frame; the loop runs only while something is still moving. Mouse only.
  if (!RM && matchMedia("(hover:hover) and (pointer:fine)").matches) {
    // time-based and slow on purpose: one time constant (0.6 s, the same as the card's lean) for arriving, following and going home, so
    // nothing snaps when the pointer enters or leaves the scene; it settles like a weight on a soft spring.
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0, last = 0;
    const TAU = 600;
    const step = (now) => { const dt = Math.min(64, now - (last || now)); last = now; const k = 1 - Math.exp(-dt / TAU);
      x += (tx - x) * k; y += (ty - y) * k; const S = parseFloat(world?.style.getPropertyValue("--s")) || .72;
      body.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`; body.style.rotate = `${(x * .06).toFixed(3)}deg`;
      if (world) world.style.translate = `${(-x * S).toFixed(2)}px ${(-y * S).toFixed(2)}px`;
      if (Math.abs(tx - x) + Math.abs(ty - y) > .03) raf = requestAnimationFrame(step); else { raf = 0; last = 0; } };
    const aim = (nx, ny) => { tx = nx; ty = ny; if (!raf) raf = requestAnimationFrame(step); };
    box.addEventListener("pointermove", (e) => { if (e.pointerType !== "mouse") return; const r = box.getBoundingClientRect();
      aim(((e.clientX - r.left) / r.width * 2 - 1) * 12, ((e.clientY - r.top) / r.height * 2 - 1) * 8); }, { passive: true });
    box.addEventListener("pointerleave", () => aim(0, 0));
  }
  const reset = () => { if (box.classList.contains("s-face")) lift(); box.classList.remove("s-face", "s-open", "s-end", "s-ok", "s-pan"); ["doc", "data", "live", "match", "dev"].forEach((k) => chip(k, false)); if (back) flip(); screen("scan"); view(false); };
  const ok = () => { scan.classList.add("ok"); tap(); };
  const seq = [[500, () => { view(false); scanGo(); }], [1900, ok], [2000, () => chip("doc", true)], [2700, () => { flip(); if (!back) return; shown = back; sT.textContent = "Back of your ID"; scan.classList.remove("ok"); }],   // a fixed camera: the card turns in place in the view, nothing re-frames
    [4800, ok], [4900, () => chip("data", true)],
    // ONE MOVE, in order, on one time and one curve (16 Dec: "too many elements moving at different speeds"): the phone leaves and the card
    // steps back together (1.1 s); a quarter-second in, the screen pushes to the selfie; once the phone has cleared, the sheet opens and its
    // rows follow; the ring starts when the phone has landed. The card keeps the side it was showing: it turns back out of sight at the restart.
    [5800, () => { box.classList.add("s-face"); lift(); }], [6050, () => screen("i-selfcam")], [6350, () => box.classList.add("s-open")],
    [8950, () => chip("live", true)], [9230, () => chip("match", true)], [9510, () => chip("dev", true)],
    [10400, () => { box.classList.add("s-end"); screen("done"); }],   // the rows stay: the panel becomes the result
    [11350, () => box.classList.add("s-ok")], [14100, () => { if (back) flip(); }], [14900, reset]];
  // 17 Dec (Francesc, industry pages: "fix heroes"): with data-once on the stage the scene plays ONE time and rests on its result, and the
  // card is never turned: the two "back of your ID" beats are left out and the later beats move up by their 2.6 s. Leaving the screen
  // mid-way starts it again on return; once it has finished it stays finished.
  const once = box.hasAttribute("data-once"); let done = false;
  const run = !once ? seq : seq.filter(([t]) => t !== 2700 && t !== 4800 && t !== 14900).map(([t, f]) => [t > 2000 ? t - 2600 : t, f]).concat([[8900, () => { done = true; }]]);
  let timers = [], on = false;
  // round 1: the first time, the scene arrives before anything plays. Round 9: the next loop starts once the phone is back over the card.
  // the dock learns the visitor's country a moment after load: lead with it then, but never move flags once the visitor has touched the dock
  { const bar = box.querySelector(".bn-id-bar"); let touched = false; if (bar) { ["pointerdown", "keydown"].forEach((ev) => bar.addEventListener(ev, () => { touched = true; }, true));
    new MutationObserver(() => { if (!touched) lead(); ringTo(); }).observe(bar, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-pressed"] }); lead(); ringTo(); new ResizeObserver(ringTo).observe(bar); } }
  const play = (wait = 0) => { sync(); timers = run.map(([t, f]) => setTimeout(f, t + wait)); if (!once) timers.push(setTimeout(() => on && play(), 16000 + wait)); };
  const start = () => { timers.forEach(clearTimeout); reset(); play(); };
  const live = () => { const go = seen && !document.hidden; if (go === on) return; on = go; if (once && done) return; timers.forEach(clearTimeout); if (on) start(); };
  let seen = false;
  ready.then(() => new IntersectionObserver(([en]) => { seen = en.isIntersecting; live(); }, { threshold: .2 }).observe(box));   // a fifth in view is enough: the scene is hidden until it starts
  document.addEventListener("visibilitychange", live);   // a hidden tab does not run the loop; it restarts clean when you come back
  // round 10: pick a country and its card is scanned right away, from the front
  box.querySelector(".bn-id-bar")?.addEventListener("click", (e) => { if (e.target.closest("[data-c]") && on) setTimeout(start, 0); });
})();
