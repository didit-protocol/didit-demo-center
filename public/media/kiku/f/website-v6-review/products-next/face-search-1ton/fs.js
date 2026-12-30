/* Face search 1:N page. Every state is real HTML; this file only moves between them.
   Hero: on → cap (sticks fill round the new face) → search (a front crosses your users, the ones ruled out go quiet) → cands (five closest)
   → match (one opens into the earlier photo, its sticks light) → res (the console line) → out (fade) → again. Runs only on screen;
   reduced motion shows the last frame, still. */
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ── hero ── */
  const st = document.querySelector("[data-fs-hero]");
  if (st) {
    const PH = ["on", "cap", "search", "cands", "match", "res", "out"];
    const T = [[0, "on", 0], [450, "cap", 0], [2100, "search", 1], [4300, "cands", 2], [5700, "match", 3], [6700, "res", 3], [11400, "out", 3]];
    let timers = [], running = false;
    const clear = () => { timers.forEach(clearTimeout); timers = []; };
    const reset = () => { st.classList.add("fs-stop"); st.classList.remove(...PH); st.removeAttribute("data-s"); void st.offsetWidth; st.classList.remove("fs-stop"); };
    const end = () => { st.classList.add("fs-stop"); st.classList.add(...PH.slice(0, 6)); st.dataset.s = 3; };
    const play = () => {
      clear(); reset(); running = true;
      for (const [t, c, s] of T) timers.push(setTimeout(() => { st.classList.add(c); st.dataset.s = s; }, t));
      timers.push(setTimeout(() => {   // the seam: clear every state while faded out, then fade the resting field back in and go again
        st.classList.add("fs-stop"); st.classList.remove(...PH.slice(0, 6)); st.removeAttribute("data-s"); void st.offsetWidth; st.classList.remove("fs-stop");
        requestAnimationFrame(() => st.classList.remove("out"));
        timers.push(setTimeout(play, 700));
      }, 12000));
    };
    const stop = () => { running = false; clear(); reset(); };
    if (still) end();
    else {
      let seen = false;
      new IntersectionObserver(([en]) => { seen = en.isIntersecting; seen && !document.hidden ? (running || play()) : stop(); }, { threshold: 0.25 }).observe(st);
      document.addEventListener("visibilitychange", () => document.hidden ? stop() : seen && play());
    }
  }

  /* ── tablists: click, arrow keys, Home/End ── */
  const tabs = (list, pick) => {
    const bs = [...list.querySelectorAll('[role="tab"]')];
    const go = (b, focus, user = true) => {
      bs.forEach(x => { const on = x === b; x.setAttribute("aria-selected", on); x.tabIndex = on ? 0 : -1; });
      if (focus) b.focus();
      pick(bs.indexOf(b), b, user);
    };
    bs.forEach(b => b.addEventListener("click", () => go(b, false)));
    list.addEventListener("keydown", ev => {
      const i = bs.indexOf(document.activeElement); if (i < 0) return;
      const n = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[ev.key];
      const j = n ? (i + n + bs.length) % bs.length : ev.key === "Home" ? 0 : ev.key === "End" ? bs.length - 1 : -1;
      if (j < 0) return; ev.preventDefault(); go(bs[j], true);
    });
    return go;
  };

  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // search types and integration: one panel at a time
  document.querySelectorAll("[data-fs-tabs]").forEach(w => {
    const list = w.querySelector('[role="tablist"]');
    const fit = () => { const b = list.querySelector('[aria-selected="true"]'); list.style.setProperty("--x", b.offsetLeft + "px"); list.style.setProperty("--w", b.offsetWidth + "px"); };   // the thumb hugs the picked tab
    tabs(list, (i, b) => { list.querySelectorAll('[role="tab"]').forEach(x => { document.getElementById(x.getAttribute("aria-controls")).hidden = x !== b; }); fit(); });
    new ResizeObserver(fit).observe(list); document.fonts?.ready.then(fit);
  });

  // integration (17 Dec): the product-page standard, as products-next/liveness/lv.js (sliding radio pill, one pane at a time, copy prompt)
  document.querySelectorAll("[data-lv-dev]").forEach(d => {
    const g = d.querySelector("[data-lv-seg]"), btns = [...g.querySelectorAll("[role=radio]")];
    const fit = () => { const b = btns.find(x => x.getAttribute("aria-checked") === "true"); g.style.setProperty("--x", b.offsetLeft + "px"); g.style.setProperty("--w", b.offsetWidth + "px"); };
    const set = (b, focus) => { btns.forEach(x => { x.setAttribute("aria-checked", x === b); x.tabIndex = x === b ? 0 : -1; }); fit(); focus && b.focus();
      d.querySelectorAll(".lv-pane").forEach(p => p.hidden = p.dataset.w !== b.dataset.w); };
    btns.forEach((b, i) => { b.addEventListener("click", () => set(b));
      b.addEventListener("keydown", ev => { const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key]; if (k) { ev.preventDefault(); set(btns[(i + k + btns.length) % btns.length], true); } }); });
    fit(); document.fonts?.ready.then(fit); new ResizeObserver(fit).observe(g);
  });
  document.querySelectorAll("[data-lv-copy]").forEach(b => b.addEventListener("click", async () => { const t = b.closest(".lv-pane").querySelector("pre code").textContent;
    try { await navigator.clipboard.writeText(t); window.dispatchEvent(new Event("didit:copied")); b.textContent = "Copied"; setTimeout(() => b.textContent = "Copy prompt", 1600); } catch { b.textContent = "Select and copy below"; } }));
  const rk = document.querySelector(".fs-rank");
  if (rk) new IntersectionObserver(([en], ob) => { if (en.isIntersecting) { rk.classList.add("in"); ob.disconnect(); } }, { threshold: 0.4 }).observe(rk);

  // the result: a field explains itself
  const rs = document.querySelector("[data-fs-resp]");
  if (rs) {
    const ps = [...rs.querySelectorAll(".fs-rx [role=tabpanel]")];
    ps[0].classList.add("on");
    tabs(rs.querySelector('[role="tablist"]'), i => ps.forEach((p, k) => p.classList.toggle("on", k === i)));
  }

  // copy
  document.querySelectorAll("[data-copy]").forEach(b => b.addEventListener("click", async () => {
    const t = b.closest("[data-copy-src]").querySelector("pre").innerText, was = b.dataset.was ??= b.textContent;
    try { await navigator.clipboard.writeText(t); window.dispatchEvent(new Event("didit:copied")); b.textContent = "Copied"; } catch { b.textContent = "Select and copy"; }
    setTimeout(() => { b.textContent = was; }, 1600);
  }));
})();
