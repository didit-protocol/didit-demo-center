/* Device and IP analysis: the hero (one read, then the risk chips), the item ↔ card highlight, arrivals. No library. */
(() => {
  const page = document.querySelector(".dpp");
  if (!page) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ── the hero. The session reads itself once (network, device, result: Approved), then switches "VPN or Tor" on as a demonstration.
  //    The chips are the visitor's from the first frame: a tap at any moment ends the read at once and applies the tap.
  const dph = $("[data-dph]"), ctl = $("[data-dph-ctl]");
  if (dph && ctl) {
    const inner = $(".dph-in", dph), ip = $("[data-dph-ip]", dph), IP = ip.dataset.ip, chips = $$("[data-risk]", ctl);
    const fit = () => { const nar = dph.parentElement.clientWidth < 520; dph.classList.toggle("nar", nar); dph.style.setProperty("--k", dph.clientWidth / (nar ? 400 : 600)); };
    new ResizeObserver(fit).observe(dph.parentElement); fit();
    const on = new Set();
    let timers = [], state = "idle";
    const later = (f, t) => timers.push(setTimeout(f, t));
    const set = (k, v) => {   // one risk on or off: its values swap in place, its rows glow once, the status follows
      v ? on.add(k) : on.delete(k);
      chips.find((c) => c.dataset.risk === k).setAttribute("aria-pressed", v);
      $$(`.dp-sw[data-k="${k}"]`, dph).forEach((s) => {
        s.classList.toggle("on", v); s.firstChild.toggleAttribute("aria-hidden", v); s.lastChild.toggleAttribute("aria-hidden", !v);
        const row = s.closest(".dph-g li"); if (row && v) { row.classList.add("hit"); setTimeout(() => row.classList.remove("hit"), 900); }
      });
      $(".dp-st", dph).classList.toggle("on", on.size > 0);
    };
    const settle = () => {   // jump to the finished read, no motion
      timers.forEach(clearTimeout); timers = []; state = "done";
      dph.classList.add("rs", "s1", "s2", "s3", "s4"); ip.textContent = IP; void inner.offsetWidth; dph.classList.remove("rs");
    };
    const reset = () => {
      timers.forEach(clearTimeout); timers = [];
      dph.classList.add("rs"); dph.classList.remove("s1", "s2", "s3", "s4"); ip.textContent = " "; [...on].forEach((k) => set(k, false));
      void inner.offsetWidth; dph.classList.remove("rs");
    };
    // beat → ms: s1 the IP arrives, s2 the network's two values leave the phone, s3 the device's two, s4 the result; then the VPN chip is pressed for you
    const run = () => {
      reset(); state = "running";
      [[1, 400], [2, 1300], [3, 2900], [4, 4400]].forEach(([s, t]) => later(() => {
        dph.classList.add("s" + s);
        if (s === 1) [...IP].forEach((_, i) => later(() => { ip.textContent = IP.slice(0, i + 1); }, i * 60));
      }, t));
      later(() => chips[0].classList.add("pr"), 7900);
      later(() => { chips[0].classList.remove("pr"); set("vpn", true); state = "done"; }, 6660);
    };
    chips.forEach((c) => c.addEventListener("click", () => { if (state !== "done") settle(); set(c.dataset.risk, c.getAttribute("aria-pressed") !== "true"); }));
    if (!still) {
      dph.classList.add("run"); reset();
      new IntersectionObserver(([en]) => {
        if (en.isIntersecting && state === "idle") run();
        else if (!en.isIntersecting && state === "running") { reset(); state = "idle"; }
      }, { threshold: .35 }).observe(dph);
    } else state = "done";
  }

  // ── what you get: an item lights its part of the console card, and a part of the card lights its item (hover on a mouse, tap or focus anywhere)
  const rp = $("[data-dp-rp]");
  if (rp) {
    const btns = $$(".dp-rp-f button", rp), parts = $$(".dp-rp-c [data-f]", rp);
    const pick = (f) => { btns.forEach((b) => b.classList.toggle("on", b.dataset.f === f)); parts.forEach((p) => p.classList.toggle("hl", p.dataset.f === f)); };
    [...btns, ...parts].forEach((b) => {
      b.addEventListener("click", () => pick(b.dataset.f)); b.addEventListener("focus", () => pick(b.dataset.f));
      b.addEventListener("pointerenter", (ev) => ev.pointerType === "mouse" && pick(b.dataset.f));
    });
    pick("geo");
  }

  // ── arrivals
  if (!still && "IntersectionObserver" in window) {
    page.classList.add("rv-js");
    const io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } }), { rootMargin: "0px 0px -8% 0px" });
    $$("[data-rv]").forEach((el) => io.observe(el));
  }
})();
