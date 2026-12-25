/* Business verification (KYB) product page: arrivals, the hero timeline and its tier switch, the returned-parts picker. */
(() => {
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // arrivals: each [data-rv] block rises once (idv-next/ivx.css), as on the other product pages
  const rv = document.querySelectorAll(".ivx [data-rv]");
  if (RM || !("IntersectionObserver" in window)) rv.forEach((n) => n.classList.add("in"));
  else { const io = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } }), { rootMargin: "0px 0px -8% 0px" }); rv.forEach((n) => io.observe(n)); }

  /* ── the hero: one timeline. Search, the record, Lite → Shareholders → UBOs, a link to each person, each Approved, the session Approved.
        Plays once, rests; Replay. The tier switch is a real control: a pick stops the timeline on its last frame at that tier. ── */
  const h = document.querySelector("[data-kh]");
  if (h) {
    const wrap = h.parentElement, re = wrap.querySelector("[data-kh-re]"), ty = h.querySelector("[data-kh-ty]"), Q = ty.textContent;
    const recs = [...h.querySelectorAll(".kh-card dl div")], ppl = [...h.querySelectorAll(".kb-tree li")].filter((li) => li.querySelector(".kb-ch"));
    const segs = [...h.querySelectorAll(".kh-seg button")];
    let T = [], st = new Set(), played = false;
    const at = (ms, f) => T.push(setTimeout(f, ms));
    const paint = () => (h.className = "kh " + [...st].join(" "));
    const set = (...on) => { st = new Set(on); paint(); };
    const add = (...c) => { c.forEach((x) => st.add(x)); paint(); };
    const del = (...c) => { c.forEach((x) => st.delete(x)); paint(); };
    const sum = h.querySelector("[data-kh-sum]");
    const say = () => {   // what the tier returned, in the console's words; the count of people still to verify changes in place
      const n = +h.dataset.tier, left = ppl.filter((p) => !p.classList.contains("ok")).length;
      const t = n < 2 ? "1 officer" : n < 3 ? "2 owners · 1 officer" : left ? `3 owners · ${left} not verified yet` : "3 owners · all approved";
      if (t === sum.textContent) return; sum.textContent = t; sum.classList.remove("swap"); void sum.offsetWidth; sum.classList.add("swap"); };
    const tier = (n) => { h.dataset.tier = n; segs.forEach((b) => b.setAttribute("aria-pressed", +b.dataset.tier === n)); say(); };
    const clear = () => { T.forEach(clearTimeout); T = []; h.querySelectorAll(".on, .sent, .ok").forEach((n) => n.classList.remove("on", "sent", "ok")); };
    const end = (n = 3) => {   // the resting frame: the record read, every person approved, the tier shown
      ty.textContent = Q; set("s-q", "s-found", "s-card", "s-yes"); recs.forEach((r) => r.classList.add("on")); ppl.forEach((p) => p.classList.add("sent", "ok")); tier(n); wrap.classList.add("done"); };
    const still = (f) => { clear(); set("s-still"); f(); void h.offsetWidth; del("s-still"); };
    // the card grows as it learns, so the stage keeps the finished card's height: it grows down from a fixed top and nothing around it moves
    const hold = () => { wrap.style.minHeight = ""; const was = h.className, n = h.dataset.tier, d = wrap.classList.contains("done");
      clear(); end(); add("s-still"); const px = wrap.offsetHeight; wrap.style.minHeight = px + "px";
      if (!d) { wrap.classList.remove("done"); } h.className = was; h.dataset.tier = n; };
    const run = () => {
      hold(); clear(); wrap.classList.remove("done"); set("s-still"); tier(0); ty.textContent = ""; void h.offsetWidth; set();
      at(80, () => add("s-q"));
      at(500, () => add("s-type"));
      [...Q].forEach((c, i) => at(560 + i * 70, () => (ty.textContent = Q.slice(0, i + 1))));
      const t0 = 560 + Q.length * 70;                     // the name is typed
      at(t0 + 250, () => { del("s-type"); add("s-search"); });
      at(t0 + 1450, () => add("s-found"));                // the registry answers
      at(t0 + 1850, () => add("s-card"));
      recs.forEach((r, i) => at(t0 + 2550 + i * 380, () => r.classList.add("on")));
      const t1 = t0 + 2550 + recs.length * 380 + 300;     // the record is read
      at(t1, () => tier(1));
      at(t1 + 1200, () => tier(2));
      at(t1 + 2400, () => tier(3));
      at(t1 + 3600, () => ppl.forEach((p) => p.classList.add("sent")));   // each person gets their own link, at once
      ppl.forEach((p, i) => at(t1 + 4700 + i * 700, () => { p.classList.add("ok"); say(); }));
      const t2 = t1 + 4700 + ppl.length * 700;
      at(t2 + 100, () => add("s-yes"));
      at(t2 + 700, () => wrap.classList.add("done"));
    };
    const F = new URLSearchParams(location.search).get("kh");   // review only: ?kh=q|rec|lite|sh|ubo|sent|res holds one key frame
    const frame = () => still(() => {
      const base = () => { ty.textContent = Q; set("s-still", "s-q", "s-found", "s-card"); recs.forEach((r) => r.classList.add("on")); };
      if (F === "q") { ty.textContent = Q.slice(0, 9); set("s-still", "s-q", "s-type"); tier(0); }
      else if (F === "rec") { base(); recs.slice(3).forEach((r) => r.classList.remove("on")); tier(0); }
      else if (F === "lite") { base(); tier(1); }
      else if (F === "sh") { base(); tier(2); }
      else if (F === "ubo") { base(); tier(3); }
      else if (F === "sent") { base(); tier(3); ppl.forEach((p) => p.classList.add("sent")); ppl[0].classList.add("ok"); say(); }
      else { end(); st.add("s-still"); paint(); } });
    let rw = 0; addEventListener("resize", () => { if (wrap.offsetWidth !== rw && wrap.classList.contains("done")) { rw = wrap.offsetWidth; const n = +h.dataset.tier; wrap.style.minHeight = ""; clear(); end(3); add("s-still"); wrap.style.minHeight = wrap.offsetHeight + "px"; tier(n); void h.offsetWidth; del("s-still"); } });
    const go = () => { if (played) return; played = true; F ? frame() : RM ? still(end) : run(); };
    re.addEventListener("click", () => (RM ? still(end) : run()));
    segs.forEach((b) => b.addEventListener("click", () => { const n = +b.dataset.tier; if (T.length && !wrap.classList.contains("done")) still(() => end(n)); else if (st.has("s-card")) tier(n); }));
    const start = () => new IntersectionObserver((es, io) => es.forEach((x) => { if (x.isIntersecting) { io.disconnect(); go(); } }), { threshold: .3 }).observe(h);
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(start, start);
  }

  /* ── what you get: one selection that glides between the parts; the picked part lights its place in the business session ── */
  document.querySelectorAll("[data-kg]").forEach((kg) => {
    const list = kg.querySelector(".kg-f"), thumb = list.querySelector(".kg-thumb"), bs = [...list.querySelectorAll("button")], card = kg.querySelector(".kg-c");
    const place = (b) => { thumb.style.setProperty("--y", b.offsetTop + "px"); thumb.style.setProperty("--h", b.offsetHeight + "px"); };
    const pick = (b) => { const f = b.dataset.f; bs.forEach((x) => x.setAttribute("aria-pressed", x === b)); kg.dataset.on = f; place(b);
      card.querySelectorAll("[data-f]").forEach((n) => n.classList.toggle("lit", n.dataset.f === f)); card.classList.toggle("is-status", f === "status"); };
    bs.forEach((b) => { b.addEventListener("click", () => pick(b)); b.addEventListener("focus", () => pick(b));
      if (matchMedia("(hover:hover) and (pointer:fine)").matches) b.addEventListener("pointerenter", () => pick(b)); });
    if (matchMedia("(hover:hover) and (pointer:fine)").matches)   // the card answers too: pointing at a part of the session picks it in the list
      card.querySelectorAll("[data-f]").forEach((n) => n.addEventListener("pointerenter", () => pick(bs.find((x) => x.dataset.f === n.dataset.f))));
    const cur = () => bs.find((b) => b.getAttribute("aria-pressed") === "true") || bs[0];
    thumb.style.transition = "none"; pick(cur()); requestAnimationFrame(() => (thumb.style.transition = ""));
    new ResizeObserver(() => place(cur())).observe(list);
  });
})();
