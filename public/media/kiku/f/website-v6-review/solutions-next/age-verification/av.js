/* Age verification (/solutions/age-verification): the hero's run and the accuracy bars. Everything else is the family's (sol.js, steps.js).
   Hero: one shopper; the age line you pick (Over 18 / 21 / 25) decides the path. The markup is the finished frame for line 18; an inline
   script empties it before first paint when motion is on, and this plays it once when seen. Classes on .av: s1 selfie, s2 liveness,
   s3 estimate, s4 ID asked, s5 ID read, fin result, back = the shop's checkout again; press = the button pressed. */
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const EST = 23.6, DOB_AGE = 23, MARGIN = 3, A0 = 10, A1 = 34;
  const pos = (a) => ((a - A0) / (A1 - A0)) * 100;

  const av = document.querySelector("[data-av]");
  if (av) {
    // the selfie screen's camera video plays only while that screen is shown and the hero is on screen (emil-performance)
    const selfie = av.querySelector('iframe[data-screen="selfie"]');
    const vid = (on) => { try { const v = selfie.contentDocument.querySelector("video"); if (v) on ? v.play().catch(() => {}) : v.pause(); } catch (_) {} };
    const scr = (k) => { av.querySelectorAll(".iv-scr-cv>[data-screen]").forEach((s) => s.classList.toggle("on", s.dataset.screen === k)); vid(k === "selfie" && onScreen); };
    selfie.addEventListener("load", () => vid(selfie.classList.contains("on") && onScreen));
    const tr = av.querySelector(".av-tr"), n = av.querySelector("[data-av-n]");
    const seg = [...av.querySelectorAll(".av-seg button")];
    let line = 18, timers = [], played = false, runId = 0, onScreen = false;

    const setup = (L) => {
      line = L;
      const inside = Math.abs(EST - L) <= MARGIN, ok = inside ? DOB_AGE >= L : EST >= L;
      av.dataset.line = L; av.dataset.path = inside ? "inside" : "clear"; av.dataset.out = ok ? "ok" : "no";
      tr.style.setProperty("--l", pos(L).toFixed(2));
      av.querySelector("[data-av-l]").textContent = L;
      av.querySelector("[data-av-band]").textContent = (ok ? "Over " : "Under ") + L;
      av.querySelector("[data-av-band-t]").textContent = `Over ${L}. ` + (inside ? "Checked on the ID." : "No document was collected.");
      av.querySelector("[data-av-no-t]").textContent = `Under ${L}. This item can’t be bought on this account.`;
      seg.forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.line === L)));
      return inside;
    };
    const finish = () => {
      timers.forEach(clearTimeout); timers = []; runId++;
      const inside = av.dataset.path === "inside";
      av.className = "av s1 s2 s3" + (inside ? " s4 s5" : "") + " fin back";
      n.textContent = EST; scr("gate");
    };
    const at = (ms, f) => timers.push(setTimeout(f, ms));
    const count = () => {   // stops when a newer run starts (emil-interrupt-ui: an old frame loop must not write over the new run)
      const t0 = performance.now(), d = 700, id = runId;
      const step = (t) => { if (id !== runId) return; const k = Math.min(1, (t - t0) / d); n.textContent = (EST * (1 - Math.pow(1 - k, 3))).toFixed(1); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
    const run = (L) => {
      timers.forEach(clearTimeout); timers = []; runId++;
      const inside = setup(L);
      if (still) return finish();
      av.className = "av"; scr("gate"); n.textContent = "0.0";
      const add = (c) => av.classList.add(...c.split(" "));
      at(900, () => add("press"));
      at(1250, () => { av.classList.remove("press"); add("s1"); scr("selfie"); });
      at(3500, () => add("s2"));
      at(4100, () => { add("s3"); count(); });
      if (!inside) {
        at(5600, () => { add("fin"); scr("done"); });
        at(7600, () => { add("back"); scr("gate"); });
      } else {
        at(5600, () => { add("s4"); scr("scan"); });
        at(8000, () => add("s5"));
        at(9000, () => { add("fin"); scr(av.dataset.out === "ok" ? "done" : "no"); });
        at(11000, () => { add("back"); scr("gate"); });
      }
    };

    seg.forEach((b) => b.addEventListener("click", () => { played = true; run(+b.dataset.line); }));
    av.querySelector("[data-av-re]").addEventListener("click", () => { played = true; run(line); });
    // plays once when first seen; the observer stays to pause the camera video off screen
    new IntersectionObserver((es) => es.forEach((x) => {
      onScreen = x.isIntersecting; vid(onScreen && selfie.classList.contains("on"));
      if (onScreen && !played && !still) { played = true; run(line); }
    }), { threshold: .35 }).observe(av);
    document.addEventListener("visibilitychange", () => vid(!document.hidden && onScreen && selfie.classList.contains("on")));
    if (still) finish();
  }

  // step pictures (shared steps.js replays .go on every hover): this page's reveals play once, then rest (no snap back to empty)
  document.querySelectorAll(".av-pic").forEach((p) => {
    const seen = () => p.classList.add("av-seen");
    if (still || p.classList.contains("go")) seen(); else p.addEventListener("st:play", seen, { once: true });
    // the step's selfie video plays only while its card is on screen
    const f = p.querySelector("iframe");
    if (f) new IntersectionObserver((es) => es.forEach((x) => { try { const v = f.contentDocument.querySelector("video"); if (v) x.isIntersecting ? v.play().catch(() => {}) : v.pause(); } catch (_) {} })).observe(p);
  });

  // accuracy: the bars grow once, when the table is seen
  const acc = document.querySelector("[data-av-acc]");
  if (acc) {
    if (still) acc.classList.add("in");
    else { const io = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { acc.classList.add("in"); io.disconnect(); } }), { threshold: .25 }); io.observe(acc); }
  }
})();
