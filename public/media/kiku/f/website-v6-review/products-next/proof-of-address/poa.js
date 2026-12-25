/* Proof of address product page: arrivals, the hero timeline, the returned-fields picker. */
(() => {
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // arrivals: each [data-rv] block rises once (idv-next/ivx.css), as on the other product pages
  const rv = document.querySelectorAll(".ivx [data-rv]");
  if (RM || !("IntersectionObserver" in window)) rv.forEach((n) => n.classList.add("in"));
  else { const io = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add("in"); io.unobserve(x.target); } }), { rootMargin: "0px 0px -8% 0px" }); rv.forEach((n) => io.observe(n)); }

  /* ── the hero: one timeline. Capture, name the type, step aside, read three fields, resolve three checks, Approved. Plays once, rests; Replay. ── */
  const h = document.querySelector("[data-poh]");
  if (h) {
    const wrap = h.parentElement, re = wrap.querySelector("[data-poh-re]");
    const part = (k) => h.querySelector(`.poa-bill [data-r="${k}"]`), row = (k) => h.querySelector(`.poh-res [data-k="${k}"]`);
    const READ = ["name", "addr", "date"], CHK = ["age", "id", "file"];
    let T = [], st = new Set(), played = false;
    const at = (ms, f) => T.push(setTimeout(f, ms));
    const set = (...on) => { st = new Set(on); h.className = "poh " + on.join(" "); };
    const add = (...c) => { c.forEach((x) => st.add(x)); h.className = "poh " + [...st].join(" "); };
    const del = (...c) => { c.forEach((x) => st.delete(x)); h.className = "poh " + [...st].join(" "); };
    const clear = () => { T.forEach(clearTimeout); T = []; h.querySelectorAll(".lit, .on").forEach((n) => n.classList.remove("lit", "on")); };
    const end = () => {   // the resting frame: everything read, every check resolved
      set("s-in", "s-read", "s-id", "s-yes"); READ.forEach((k) => row(k).classList.add("on")); CHK.forEach((k) => row(k).classList.add("on")); wrap.classList.add("done"); };
    const still = (f) => { clear(); set("s-still"); f(); void h.offsetWidth; h.classList.remove("s-still"); st.delete("s-still"); };
    const run = () => {
      clear(); wrap.classList.remove("done"); set("s-still"); void h.offsetWidth; set();
      at(80, () => set("s-in"));
      at(1300, () => add("s-fit"));
      at(1900, () => add("s-lock"));
      at(2200, () => add("s-snap"));
      at(2300, () => del("s-snap"));
      at(2600, () => add("s-det"));
      at(4000, () => add("s-read"));
      READ.forEach((k, i) => { at(5200 + i * 950, () => { part(k).classList.add("lit"); row(k).classList.add("on"); }); at(5200 + i * 950 + 900, () => k !== "date" && part(k).classList.remove("lit")); });
      // 1 · document age: the date stays lit until its check resolves
      at(8300, () => row("age").classList.add("on"));
      at(8900, () => part("date").classList.remove("lit"));
      // 2 · name against the verified ID: the ID arrives, both names light, the check resolves
      at(9000, () => add("s-id"));
      at(9700, () => { part("name").classList.add("lit"); add("s-idlit"); });
      at(10300, () => row("id").classList.add("on"));
      at(11000, () => { part("name").classList.remove("lit"); del("s-idlit"); });
      // 3 · the file itself
      at(11200, () => add("s-file"));
      at(11900, () => row("file").classList.add("on"));
      at(12500, () => del("s-file"));
      at(12900, () => add("s-yes"));
      at(13500, () => wrap.classList.add("done"));
    };
    const F = new URLSearchParams(location.search).get("poh");   // review only: ?poh=cap|det|read|chk|res holds one key frame
    const frame = () => still(() => {
      if (F === "cap") set("s-still", "s-in", "s-fit", "s-lock");
      else if (F === "det") set("s-still", "s-in", "s-fit", "s-lock", "s-det");
      else if (F === "read") { set("s-still", "s-in", "s-read"); ["name", "addr"].forEach((k) => row(k).classList.add("on")); part("addr").classList.add("lit"); }
      else if (F === "chk") { set("s-still", "s-in", "s-read", "s-id", "s-idlit"); READ.forEach((k) => row(k).classList.add("on")); row("age").classList.add("on"); part("name").classList.add("lit"); }
      else { end(); st.add("s-still"); h.classList.add("s-still"); } });
    const go = () => { if (played) return; played = true; F ? frame() : RM ? still(end) : run(); };
    re.addEventListener("click", () => (RM ? still(end) : run()));
    // at rest, a row answers the pointer: it lights where its value came from (the print, the ID, the file)
    const SRC = { name: ["name"], addr: ["addr"], date: ["date"], age: ["date"], id: ["name", "s-idlit"], file: ["s-file"] };
    const link = (k, on) => { if (!wrap.classList.contains("done")) return;
      SRC[k].forEach((x) => (x.startsWith("s-") ? (on ? add(x) : del(x)) : part(x).classList.toggle("lit", on))); };
    if (matchMedia("(hover:hover) and (pointer:fine)").matches) h.querySelectorAll(".poh-res [data-k]").forEach((r) => {
      r.addEventListener("pointerenter", () => link(r.dataset.k, true)); r.addEventListener("pointerleave", () => link(r.dataset.k, false)); });
    const start = () => new IntersectionObserver((es, io) => es.forEach((x) => { if (x.isIntersecting) { io.disconnect(); go(); } }), { threshold: .3 }).observe(h);
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(start, start);
  }

  /* ── what you get: one selection that glides between the fields; the picked field lights its part of the result ── */
  document.querySelectorAll("[data-rt]").forEach((rp) => {
    const list = rp.querySelector(".rp-f"), thumb = list.querySelector(".rp-thumb"), bs = [...list.querySelectorAll("button")];
    const place = (b) => { thumb.style.setProperty("--y", b.offsetTop + "px"); thumb.style.setProperty("--h", b.offsetHeight + "px"); };
    const pick = (b) => { bs.forEach((x) => x.setAttribute("aria-pressed", x === b)); rp.dataset.on = b.dataset.f; place(b); };
    bs.forEach((b) => { b.addEventListener("click", () => pick(b)); b.addEventListener("focus", () => pick(b));
      if (matchMedia("(hover:hover) and (pointer:fine)").matches) b.addEventListener("pointerenter", () => pick(b)); });
    rp.querySelectorAll(".rt-c [data-f]").forEach((n) => {   // and the other way: a part of the result picks its field
      const b = bs.find((x) => x.dataset.f === n.dataset.f); n.addEventListener("click", () => pick(b));
      if (matchMedia("(hover:hover) and (pointer:fine)").matches) n.addEventListener("pointerenter", () => pick(b)); });
    const cur = () => bs.find((b) => b.getAttribute("aria-pressed") === "true") || bs[0];
    thumb.style.transition = "none"; place(cur()); requestAnimationFrame(() => (thumb.style.transition = ""));
    new ResizeObserver(() => place(cur())).observe(list);
  });
  // the phone screen is the product's own page: keep it light for visitors in dark mode (bright, never black)
  document.querySelectorAll(".hw-ph iframe").forEach((f) => { const light = () => { try {
    const strip = (g) => { for (let i = g.cssRules.length - 1; i >= 0; i--) { const r = g.cssRules[i];
      if (r.media && /prefers-color-scheme:\s*dark/.test(r.media.mediaText)) g.deleteRule(i); else if (r.cssRules) strip(r); } };
    [...f.contentDocument.styleSheets].forEach(strip); } catch (e) {} };
    f.addEventListener("load", light); light(); });
})();
