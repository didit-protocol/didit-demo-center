/* Questionnaires: the hero's play (write → publish → appears in the flow → answered → lands in the session), the answers you can pick
   yourself afterwards, and the "What you get" picker. The resting state is the page's default; this script only walks to it.
   Every run can be cut off: Replay, the tabs and a picked answer clear the timers and start from where things stand. */
(() => {
  // What you get: at rest the whole card reads; pointing at an item or at its part of the card (or picking it, on touch and keyboard) lights both
  document.querySelectorAll("[data-qg]").forEach((g) => {
    const btns = [...g.querySelectorAll("button[data-f]")], list = g.querySelector(".qg-f"), card = g.querySelector(".qg-card"); let pinned = "";
    const show = (f, lit) => { g.dataset.on = f; btns.forEach((b) => b.classList.toggle("is-lit", !!lit && b.dataset.f === f)); };
    btns.forEach((b) => {
      b.addEventListener("click", () => { pinned = pinned === b.dataset.f ? "" : b.dataset.f; btns.forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.f === pinned))); show(pinned); });
      b.addEventListener("pointerenter", (ev) => ev.pointerType === "mouse" && show(b.dataset.f));
      b.addEventListener("focus", () => b.matches(":focus-visible") && show(b.dataset.f));
    });
    list.addEventListener("pointerleave", () => show(pinned));
    list.addEventListener("focusout", () => show(pinned));
    card.querySelectorAll("[data-f]").forEach((el) => el.addEventListener("pointerenter", (ev) => ev.pointerType === "mouse" && show(el.dataset.f, true)));
    card.addEventListener("pointerleave", () => show(pinned));
  });

  const root = document.querySelector("[data-qh]"); if (!root) return;
  const BEATS = ["s-type", "s-opts", "s-rule", "s-cur", "s-pub", "s-flow", "s-pick", "s-sent", "s-land"], LIVE = ["is-play", "s-press", "s-cpress", "s-tap1", "s-tap2"];
  const seg = [...root.querySelectorAll(".qh-seg button")], q = root.querySelector("[data-qh-type]"), fld = q.parentElement, text = q.textContent;
  const cards = [...root.querySelectorAll(".qf-c")], ans = root.querySelector("[data-qh-ans]"), say = root.querySelector("[data-qh-say]"), RULE = root.dataset.pick;
  const motion = document.documentElement.classList.contains("qn-js");
  const narrow = () => getComputedStyle(root.querySelector(".qh-seg")).display !== "none";
  let timers = [];
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));
  const stop = () => { timers.forEach(clearTimeout); timers = []; };
  const view = (v) => { root.dataset.v = v; seg.forEach((b) => b.setAttribute("aria-checked", String(b.dataset.v === v))); };
  const choose = (o) => { cards.forEach((c) => { const on = c.dataset.o === o; c.classList.toggle("is-pick", on); c.setAttribute("aria-checked", String(on)); });
    ans.textContent = o; root.dataset.r = o === RULE ? "review" : "ok"; };
  const finish = () => { stop(); root.classList.add(...BEATS); root.classList.remove(...LIVE); q.textContent = text; q.classList.remove("typing"); fld.classList.add("is-filled"); };
  const reset = () => { stop(); root.classList.remove(...BEATS, ...LIVE); root.classList.add("is-play"); q.textContent = ""; q.classList.remove("typing"); fld.classList.remove("is-filled"); choose(RULE); };
  const on = (c) => root.classList.add(c), off = (c) => root.classList.remove(c);
  const play = () => {
    reset(); view("build"); root.dataset.c = "build";
    at(500, () => { on("s-type"); fld.classList.add("is-filled"); q.classList.add("typing");
      [...text].forEach((_, i) => at(i * 46, () => { q.textContent = text.slice(0, i + 1); })); });
    at(1900, () => { q.classList.remove("typing"); on("s-opts"); });
    at(2700, () => on("s-rule"));
    at(3350, () => on("s-cur"));                                   // the pointer travels to Publish
    at(4150, () => on("s-cpress"));
    at(4300, () => { off("s-cpress"); on("s-pub"); });
    at(5000, () => { view("answer"); root.dataset.c = "flow"; on("s-flow"); });
    at(6500, () => on("s-tap1"));                                  // the finger lands on Crypto
    at(6700, () => { root.dataset.c = "pick"; on("s-pick"); });
    at(6950, () => off("s-tap1"));
    at(7500, () => on("s-tap2"));                                  // and on Next
    at(7650, () => on("s-press"));
    at(7820, () => { off("s-press"); on("s-sent"); });
    at(8000, () => off("s-tap2"));
    at(8500, () => { view("result"); root.dataset.c = "result"; });
    at(9050, () => on("s-land"));
    at(10300, () => off("is-play"));
  };
  // after the play, an answer on the phone is yours to pick: Next presses itself, the answer lands again and the rule decides again
  const pick = (o) => {
    finish(); off("s-land"); off("s-sent"); choose(o); root.dataset.c = "pick";
    at(380, () => on("s-press"));
    at(540, () => { off("s-press"); on("s-sent"); });
    at(narrow() ? 900 : 640, () => { view("result"); root.dataset.c = "result"; });
    at(narrow() ? 1350 : 760, () => { on("s-land"); say.textContent = `${o}: ${o === RULE ? "the rule fires, questionnaire In Review" : "no rule fires, questionnaire Approved"}.`; });
  };
  cards.forEach((c) => c.addEventListener("click", () => pick(c.dataset.o)));
  root.querySelector("[data-qh-pick]").addEventListener("keydown", (ev) => {
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[ev.key]; if (!d) return;
    ev.preventDefault(); const n = cards[(cards.indexOf(document.activeElement) + d + cards.length) % cards.length]; n.focus(); pick(n.dataset.o);
  });
  seg.forEach((b) => b.addEventListener("click", () => { finish(); view(b.dataset.v); root.dataset.c = { build: "build", answer: "pick", result: "result" }[b.dataset.v]; }));
  root.querySelector("[data-qh-re]").addEventListener("click", play);
  if (!motion) return;
  reset();
  new IntersectionObserver((es, io) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); play(); } }, { threshold: 0.5 }).observe(root);
})();
