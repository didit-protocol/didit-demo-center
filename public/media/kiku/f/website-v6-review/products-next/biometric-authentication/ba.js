/* Biometric authentication: the hero run, the reference order you switch, the returned items, arrivals. No library. */
(() => {
  const page = document.querySelector(".bap");
  if (!page) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ── the hero. How far the re-check has got: 0 nothing yet, 1 session requested, 2 selfie captured, 3 liveness approved,
  //    4 stored face found, 5 face match approved, 6 both approved.
  const h = $("[data-bah]");
  if (h) {
    const KEYS = ["rq", "cap", "lv", "ref", "fm", "ok"];
    let timers = [], state = "idle";
    const apply = (lv) => KEYS.forEach((k, i) => h.classList.toggle(k, lv > i));
    const stop = () => { timers.forEach(clearTimeout); timers = []; };
    const reset = () => { stop(); h.classList.add("rs"); h.classList.remove("fin"); apply(0); void h.offsetWidth; h.classList.remove("rs"); };
    const BEATS = [[400, 1], [1400, 2], [3300, 3], [4100, 4], [5300, 5], [6000, 6]];
    const run = () => {
      reset(); state = "running";
      BEATS.forEach(([t, lv]) => timers.push(setTimeout(() => apply(lv), t)));
      timers.push(setTimeout(() => { state = "done"; h.classList.add("fin"); }, 7000));
    };
    if (!still) {
      h.classList.add("run"); reset();
      new IntersectionObserver(([en]) => {
        if (en.isIntersecting && state === "idle") run();
        else if (!en.isIntersecting && state === "running") { reset(); state = "idle"; }
      }, { threshold: .35 }).observe(h);
      $("[data-bah-re]", h).addEventListener("click", run);
    }
  }

  // ── step 1: the three liveness methods. Passive is the selfie alone; 3D Flash lights the face rose and blue; 3D Action and Flash turns the
  //    head (the flow's own clip) while the light flashes. Plays once with the card, and each method on its own when picked.
  const lv = $(".hw-lv");
  if (lv) {
    const pic = lv.closest(".st-pic"), bs = $$("button[data-m]", lv), turn = $(".hw-v2", lv);
    let tm = [];
    const stop = () => { tm.forEach(clearTimeout); tm = []; };
    const show = (m) => {
      lv.dataset.m = m; bs.forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.m === m)));
      lv.classList.remove("fl");
      if (m > 0) { void lv.offsetWidth; lv.classList.add("fl"); }
      if (m === 2) { turn.currentTime = 0; if (!still) turn.play().catch(() => {}); } else turn.pause();
    };
    pic.addEventListener("st:play", () => { stop(); show(0); tm = [setTimeout(() => show(1), 1700), setTimeout(() => show(2), 3800)]; });
    bs.forEach((b) => b.addEventListener("click", (ev) => { ev.stopPropagation(); stop(); show(+b.dataset.m); }));
  }
  if (still) $$("video[autoplay]").forEach((v) => { v.removeAttribute("autoplay"); v.pause(); });

  // ── the reference order: the first source still on is the face Didit uses; none on lights the note
  const ref = $("[data-ba-ref]");
  if (ref) {
    const bs = $$("[data-ref]", ref);
    const draw = () => {
      const first = bs.find((b) => b.getAttribute("aria-checked") === "true");
      bs.forEach((b) => b.classList.toggle("used", b === first));
      ref.classList.toggle("none", !first);
    };
    bs.forEach((b) => b.addEventListener("click", () => { b.setAttribute("aria-checked", String(b.getAttribute("aria-checked") !== "true")); draw(); }));
    draw();
  }

  // ── what you get: an item lights its part of the console card
  const rt = $("[data-rt]");
  if (rt) {
    const pick = (f) => {
      $$(".rp-f button", rt).forEach((b) => b.classList.toggle("on", b.dataset.f === f));
      $$(".rt [data-f]", rt).forEach((s) => s.classList.toggle("hl", s.dataset.f === f));
    };
    $$(".rp-f button", rt).forEach((b) => {
      b.addEventListener("click", () => pick(b.dataset.f));
      b.addEventListener("pointerenter", (ev) => ev.pointerType === "mouse" && pick(b.dataset.f));
      b.addEventListener("focus", () => pick(b.dataset.f));
    });
    $$(".rt [data-f]", rt).forEach((el) => el.addEventListener("pointerenter", (ev) => ev.pointerType === "mouse" && pick(el.dataset.f)));
    pick("lv");
  }

  // ── arrivals
  if (!still && "IntersectionObserver" in window) {
    page.classList.add("rv-js");
    const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { rootMargin: "0px 0px -8% 0px" });
    $$("[data-rv]").forEach((el) => io.observe(el));
  }
})();
