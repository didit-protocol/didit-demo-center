/* Phone verification: the hero's channel play and the "What you get" field picker. No library. */
(() => {
  const rm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ── hero: pick a channel → the code flies to the phone → notification → six digits → Confirmed → the result card. Plays once, rests on the result.
  const root = document.querySelector("[data-pvh]");
  if (root) {
    const wrap = root.parentElement, inn = root.querySelector(".pvh-in"), fly = root.querySelector(".pvh-fly"), ph = root.querySelector(".pvh-ph");
    const btns = [...root.querySelectorAll("button[data-ch]")];
    const frames = Object.fromEntries([...root.querySelectorAll("iframe")].map((f) => [f.dataset.screen, f]));
    const STEPS = ["s1", "s2", "s3", "s5", "s6"];
    let k = 1, nar = false, timers = [], cur = btns[0];

    const fit = () => { const w = wrap.clientWidth; nar = w < 520; root.classList.toggle("nar", nar); k = Math.min(1, w / (nar ? 400 : 600)); root.style.setProperty("--k", k); root.classList.add("rdy"); };
    new ResizeObserver(fit).observe(wrap); fit();

    const doc = (n) => { try { return frames[n].contentDocument; } catch { return null; } };
    const show = (n) => { for (const key in frames) frames[key].classList.toggle("on", key === n); };
    const typed = (n) => { const d = doc("p-code"); if (d && d.documentElement) n == null ? d.documentElement.removeAttribute("data-n") : d.documentElement.setAttribute("data-n", n); };
    const sent = () => { for (const n in frames) { const s = doc(n)?.querySelector("[data-pv-sent]"); if (s) s.textContent = cur.dataset.sent; } };
    for (const n in frames) frames[n].addEventListener("load", () => { sent(); if (n === "p-code" && root.classList.contains("run") && !root.classList.contains("s3")) typed(0); });

    const pick = (b) => { cur = b; const i = btns.indexOf(b); root.dataset.ch = b.dataset.ch;
      root.style.setProperty("--r", i); root.style.setProperty("--c", i % 3); root.style.setProperty("--rw", Math.floor(i / 3));
      btns.forEach((x) => { x.setAttribute("aria-checked", x === b); x.tabIndex = x === b ? 0 : -1; });
      root.querySelectorAll("[data-pv-chn]").forEach((el) => { el.textContent = b.dataset.name; }); sent(); };

    const box = (el) => { const a = el.getBoundingClientRect(), o = inn.getBoundingClientRect(); return { x: (a.left - o.left) / k, y: (a.top - o.top) / k, w: a.width / k, h: a.height / k }; };
    const send = () => { const s = box(cur), p = box(ph), x0 = nar ? s.x + s.w / 2 - 32 : s.x + s.w - 76, y0 = s.y + s.h / 2 - 13, x1 = p.x + p.w / 2 - 32, y1 = p.y + 34;
      fly.animate([{ transform: `translate(${x0}px,${y0}px) scale(.92)`, opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.75 },
        { transform: `translate(${x1}px,${y1}px) scale(1)`, opacity: 0 }], { duration: 700, easing: "cubic-bezier(.32,.72,0,1)" }); };

    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    const step = (n) => STEPS.forEach((s, i) => root.classList.toggle(s, i < n));
    const play = (b) => { timers.forEach(clearTimeout); timers = []; fly.getAnimations().forEach((a) => a.cancel()); pick(b);
      if (rm) { show("p-ok"); return; }                       // reduced motion: the result at once, on the picked channel
      root.classList.add("run"); step(0); show("p-code0"); typed(0);
      at(450, () => { step(1); send(); });                    // the code leaves the channel
      at(1050, () => step(2));                                // the notification lands
      at(2350, () => { show("p-code"); step(3); });           // read, then type
      for (let i = 1; i <= 6; i++) at(2500 + i * 170, () => typed(i));
      at(3750, () => typed(7));                               // "Checking the code"
      at(4750, () => { show("p-ok"); step(4); });             // "Confirmed"; the notification leaves
      at(5450, () => step(5)); };                             // the console's result

    btns.forEach((b) => b.addEventListener("click", () => play(b)));
    root.querySelector(".pvh-rows").addEventListener("keydown", (ev) => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[ev.key]; if (!d) return;
      ev.preventDefault(); const b = btns[(btns.indexOf(cur) + d + btns.length) % btns.length]; b.focus(); play(b); });
    root.querySelector("[data-pvh-re]").addEventListener("click", () => play(cur));
    pick(cur);
    if (!rm) { root.classList.add("run"); show("p-code0");
      const io = new IntersectionObserver((en) => { if (en.some((x) => x.isIntersecting)) { io.disconnect(); play(cur); } }, { threshold: 0.35 }); io.observe(root); }
  }

  // ── what you get: a field moves one focus lens over its part of the console card; pointing at a part picks its field
  const rt = document.querySelector("[data-pv-rt]");
  if (rt) { const bs = [...rt.querySelectorAll("button[data-f]")], inn = rt.querySelector(".pv-rt-in"), lens = rt.querySelector(".pv-lens"), parts = [...inn.querySelectorAll("[data-f]")];
    let cur = bs[0];
    const place = () => { const o = inn.getBoundingClientRect(), rs = parts.filter((el) => el.dataset.f === cur.dataset.f).map((el) => el.getBoundingClientRect()); if (!rs.length || !o.width) return;
      const pill = cur.dataset.f === "status", pad = pill ? 5 : cur.dataset.f === "array" ? 0 : 7;
      const l = Math.min(...rs.map((r) => r.left)) - pad, t = Math.min(...rs.map((r) => r.top)) - pad, r = Math.max(...rs.map((r) => r.right)) + pad, b = Math.max(...rs.map((r) => r.bottom)) + pad;
      const st = inn.style; st.setProperty("--x", l - o.left + "px"); st.setProperty("--y", t - o.top + "px"); st.setProperty("--w", r - l + "px"); st.setProperty("--h", b - t + "px");
      st.setProperty("--rad", pill ? (b - t) / 2 + "px" : cur.dataset.f === "array" ? "16px" : "12px"); };
    const lit = (b) => { cur = b; bs.forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); }); place(); requestAnimationFrame(() => lens.classList.add("on")); };
    bs.forEach((b) => { b.addEventListener("click", () => lit(b)); b.addEventListener("focus", () => lit(b)); b.addEventListener("pointerenter", (ev) => ev.pointerType === "mouse" && lit(b)); });
    parts.forEach((el) => el.addEventListener("pointerenter", (ev) => { const b = bs.find((x) => x.dataset.f === el.dataset.f); if (ev.pointerType === "mouse" && b) lit(b); }));
    new ResizeObserver(place).observe(inn); lit(cur); }

  // ── how to use it: the node's setting (Decline or Review), and the pieces that play once when seen
  document.querySelectorAll(".pv-seg").forEach((seg) => seg.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (!b) return;
    seg.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
  const seen = [...document.querySelectorAll("[data-pv-seen]")];
  if (rm || !("IntersectionObserver" in window)) seen.forEach((el) => el.classList.add("seen"));
  else { const io = new IntersectionObserver((en) => en.forEach((x) => { if (x.isIntersecting) { io.unobserve(x.target); x.target.classList.add("seen"); } }), { threshold: 0.3 }); seen.forEach((el) => io.observe(el)); }
})();
