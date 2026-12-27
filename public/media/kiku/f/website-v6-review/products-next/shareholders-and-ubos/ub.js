/* UBO verification: arrivals, the hero timeline and its threshold slider; the family picker comes from od.js's twin below. Opus-made 18 Dec. */
(() => {
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FINE = matchMedia("(hover:hover) and (pointer:fine)").matches;
  const rv = document.querySelectorAll(".ivx [data-rv]");
  if (RM || !("IntersectionObserver" in window)) rv.forEach((n) => n.classList.add("in"));
  else { const io = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } }), { rootMargin: "0px 0px -8% 0px" }); rv.forEach((n) => io.observe(n)); }

  /* ── the hero: layer 1 → the corporate owner's KYB → layer 2 → layer 3 → effective shares → the threshold picks the owners → each verified.
        After the rest the threshold is a real slider. ── */
  const h = document.querySelector("[data-ub]");
  if (h) {
    const wrap = h.parentElement, re = wrap.querySelector("[data-ub-re]"), sum = h.querySelector("[data-ub-sum]"), inp = h.querySelector("#ub-t"), out = h.querySelector("[data-ub-out]");
    const rows = [...h.querySelectorAll(".ub-tree>li")], ppl = rows.filter((r) => r.classList.contains("ub-p"));
    const L = (n) => rows.filter((r) => r.dataset.lv === String(n)), co = (k) => rows.find((r) => r.dataset.k === k);
    let T = [], st = new Set(), thr = 25, verified = new Set();
    const at = (ms, f) => T.push(setTimeout(f, ms));
    const paint = () => (h.className = "ub " + [...st].join(" "));
    const add = (...c) => { c.forEach((x) => st.add(x)); paint(); };
    const del = (...c) => { c.forEach((x) => st.delete(x)); paint(); };
    const say = (t) => { if (t === sum.textContent) return; sum.textContent = t; sum.classList.remove("swap"); void sum.offsetWidth; sum.classList.add("swap"); };
    const setT = (v) => { thr = v; h.style.setProperty("--t", v / 50); inp.value = v; out.textContent = v + "%"; };
    const split = () => ppl.forEach((p) => { const u = +p.dataset.eff >= thr; p.classList.toggle("ubo", u); p.classList.toggle("low", !u); });
    const tally = () => {
      const n = ppl.filter((p) => p.classList.contains("in")).length;
      const lv = Math.max(0, ...rows.filter((r) => r.classList.contains("in")).map((r) => +r.dataset.lv));
      if (!st.has("s-th")) return say(lv < 2 ? (lv ? "Direct shareholders" : "") : `${lv} layers · ${n} ${n > 1 ? "people" : "person"}`);
      const u = ppl.filter((p) => p.classList.contains("ubo")), ok = u.filter((p) => p.classList.contains("ok")).length;
      st.delete("s-yes"); st.delete("s-rev");
      if (!u.length) { say(`No one meets the ${thr}% threshold`); if (st.has("s-end")) st.add("s-rev"); paint(); return; }
      const w = `${u.length} beneficial owner${u.length > 1 ? "s" : ""}`;
      if (!st.has("s-screen")) return say(`${w} at ${thr}%`);
      say(ok === u.length ? `${w} · all approved` : `${w} · ${u.length - ok} not verified yet`);
      if (ok === u.length && st.has("s-end")) st.add("s-yes"); paint();
    };
    const clear = () => { T.forEach(clearTimeout); T = []; };
    const end = () => { clear(); st = new Set(["s-card", "s-eff", "s-th", "s-screen", "s-end"]); setT(25); verified = new Set(["ava", "leo"]);
      rows.forEach((r) => { r.classList.add("in"); r.classList.toggle("ok", r.classList.contains("ub-co") || verified.has(r.dataset.k)); });
      split(); paint(); tally(); wrap.classList.add("done"); };
    const still = (f) => { add("s-still"); f(); add("s-still"); void h.offsetWidth; del("s-still"); };
    const hold = () => { wrap.style.minHeight = ""; still(end); wrap.style.minHeight = wrap.offsetHeight + "px"; };
    const run = () => {
      hold(); clear(); wrap.classList.remove("done");
      still(() => { st = new Set(); setT(25); verified = new Set(); rows.forEach((r) => r.classList.remove("in", "ok", "ubo", "low")); sum.textContent = ""; paint(); });
      at(100, () => add("s-card"));
      at(1000, () => { L(1).forEach((r) => r.classList.add("in")); tally(); });                              // the registry's direct shareholders
      at(2400, () => co("grp").classList.add("ok"));                                                          // the corporate owner's own KYB
      at(2800, () => { rows.filter((r) => r.dataset.lv === "2").forEach((r) => r.classList.add("in")); tally(); });
      at(4000, () => co("ven").classList.add("ok"));
      at(4400, () => { L(3).forEach((r) => r.classList.add("in")); tally(); });
      at(5800, () => add("s-eff"));                                                                            // each person's share along the chain
      at(7000, () => { add("s-th"); split(); tally(); });                                                     // the threshold falls across the bars
      at(8200, () => { add("s-screen"); tally(); });
      ["ava", "leo"].forEach((k, n) => at(9000 + n * 700, () => { co(k).classList.add("ok"); verified.add(k); tally(); }));
      at(10500, () => { add("s-end"); tally(); });
      at(11000, () => wrap.classList.add("done"));
    };
    inp.addEventListener("input", () => {   // drag the threshold: the owners change; a new owner gets verified, as in the play
      const v = +inp.value; if (!wrap.classList.contains("done")) still(end);
      setT(v); split(); tally();
      clear(); ppl.filter((p) => p.classList.contains("ubo") && !p.classList.contains("ok")).forEach((p, n) => at(1200 + n * 600, () => { p.classList.add("ok"); tally(); }));
    });
    const F = new URLSearchParams(location.search).get("ub");   // review only: ?ub=l2|eff|th holds one key frame
    const frame = () => { hold(); still(() => { end(); st = new Set(["s-card"]); rows.forEach((r) => r.classList.remove("ok", "ubo", "low"));
      if (F === "l2") { L(3).forEach((r) => r.classList.remove("in")); co("grp").classList.add("ok"); }
      if (F === "eff" || F === "th") { st.add("s-eff"); rows.filter((r) => r.classList.contains("ub-co")).forEach((r) => r.classList.add("ok")); }
      if (F === "th") { st.add("s-th"); split(); }
      paint(); tally(); }); };
    let played = false;
    const go = () => { if (played) return; played = true; F ? frame() : RM ? still(end) : run(); };
    re.addEventListener("click", () => (RM ? still(end) : run()));
    let rw = 0; addEventListener("resize", () => { if (wrap.offsetWidth !== rw && wrap.classList.contains("done")) { rw = wrap.offsetWidth; hold(); } });
    const start = () => new IntersectionObserver((es, io) => es.forEach((x) => { if (x.isIntersecting) { io.disconnect(); go(); } }), { threshold: .3 }).observe(h);
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(start, start);
  }

  /* ── the family picker (same behaviour as Director verification's od.js) ── */
  document.querySelectorAll("[data-kx]").forEach((kx) => {
    const list = kx.querySelector(".kx-f"), thumb = list.querySelector(".kx-thumb"), bs = [...list.querySelectorAll("button")], card = kx.querySelector(".kx-c");
    const place = (b) => { const li = b.parentElement; [["--x", li.offsetLeft], ["--y", li.offsetTop], ["--w", li.offsetWidth], ["--h", li.offsetHeight]].forEach(([k, v]) => thumb.style.setProperty(k, v + "px")); };
    const pick = (b) => { const f = b.dataset.f; bs.forEach((x) => x.setAttribute("aria-pressed", x === b)); place(b);
      card.querySelectorAll("[data-f]").forEach((n) => n.classList.toggle("lit", n.dataset.f.split(" ").includes(f))); };
    bs.forEach((b) => { b.addEventListener("click", () => pick(b)); b.addEventListener("focus", () => pick(b)); if (FINE) b.addEventListener("pointerenter", () => pick(b)); });
    if (FINE) card.querySelectorAll("[data-f]").forEach((n) => n.addEventListener("pointerenter", () => { const b = bs.find((x) => x.dataset.f === n.dataset.f.split(" ")[0]); if (b) pick(b); }));
    const cur = () => bs.find((b) => b.getAttribute("aria-pressed") === "true") || bs[0];
    thumb.style.transition = "none"; pick(cur()); requestAnimationFrame(() => (thumb.style.transition = ""));
    new ResizeObserver(() => place(cur())).observe(list);
  });
})();
