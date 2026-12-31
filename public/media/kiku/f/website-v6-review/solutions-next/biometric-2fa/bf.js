/* Biometric 2FA: the hero's one play (build.py hero()). The markup is the finished frame; the inline script adds .pre at first paint so the
   start frame shows; this file resets to the start, plays once when the hero is on screen, rests on the finished frame and shows Replay.
   The switch (Passkey / Authenticator app) replays with the other second factor. Reduced motion: the finished frame, no play.
   Off screen or in a hidden tab mid-play: it rests on the finished frame. A press on the hero skips to the end. */
(() => {
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  RM || document.querySelectorAll(".bf-four").forEach((l) => l.classList.add("bf-js"));   // step pictures: first frame until shared/steps.js plays them
  const h = document.querySelector("[data-bfh]");
  if (!h) return;
  const re = h.querySelector("[data-bfh-re]");
  const $ = (s) => h.querySelector(s);
  const row = (k) => h.querySelector(`.bfh-r[data-k="${k}"]`);
  const scr = (n) => h.querySelectorAll(".iv-scr-cv>[data-screen]").forEach((x) => x.classList.toggle("on", x.dataset.screen === n));
  const S = (n) => h.querySelector(`[data-screen="${n}"]`);
  const marks = () => h.querySelectorAll(".bfh-r, .bfh-sms, .bfp, .bfp-opt, .bfp-btn");
  let timers = [], played = false;
  const clear = () => { timers.forEach(clearTimeout); timers = []; };

  const ring = () => {   // the real selfie screen's capture ring (as idv-next/iv.js plays it)
    try {
      const d = h.querySelector('iframe[data-screen="cam"]').contentDocument;
      d?.querySelector("[data-hp-ring]")?.animate({ "--hp-a": ["0deg", "420deg"] }, { duration: 1800, delay: 200, easing: "cubic-bezier(.65,0,.35,1)", fill: "both" });
    } catch (_) { /* not loaded yet: the screen shows its own resting ring */ }
  };

  const start = () => {
    clear();
    marks().forEach((x) => x.classList.remove("ok", "run", "fill", "done", "sel", "sheet", "read", "code", "press"));
    scr("signin");
    re.classList.add("off");
    h.querySelectorAll(".bfh-r").forEach((x) => x.classList.remove("hl"));
    h.classList.remove("pre", "fin");
  };
  const finish = () => {
    clear();
    marks().forEach((x) => x.classList.remove("run", "sheet", "press"));
    h.querySelectorAll(".bfh-r, .bfh-sms").forEach((x) => x.classList.add("ok"));
    S("signin").classList.add("fill", "done");
    S("mfa").classList.add("fill", "done", "read", "ok", "code");
    h.querySelector(`.bfp-opt[data-k="${h.dataset.f}"]`).classList.add("sel");
    scr("ok");
    h.classList.remove("pre"); h.classList.add("fin");
    re.classList.remove("off");
  };

  // one idea per beat, in the order a person goes through it: the email code (first factor); the second factor, answered by a passkey
  // (Face ID fills the glyph) or the authenticator app's code; signed in, tokens issued; a payout from a new device asks for one selfie;
  // the match; the payout goes through. The SMS line closes last: no code was ever sent. Each read beat holds at least ~1.3 s.
  const play = () => {
    start();
    const at = (t, f) => timers.push(setTimeout(f, t));
    const pk = h.dataset.f === "pk";
    at(500, () => { S("signin").classList.add("fill"); row("first").classList.add("run"); });
    at(1500, () => $('[data-screen="signin"] .bfp-btn').classList.add("press"));
    at(1650, () => { $('[data-screen="signin"] .bfp-btn').classList.remove("press"); S("signin").classList.add("done"); row("first").classList.add("ok"); });
    at(2100, () => { scr("mfa"); row("second").classList.add("run"); });
    const opt = h.querySelector(`.bfp-opt[data-k="${h.dataset.f}"]`);
    at(2900, () => opt.classList.add("press", "sel"));
    at(3050, () => opt.classList.remove("press"));
    if (pk) {
      at(3300, () => S("mfa").classList.add("sheet"));
      at(3900, () => S("mfa").classList.add("read"));
      at(4950, () => S("mfa").classList.add("ok"));
      at(5500, () => { S("mfa").classList.remove("sheet"); row("second").classList.add("ok"); });
    } else {
      at(3300, () => S("mfa").classList.add("code"));
      at(3700, () => S("mfa").classList.add("fill"));
      at(4900, () => { S("mfa").classList.add("done"); row("second").classList.add("ok"); });
      at(5500, () => {});
    }
    at(6000, () => { scr("home"); row("tokens").classList.add("run"); });
    at(6500, () => row("tokens").classList.add("ok"));
    at(7700, () => $('[data-screen="home"] .bfp-btn').classList.add("press"));
    at(7850, () => { $('[data-screen="home"] .bfp-btn').classList.remove("press"); scr("cam"); ring(); row("selfie").classList.add("run"); });
    at(10100, () => scr("check"));
    at(11300, () => { scr("ok"); row("selfie").classList.add("ok"); });
    at(12100, () => $(".bfh-sms").classList.add("ok"));
    at(12600, finish);
  };

  // the switch: which built-in second factor answers (live: "a passkey or an authenticator code"); picking one plays that path
  const seg = h.querySelector(".bfh-seg");
  seg.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
    seg.querySelectorAll("button").forEach((x) => { const on = x === b; x.setAttribute("aria-checked", on); x.tabIndex = on ? 0 : -1; });
    h.dataset.f = b.dataset.f;
    RM ? finish() : (played = true, play());
  }));
  seg.addEventListener("keydown", (ev) => {
    if (!/^Arrow(Left|Right|Up|Down)$/.test(ev.key)) return;
    const bs = [...seg.querySelectorAll("button")], i = bs.indexOf(document.activeElement), n = bs[(i + (/Right|Down/.test(ev.key) ? 1 : bs.length - 1)) % bs.length];
    ev.preventDefault(); n.focus(); n.click();
  });
  if (RM) { finish(); return; }
  start();
  new IntersectionObserver(([x]) => {
    if (x.isIntersecting && !played) { played = true; setTimeout(play, 300); }
    if (!x.isIntersecting && played && !h.classList.contains("fin")) finish();
  }, { threshold: .4 }).observe(h);
  document.addEventListener("visibilitychange", () => document.hidden && played && !h.classList.contains("fin") && finish());
  re.addEventListener("click", play);
  // at rest, a Sign-ins row under the pointer shows the screen the person saw at that step (mouse only; the card itself carries the facts)
  const SCR = { first: "signin", second: "mfa", tokens: "home", selfie: "ok" };
  h.querySelectorAll(".bfh-r").forEach((r) => {
    r.addEventListener("pointerenter", (ev) => {
      if (ev.pointerType !== "mouse" || !h.classList.contains("fin")) return;
      h.querySelectorAll(".bfh-r").forEach((x) => x.classList.toggle("hl", x === r));
      S("mfa").classList.toggle("sheet", r.dataset.k === "second" && h.dataset.f === "pk");
      scr(SCR[r.dataset.k]);
    });
  });
  h.querySelector(".bfh-rows").addEventListener("pointerleave", () => {
    if (!h.classList.contains("fin")) return;
    h.querySelectorAll(".bfh-r").forEach((x) => x.classList.remove("hl"));
    S("mfa").classList.remove("sheet"); scr("ok");
  });
  h.addEventListener("pointerdown", (ev) => { if (!h.classList.contains("fin") && played && !ev.target.closest(".bfh-bar")) finish(); });
})();
