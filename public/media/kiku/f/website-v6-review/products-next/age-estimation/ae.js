/* Age estimation: the hero run, the band switch, the outcome you drag, the returned fields, arrivals. No library. */
(() => {
  const page = document.querySelector(".aep");
  if (!page) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const AGE = 23.6, LIMIT = 18, DOB = "23 · born 05/04/2003";

  const A0 = 13, A1 = 33, pos = (a) => (a - A0) / (A1 - A0) * 100;
  // the range an age falls in, as the console's badges read: Declined < lo, Require ID lo to hi, Approved >= hi (whole years)
  const zone = (age, hi) => { const y = Math.floor(age); return y < LIMIT ? "no" : y < hi ? "id" : "ok"; };

  // ── the hero. State = where "Require ID" ends (hi) and how far the check has got:
  //    0 nothing yet, 1 selfie captured, 2 age estimated, 3 decided on the ranges, 4 birth date read, 5 photo matched, 6 approved after the ID.
  //    With Require ID 18–21 the estimate is clear of it, so step 3 is already the end: approved on the selfie alone.
  const h = $("[data-aeh]");
  if (h) {
    const inp = $("[data-aeh-in]", h), n = $("[data-aeh-n]", h), sub = $("[data-aeh-sub]", h), pl = $("[data-aeh-pill]", h), ar = $(".ae-ar", h), hiH = $(".ar-h.hi", h);
    const row = Object.fromEntries($$("[data-r]", h).map((d) => [d.dataset.r, d]));
    let timers = [], raf = 0, state = "idle", cur = { hi: 25, lv: 6 };
    const say = (el, t) => { if (el.textContent === t) return; el.textContent = t; el.classList.remove("sw"); void el.offsetWidth; el.classList.add("sw"); };
    const count = () => {
      const t0 = performance.now(), D = 1100;
      const step = (t) => { const p = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - p, 3); n.textContent = (AGE * e).toFixed(1); if (p < 1) raf = requestAnimationFrame(step); };
      cancelAnimationFrame(raf); raf = requestAnimationFrame(step);
    };
    const nums = (v) => $$("[data-hi]", ar).forEach((e) => { e.textContent = v; });
    const apply = (hi, lv, now) => {
      const z = zone(AGE, hi), pass = z === "ok", was = cur; cur = { hi, lv };
      const on = { cap: lv >= 1, est: lv >= 2, dec: lv >= 3, id: !pass && lv >= 3, dob: !pass && lv >= 4, pm: !pass && lv >= 5, ok: pass ? lv >= 3 : lv >= 6 };
      for (const k in on) h.classList.toggle(k, on[k]);
      ar.style.setProperty("--hi", pos(hi).toFixed(1)); ar.dataset.z = lv >= 3 ? z : ""; ar.classList.toggle("doc", on.dob);
      inp.value = hi; inp.setAttribute("aria-valuetext", `${hi}. Estimated age ${AGE}: ${pass ? "approved on the selfie" : "an ID is required"}`);
      if (now || was.hi === hi) nums(hi);
      else {                                       // the handle is pulled by the run: the badge ages count with it
        const d = Math.sign(hi - was.hi), k = Math.abs(hi - was.hi);
        for (let i = 1; i <= k; i++) timers.push(setTimeout(() => nums(was.hi + d * i), 900 * i / k));
        hiH.classList.add("held"); timers.push(setTimeout(() => hiH.classList.remove("held"), 1050));
      }
      const [c, t] = lv < 3 ? ["", "Checking"] : on.ok ? ["ok", "Approved"] : ["rv", "ID check"];
      pl.className = "bn-pill " + c; pl.textContent = t;
      if (lv < 2) { cancelAnimationFrame(raf); n.textContent = "–"; }
      else if (lv === 2 && was.lv < 2 && !now) count();
      else if (lv > 2) { cancelAnimationFrame(raf); n.textContent = AGE.toFixed(1); }
      say(sub, lv < 1 ? "Waiting for the selfie" : lv < 2 ? "Estimating from the selfie" : on.dob ? "Estimated from the selfie\u00a0· the document says 23" : "Estimated from the selfie");
      say(row.dob, lv < 3 ? "–" : pass ? "Not asked" : lv < 4 ? "Reading the ID" : DOB);
      say(row.pm, lv < 3 ? "–" : pass ? "Not asked" : lv < 5 ? "Waiting" : "Matches the selfie");
    };
    const stop = () => { timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(raf); hiH.classList.remove("held"); };
    const reset = () => {
      stop(); h.classList.add("rs"); ar.classList.add("drag"); h.classList.remove("fin"); apply(21, 0, true);
      void h.offsetWidth; h.classList.remove("rs"); ar.classList.remove("drag");
    };
    // Require ID 18–21: selfie, estimate, approved. Then the handle is pulled to 25 and the same estimate goes to the ID check.
    const BEATS = [[300, 21, 1], [1700, 21, 2], [3100, 21, 3], [5200, 25, 3], [6500, 25, 4], [7600, 25, 5], [8600, 25, 6]];
    const run = () => {
      reset(); state = "running";
      BEATS.forEach(([t, hi, lv]) => timers.push(setTimeout(() => apply(hi, lv), t)));
      timers.push(setTimeout(() => { state = "done"; h.classList.add("fin"); }, 9200));
    };
    // your hand on the handle: the run stops where it is and the check is shown finished for the ranges you set
    inp.addEventListener("input", () => {
      const v = Math.max(LIMIT + 1, Math.min(31, +inp.value));
      stop(); state = "done"; ar.classList.add("drag"); apply(v, 6, true); h.classList.add("fin");
    });
    ["change", "pointerup", "blur"].forEach((e) => inp.addEventListener(e, () => ar.classList.remove("drag")));
    if (!still) {
      h.classList.add("run"); reset();
      new IntersectionObserver(([en]) => {
        if (en.isIntersecting && state === "idle") run();
        else if (!en.isIntersecting && state === "running") { reset(); state = "idle"; }
      }, { threshold: .35 }).observe(h);
      $("[data-aeh-re]", h).addEventListener("click", run);
    }
  }

  // ── the three outcomes: whole years, as a workflow compares them. Below the limit: declined; up to the band's end: ID check; above: approved.
  const oc = $("[data-oc]");
  if (oc) {
    const inp = $("[data-oc-in]", oc), out = $("[data-oc-n]", oc), pl = $("[data-oc-pill]", oc), sc = $(".ae-ar", oc), keys = $$(".oc-key>div", oc);
    const min = +inp.min, max = +inp.max;
    const draw = () => {
      const v = +inp.value, z = zone(v, 25);
      out.textContent = v; sc.style.setProperty("--p", ((v - min) / (max - min) * 100).toFixed(1)); sc.dataset.z = z;
      pl.className = "bn-pill " + { no: "no", id: "rv", ok: "ok" }[z]; pl.textContent = { no: "Declined", id: "ID check", ok: "Approved" }[z];
      inp.setAttribute("aria-valuetext", `${v}, ${pl.textContent}`);
      keys.forEach((k) => k.classList.toggle("on", k.classList.contains("k-" + z)));
    };
    inp.addEventListener("input", draw); draw();
  }

  // ── what you get: a field brings its part of the console card forward (the rest steps back); at rest the whole card is shown
  const rt = $("[data-rt]");
  if (rt) {
    const card = $(".rt", rt), list = $(".rp-f", rt);
    const pick = (f) => {
      $$(".rp-f button", rt).forEach((b) => b.classList.toggle("on", b.dataset.f === f));
      $$(".rt [data-f]", rt).forEach((s) => s.classList.toggle("hl", s.dataset.f === f));
      card.classList.toggle("dim", !!f);
    };
    $$(".rp-f button", rt).forEach((b) => {
      b.addEventListener("click", () => pick(b.classList.contains("on") && !b.matches(":hover") ? "" : b.dataset.f));
      b.addEventListener("pointerenter", (ev) => ev.pointerType === "mouse" && pick(b.dataset.f));
      b.addEventListener("focus", () => pick(b.dataset.f));
      b.addEventListener("blur", () => pick(""));
    });
    list.addEventListener("pointerleave", (ev) => ev.pointerType === "mouse" && pick(""));
  }

  // ── arrivals
  if (!still && "IntersectionObserver" in window) {
    page.classList.add("rv-js");
    const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { rootMargin: "0px 0px -8% 0px" });
    $$("[data-rv]").forEach((el) => io.observe(el));
  }
})();
