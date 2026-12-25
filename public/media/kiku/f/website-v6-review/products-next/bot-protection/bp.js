/* Bot protection: the hero stream, the protections ↔ feed panel, the field ↔ card highlight, arrivals. No library. */
(() => {
  const page = document.querySelector(".bpp");
  if (!page) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ── the hero: attempts at the door. A person passes behind it and is signed in. A bot tries the door, stops against it, shows what it
  //    is (its face turns into a chip, the door says why) and is set aside with the stopped ones. It plays six attempts once when seen;
  //    "Sign in as a person" and "Send a bot" send more at any time (a click drops what is left of the autoplay; at most two wait).
  //    No JS: the markup is the last frame. Reduced motion: that frame, and the buttons still work, without travel.
  const bph = $("[data-bph]");
  if (bph) {
    const D = JSON.parse(bph.dataset.bph), st = $(".bph-st", bph), inner = $(".bph-in", bph), door = $(".bph-door", bph);
    const num = $("[data-n]", door), dB = $("[data-db]", door), dW = $("[data-dw]", door), nTop = $("[data-top]", bph), nLow = $("[data-low]", bph), say = $("[data-say]", bph);
    const TOP = 36, LANE = 120, TOUCH = 140, ROW = 320, STEP = 72, OUT = "cubic-bezier(.19,1,.22,1)", INOUT = "cubic-bezier(.645,.045,.355,1)";
    bph.classList.add("js");
    const fit = () => { const nar = bph.parentElement.clientWidth < 520; bph.classList.toggle("nar", nar); bph.style.setProperty("--k", st.clientWidth / (nar ? 400 : 600)); };
    new ResizeObserver(fit).observe(bph.parentElement); fit();
    const put = (c, v) => Object.entries(v).forEach(([k, x]) => c.style.setProperty("--" + k, x));
    let stop = $$('.bph-c[data-k="s"]', inner), pass = $$('.bph-c[data-k="p"]', inner), stopped = D.end;
    const lay = () => {
      stop.forEach((c, j) => { c.classList.toggle("bk", j > 0); put(c, j > 2 ? { y: TOP - 16 + "px", s: .9, o: 0 } : { y: TOP - j * 8 + "px", s: 1 - j * .05, o: [1, .55, .3][j] }); });
      pass.forEach((c, j) => put(c, { y: ROW + j * STEP + "px", s: 1, o: j > 2 ? 0 : 1 }));
      [...stop.splice(4), ...pass.splice(4)].forEach((c) => c.remove());   // already faded out one step earlier
    };
    const count = () => { num.textContent = (++stopped).toLocaleString("en-US"); num.classList.remove("tick"); void num.offsetWidth; num.classList.add("tick"); };
    const card = (a) => {
      const c = document.createElement("div");
      c.className = "bph-c"; c.dataset.k = a.bot ? "s" : "p";
      c.innerHTML = `<i class="bph-t">${D.ico.person}${D.ico[a.icon || "bot"]}</i><span class="bph-tx"><b></b><span class="bph-sub"><small></small>${a.bot ? '<small class="bph-why"></small>' : ""}</span></span>${a.bot ? D.pill.bl : D.pill.ok}`;
      $("b", c).textContent = a.who; $("small", c).textContent = a.sub; if (a.bot) $(".bph-why", c).textContent = a.why;
      put(c, { y: LANE - 24 + "px", s: .97, o: 0 });
      inner.insertBefore(c, door);
      return c;
    };
    let q = [], busy = false;
    const wait = (t) => new Promise((r) => setTimeout(r, t));
    const go = async (a) => {
      const c = card(a); void c.offsetWidth;
      put(c, { y: LANE + "px", s: 1, o: 1, d: ".55s", e: OUT });           // it arrives, looking like anyone
      await wait(380); door.classList.add("chk");                        // the door checks it
      if (!a.bot) {
        await wait(260); door.classList.remove("chk"); c.classList.add("v");
        put(c, { d: ".7s", e: INOUT }); pass.unshift(c); lay();             // behind the door and down, signed in; the rows below make room
        nLow.textContent = +nLow.textContent + 1; say.textContent = a.who + ": signed in.";
        await wait(450); return;
      }
      await wait(180); put(c, { y: TOUCH + "px", d: ".3s", e: OUT });       // it tries the door and stops against it
      await wait(240); door.classList.replace("chk", "bl"); c.classList.add("bot", "v");
      dB.textContent = a.door; dW.textContent = a.dwhy; say.textContent = a.who + ": " + a.door + " " + a.dwhy + ".";
      await wait(1500);                                                   // long enough to read
      door.classList.remove("bl"); count(); c.classList.add("out");
      put(c, { d: ".7s", e: INOUT }); stop.unshift(c); lay();               // set aside on the stopped stack
      nTop.textContent = +nTop.textContent + 1;
      await wait(380);
    };
    const pump = async () => { if (busy) return; busy = true; while (q.length) await go(q.shift()); busy = false; };
    let pi = 0, bi = 0;
    const next = { person: () => D.more[pi++ % D.more.length], bot: () => ({ ...D.bot, who: bi++ ? `user.${1000 + Math.floor(Math.random() * 9000)}@mail.example` : "signup.bot.0042@mail.example" }) };
    $$("[data-send]", bph).forEach((b) => b.addEventListener("click", () => {
      q = q.filter((x) => !x.auto);
      if (q.length < 2) { q.push(next[b.dataset.send]()); pump(); }
    }));
    if (!still) {   // play from empty when first seen
      [...stop, ...pass].forEach((c) => c.remove()); stop = []; pass = [];
      nTop.textContent = 0; nLow.textContent = 0;
      stopped = D.end - D.auto.filter((a) => a.bot).length; num.textContent = stopped.toLocaleString("en-US");
      const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { io.disconnect(); q.push(...D.auto.map((a) => ({ ...a, auto: true }))); pump(); } }, { threshold: .35 });
      io.observe(st);
    }
  }

  // ── see it in action: a policy's mode decides what its attempt becomes in the feed; the switch turns every policy off
  const lab = $("[data-bp-lab]");
  if (lab) {
    const D = JSON.parse(lab.dataset.bpLab), on = $("[data-bp-on]", lab), pro = $(".bp-pro", lab), say = $("[data-bp-say]", lab), first = say.textContent;
    const row = (p) => $(`.bp-ev [data-p="${p}"]`, lab), mode = (p) => on.checked ? $(`input[name="bp-m-${p}"]:checked`, lab).value : "off";
    const paint = (p, pop) => {
      const m = mode(p), [cls, text] = D.state[m], r = row(p);
      if ($("[data-pill]", r).textContent === text) return;
      r.classList.toggle("off", m === "off");
      const md = lab.querySelector('.bp-pol [data-p="' + p + '"] [data-md]');
      md.textContent = D.md[m]; if (pop && !still) { md.classList.remove("sw"); void md.offsetWidth; md.classList.add("sw"); }
      $$(`[data-p="${p}"] [data-pill]`, lab).forEach((pill) => {   // the feed row's pill and the policy row's own (shown on one-column widths)
        pill.className = "bn-pill " + cls + (pill.closest(".bp-pol") ? " bp-mir" : ""); pill.textContent = text;
        if (pop && !still) { void pill.offsetWidth; pill.classList.add("pop"); }
      });
    };
    const light = (p) => { $$(".bp-ev li", lab).forEach((r) => r.classList.toggle("hl", !!p && r.dataset.p === p)); $$(".bp-pol li", lab).forEach((l) => l.classList.toggle("hl", !!p && l.dataset.p === p)); };
    $$(".bp-pol li", lab).forEach((li) => {
      const p = li.dataset.p;
      li.addEventListener("change", () => { paint(p, true); light(p); say.textContent = D.name[p] + ". " + D.say[mode(p)]; });
      li.addEventListener("pointerenter", (ev) => ev.pointerType === "mouse" && light(p));
      li.addEventListener("focusin", () => light(p));
    });
    $(".bp-pol", lab).addEventListener("pointerleave", () => light(null));
    $$(".bp-ev li[data-p]", lab).forEach((r) => r.addEventListener("pointerenter", (ev) => ev.pointerType === "mouse" && light(r.dataset.p)));   // and back: an attempt lights the protection it met
    $(".bp-ev", lab).addEventListener("pointerleave", () => light(null));
    on.addEventListener("change", () => {
      pro.classList.toggle("off", !on.checked); $$(".bp-seg input", lab).forEach((i) => { i.disabled = !on.checked; });
      Object.keys(D.name).forEach((p) => paint(p, true)); light(null);
      say.textContent = on.checked ? first : "Protection is off. No policy runs.";
    });
  }

  // ── what you see: a field lights its part of the attempt card (hover on a mouse, tap or focus anywhere)
  const rp = $("[data-bp-rp]");
  if (rp) {
    const btns = $$(".bp-rp-f button", rp), parts = $$(".bp-rp-c [data-f]", rp);
    const pick = (f) => { btns.forEach((b) => b.classList.toggle("on", b.dataset.f === f)); parts.forEach((p) => p.classList.toggle("hl", p.dataset.f === f)); };
    btns.forEach((b) => {
      b.addEventListener("click", () => pick(b.dataset.f)); b.addEventListener("focus", () => pick(b.dataset.f));
      b.addEventListener("pointerenter", (ev) => ev.pointerType === "mouse" && pick(b.dataset.f));
    });
    parts.forEach((x) => x.addEventListener("pointerenter", (ev) => ev.pointerType === "mouse" && pick(x.dataset.f)));   // and back: a row of the card picks its field
    pick("bot");
  }

  // ── arrivals
  if (!still && "IntersectionObserver" in window) {
    page.classList.add("rv-js");
    const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { rootMargin: "0px 0px -8% 0px" });
    $$("[data-rv]").forEach((el) => io.observe(el));
  }
})();
