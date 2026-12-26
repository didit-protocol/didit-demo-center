/* Wallet screening: the hero's trace and the "Screen a sample wallet" demo. No library. */
(() => {
  const rm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const BANDS = [["un", "Unknown", 0], ["ok", "Low", 10], ["rv", "Medium", 40], ["hi", "High", 70], ["no", "Critical", 90]];   // the live score-to-severity map
  const band = (s) => BANDS.filter((b) => s >= b[2]).pop();
  // the number rolls to its value (animate only what changed); a new call takes over from where the last one is
  const roll = (el, to) => { cancelAnimationFrame(el._r); const from = +el.textContent || 0; if (rm || from === to) { el.textContent = to; return; }
    const t0 = performance.now(), d = 420; const f = (t) => { const x = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - x, 3);
      el.textContent = Math.round(from + (to - from) * e); if (x < 1) el._r = requestAnimationFrame(f); }; el._r = requestAnimationFrame(f); };
  const show = (scope, s) => { const b = band(s), p = scope.querySelector("[data-ws-pill]");
    roll(scope.querySelector("[data-ws-n]"), s); p.className = "ws-pill " + b[0]; p.textContent = b[1];
    scope.querySelector(".ws-strip").style.setProperty("--v", s); return b; };

  // ── hero: the address is pasted, Screen is pressed, the funds are traced back to their seven sources (a ribbon each) and the score climbs with them.
  //    Plays once, rests on the result; hover or tap a source to single out its ribbon.
  const root = document.querySelector("[data-wsh]");
  if (root) {
    const wrap = root.parentElement, btn = root.querySelector(".ws-btn"), card = root.querySelector(".wsh-res"), flags = [...root.querySelectorAll(".ws-flags li")];
    const ks = [...root.querySelectorAll(".wsk")], N = ks[0].querySelectorAll("li").length, src = ks[0].querySelectorAll("li");
    const each = (i) => ks.flatMap((k) => [...k.querySelectorAll(`[data-i="${i}"]`)]);
    const hits = flags.map((f) => f.classList.contains("hit"));
    let timers = [];
    const inner = root.querySelector(".wsh-in");
    const fit = () => { const w = wrap.clientWidth, nar = w < 480; root.classList.toggle("nar", nar); root.style.setProperty("--k", Math.min(1, w / (nar ? 360 : 560)));
      root.style.setProperty(nar ? "--wsh-hn" : "--wsh-h", inner.offsetHeight); };   // the box reserves the stage's real height
    new ResizeObserver(fit).observe(wrap); fit();
    const at = (ms, fn) => timers.push(setTimeout(fn, ms));
    const land = (n, lag = 0) => { for (let i = 0; i < N; i++) each(i).forEach((el) => el.classList.toggle("on", i < n));
      const got = [...src].slice(0, n).map((r) => r.dataset.flag);
      flags.forEach((f, i) => { const on = hits[i] && got.includes(f.dataset.flag); f.classList.toggle("hit", on); f.querySelector("b").textContent = on ? "Yes" : "No"; });
      const sc = n ? +src[n - 1].dataset.s : 0;
      if (lag) at(lag, () => show(card, sc)); else show(card, sc); };   // the score answers once the ribbon has reached the wallet
    const play = () => { timers.forEach(clearTimeout); timers = [];        // a replay mid-flight starts clean
      root.classList.remove("a1", "a2", "end"); root.classList.add("run"); btn.classList.remove("press"); land(0);
      at(300, () => root.classList.add("a1"));                              // the address is pasted
      at(800, () => root.classList.add("a2"));                              // valid, before anything is charged
      at(1400, () => btn.classList.add("press")); at(1560, () => btn.classList.remove("press"));
      let t = 1850;
      for (let i = 0; i < N; i++) { const n = i + 1; at(t, () => land(n, 380)); t += Math.max(420, 600 - i * 30); }   // shrinking gaps: a wave, not a queue
      at(t + 300, () => root.classList.add("end")); };
    const hot = (i) => ks.forEach((k) => { k.classList.toggle("hot", i != null); k.querySelectorAll(".hot").forEach((el) => el.classList.remove("hot"));
      if (i != null) k.querySelectorAll(`[data-i="${i}"]`).forEach((el) => el.classList.add("hot")); });
    ks.forEach((k) => { k.addEventListener("pointerover", (ev) => { const li = ev.target.closest("[data-i].on"); if (li && ev.pointerType === "mouse") hot(li.dataset.i); });
      k.addEventListener("pointerleave", () => hot(null));
      k.addEventListener("click", (ev) => { const li = ev.target.closest("[data-i].on"); hot(li && !li.classList.contains("hot") ? li.dataset.i : null); }); });
    root.classList.add("rdy");
    root.querySelector("[data-wsh-re]").addEventListener("click", () => { hot(null); play(); });
    if (rm) root.classList.add("end");                                      // reduced motion: the result, no movement
    else { root.classList.add("run"); land(0);
      const io = new IntersectionObserver((en) => { if (en.some((x) => x.isIntersecting)) { io.disconnect(); play(); } }, { threshold: 0.35 }); io.observe(root); }
  }

  // ── how it works, step 3: the score counts up when its picture plays (shared/steps.js fires st:play)
  const hn = document.querySelector("[data-hw-n]");
  if (hn && !rm) hn.closest(".st-pic").addEventListener("st:play", () => { hn.textContent = 0; setTimeout(() => roll(hn, 90), 250); });

  // ── try it: each network is its own sample wallet. Pick a chain (or press Screen): the address changes, Screen presses itself, and only what
  //    changed moves: the number rolls from the last score, the marker glides, the source bar re-splits, the flags and rows swap.
  //    The mode switch keeps the screening (same score) and swaps what's around it: the report on demand, the rule and its action in a withdrawal.
  const tr = document.querySelector("[data-ws-try]");
  if (tr) {
    const D = JSON.parse(tr.querySelector("[data-ws-data]").textContent);
    const out = tr.querySelector(".ws-out"), card = tr.querySelector("[data-ws-card]"), hint = tr.querySelector("[data-ws-hint]"), evm = tr.querySelector("[data-ws-evm]");
    const go = tr.querySelector("[data-ws-screen]"), map = [...tr.querySelectorAll("[data-ws-map] li")];
    const bar = [...card.querySelectorAll("[data-ws-bar] i")], rows = card.querySelector("[data-ws-rows]"), flags = [...card.querySelectorAll("[data-ws-flags] li")];
    let net = tr.querySelector("[data-ws-nets] [aria-checked=true]"), tm = [];
    const light = (k) => map.forEach((li) => li.classList.toggle("cur", li.dataset.b === k));
    const top3 = (sh) => [...[3, 4, 5, 6].filter((i) => sh[i]).sort((x, y) => y - x || sh[y] - sh[x]), ...[0, 1, 2].filter((i) => sh[i]).sort((x, y) => sh[y] - sh[x])].slice(0, 3);
    const swap = (el, fn) => { if (rm) return fn(); el.classList.add("swap"); tm.push(setTimeout(() => { fn(); el.classList.remove("swap"); }, 160)); };
    const fill = () => { const p = D.p[net.textContent];
      card.querySelectorAll("[data-ws-addr]").forEach((el) => { el.textContent = net.dataset.a; });
      card.querySelectorAll("[data-ws-chain]").forEach((el) => { el.textContent = net.textContent; });
      light(show(card, p.s)[0]);
      bar.forEach((i, k) => i.style.setProperty("--s", p.sh[k]));
      flags.forEach((li, k) => { li.classList.toggle("hit", !!p.f[k]); li.querySelector("b").textContent = p.f[k] ? "Yes" : "No"; });
      swap(rows, () => { rows.innerHTML = top3(p.sh).map((i) => `<li class="${D.tone[i]}"><span>${D.names[i]}</span><em>${p.sh[i]}%</em></li>`).join(""); });
      const [rn, rs, rk, ra] = p.r, act = card.querySelector("[data-ws-act]");
      swap(card.querySelector(".wst-rule"), () => { card.querySelector("[data-ws-rn]").textContent = rn; card.querySelector("[data-ws-rs]").textContent = rs; act.className = "ws-pill " + rk; act.textContent = ra; }); };
    const screen = () => { tm.forEach(clearTimeout); tm = []; tr.querySelectorAll(".swap").forEach((x) => x.classList.remove("swap"));   // a new pick takes over cleanly
      if (rm) return fill();
      go.classList.add("press"); out.classList.add("busy");
      tm.push(setTimeout(() => go.classList.remove("press"), 160));
      tm.push(setTimeout(() => { out.classList.remove("busy"); fill(); }, 380)); };
    const pick = (g, b) => { g.querySelectorAll("button").forEach((x) => { x.setAttribute("aria-checked", x === b); x.tabIndex = x === b ? 0 : -1; });
      if (b.dataset.m) { card.dataset.m = b.dataset.m; hint.textContent = hint.dataset[b.dataset.m]; return; }   // same screening, other view: nothing to re-run
      net = b; evm.classList.toggle("on", b.hasAttribute("data-evm"));
      screen(); const code = tr.querySelector(".ws-go code"); swap(code, () => { code.textContent = b.dataset.a; }); };
    tr.querySelectorAll("[role=radiogroup]").forEach((g) => { g.addEventListener("click", (ev) => { const b = ev.target.closest("button"); if (b && b.getAttribute("aria-checked") !== "true") pick(g, b); });
      g.addEventListener("keydown", (ev) => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[ev.key]; if (!d) return; ev.preventDefault();
        const bs = [...g.querySelectorAll("button")], b = bs[(bs.indexOf(document.activeElement) + d + bs.length) % bs.length]; b.focus(); pick(g, b); }); });
    go.addEventListener("click", screen);
    const sees = [...tr.querySelectorAll(".ws-sees li")];
    const glow = (k) => { sees.forEach((li) => li.classList.toggle("on", li.dataset.f === k)); card.querySelectorAll("[data-f]").forEach((el) => el.classList.toggle("hl", el.dataset.f === k)); };
    sees.forEach((li) => { li.addEventListener("pointerenter", (ev) => ev.pointerType === "mouse" && glow(li.dataset.f)); li.addEventListener("pointerleave", () => glow(null));
      li.addEventListener("click", () => glow(li.classList.contains("on") ? null : li.dataset.f)); });
    light(band(D.p[net.textContent].s)[0]);
  }
})();
