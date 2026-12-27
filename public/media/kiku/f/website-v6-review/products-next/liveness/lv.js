/* Liveness page (products-next/liveness). Reveals, the sliding segmented pills, the hero's 3D Flash run, the small method pieces.
   Reduced motion: every piece shows its end state; the pills still switch. */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* arrivals: each [data-rv] block rises once as it comes on screen (ivx.css) */
  const rv = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add("in"); rv.unobserve(x.target); } }), { rootMargin: "0px 0px -8% 0px" });
  $$(".lv [data-rv]").forEach((el) => RM ? el.classList.add("in") : rv.observe(el));

  /* segmented pills: one thumb glides to the pick (ivx.css .rsx-thumb, 400 ms); arrow keys move like a radiogroup */
  const segs = new Map();
  $$("[data-lv-seg]").forEach((g) => {
    const btns = $$("[role=radio]", g);
    const fit = () => { const b = btns.find((x) => x.getAttribute("aria-checked") === "true"); if (!b) return;
      g.style.setProperty("--x", b.offsetLeft + "px"); g.style.setProperty("--w", b.offsetWidth + "px"); };
    const set = (b, user, focus) => { btns.forEach((x) => { x.setAttribute("aria-checked", x === b); x.tabIndex = x === b ? 0 : -1; }); fit();
      focus && b.focus(); user && g.dispatchEvent(new CustomEvent("lv-pick", { detail: b, bubbles: true })); };
    btns.forEach((b, i) => { b.addEventListener("click", () => set(b, true));
      b.addEventListener("keydown", (ev) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key]; if (d) { ev.preventDefault(); set(btns[(i + d + btns.length) % btns.length], true, true); } }); });
    fit(); document.fonts?.ready.then(fit); new ResizeObserver(fit).observe(g);
    segs.set(g, { set, btns });
  });
  const pick = (g, key, val) => { const s = segs.get(g); const b = s && s.btns.find((x) => x.dataset[key] === val); b && s.set(b, false); };

  /* 2 which one: the situation lights the method that fits */
  $$("[data-lv-ch]").forEach((ch) => ch.addEventListener("lv-pick", (ev) => { const b = ev.detail;
    ch.dataset.fit = b.dataset.fit; $$(".lv-ch-say span", ch).forEach((s) => s.classList.toggle("on", s.dataset.c === b.dataset.c)); }));

  /* 4 the sample result: Approved ↔ Declined */
  $$(".lv-rcw").forEach((w) => w.addEventListener("lv-pick", (ev) => { const k = ev.detail.dataset.r, box = $("[data-lv-rc]", w);
    box.dataset.r = k; $$(".lv-rc", box).forEach((c) => c.inert = c.dataset.r !== k); }));

  /* 8 integration: hosted flow ↔ standalone API */
  $$("[data-lv-dev]").forEach((d) => d.addEventListener("lv-pick", (ev) => { const k = ev.detail.dataset.w;
    $$(".lv-pane", d).forEach((p) => p.hidden = p.dataset.w !== k); }));

  /* copy the integration prompt */
  $$("[data-lv-copy]").forEach((b) => b.addEventListener("click", async () => { const t = b.closest(".lv-pane").querySelector("pre code").textContent;
    try { await navigator.clipboard.writeText(t); window.dispatchEvent(new Event("didit:copied")); b.textContent = "Copied"; setTimeout(() => b.textContent = "Copy prompt", 1600); } catch { b.textContent = "Select and copy below"; } }));

  /* videos load when they come near and play only while on screen */
  const vids = new IntersectionObserver((es) => es.forEach((x) => { const v = x.target;
    if (x.isIntersecting) { if (!v.src && v.dataset.src) v.src = v.dataset.src; if (!RM && !v.closest(".lv-s:not(.on)")) v.play().catch(() => {}); } else v.pause(); }), { rootMargin: "200px 0px" });
  $$(".lv video[data-src]").forEach((v) => vids.observe(v));

  /* 1 method pieces: on arrival the passive frame takes its one frame (flash + sticks fill), the 3D Flash one changes colour three
     times; hover or focus plays them again */
  const flash = (host, n = 6, step = 380) => { let i = 0; clearInterval(host._fi);
    host._fi = setInterval(() => { host.dataset.f = (i % 3) + 1; if (++i > n) { clearInterval(host._fi); delete host.dataset.f; } }, step); };
  const playM = (m) => { if (RM) { m.classList.add("go"); return; }
    if (m.dataset.m === "passive") { m.classList.remove("go"); void m.offsetWidth; m.classList.add("go"); }
    if (m.dataset.m === "flash") flash($(".lv-mfl", m)); };
  const mo = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { setTimeout(() => playM(x.target), 450); mo.unobserve(x.target); } }), { threshold: .5 });
  $$(".lv-m").forEach((m) => { mo.observe(m); m.addEventListener("pointerenter", (ev) => ev.pointerType === "mouse" && m.dataset.m !== "action" && playM(m)); });


  /* pricing: the ID verification page's check builder. Liveness is always on; its method (passive $0.10 / active $0.15) is the switch
     above; passive plus the three others is the full ID check (KYC), $0.33 */
  const bd = $("[data-bd]");
  if (bd) { const P = { live: 10, doc: 15, face: 5, dev: 3 }, boxes = $$("input", bd); let m = "passive";
    const upd = () => { P.live = m === "passive" ? 10 : 15; $("[data-bd-lp]", bd).textContent = "$" + (P.live / 100).toFixed(2);
      const on = boxes.filter((b) => b.checked), c = on.reduce((s, b) => s + P[b.dataset.c], 0), all = on.length === 4, full = all && m === "passive";
      $("[data-bd-sum]", bd).textContent = "$" + (c / 100).toFixed(2); bd.classList.toggle("is-full", full);
      const name = (m === "passive" ? "Passive" : "Active") + " liveness";
      $("[data-bd-name]", bd).textContent = full ? "Full ID check (KYC)" : on.length === 1 ? name : name + " and " + (on.length - 1) + (on.length === 2 ? " more check" : " more checks");
      $("[data-bd-hint]", bd).textContent = full ? "Document, passive liveness, face match and device and IP in one step."
        : m === "active" ? "Active liveness is 3D Flash or 3D Action and Flash, inside a session." : "Add the three checks above to get the full ID check (KYC)."; };
    boxes.forEach((b) => b.addEventListener("change", upd));
    bd.addEventListener("lv-pick", (ev) => { m = ev.detail.dataset.m; upd();
      $$(".id-pl [data-p]").forEach((x) => { x.textContent = m === "passive" ? x.dataset.p : x.dataset.a; }); const c = $("[data-pl-m]"); if (c) c.textContent = m === "passive" ? "a passive" : "an active"; }); upd(); }

  /* hero: 3D Flash on whoever is in front of the camera. A live person: the light changes, the sticks fill round the logo, the depth
     map rises with relief, Approved. A print or a screen: the same light, the sticks get half way and fall back, the depth map is
     flat, Declined. Runs live → print → screen, 7 s each; the pill names the attempt and plays one on click. Paused off screen. */
  const hero = $("[data-lv-hero]");
  if (!hero) return;
  /* the depth map: the liveness films' "scan mesh, nodes" (product-videos/active-liveness film.html round 8, liveness round 5), copied.
     A grid of round nodes joined by rows of tiny dots. On a live face it is laid on the MEASURED depth (tools/depth.py: Depth Anything V2
     on this clip's frame): nodes grow and lighten towards the camera, land from the nose outwards on each flash colour, then the mesh
     sways a few degrees in perspective so the relief shows. On a print or a screen it is one flat sheet, corner to corner, in the
     sheet's own tilt. No veil: the photo stays as it is. */
  const mesh = (() => {
    const cv = $(".lv-dm", hero); if (!cv) return null;
    const cl = (v) => Math.max(0, Math.min(1, v)), lerp = (a, b, u) => a + (b - a) * u, jerk = (u) => 1 - Math.pow(1 - u, 3);
    const W = 100, H = 141.05, MP = 4, MS = MP / 5, ZK = 45, F = 300, W1 = 0.9, WAVE = 0.38, LEAVE = 5.3;
    const PULSE = [[37, 103, 255], [255, 77, 77], [51, 196, 107]];   // the three flash colours in the hero's order: blue, rose, mint
    const sets = {}; let x = null, raf = 0, t0 = 0, cur = null, wpx = 0;
    const grid = (put) => { for (let y = MP / 2; y < H; y += MP) for (let xx = MS; xx < W; xx += MS) put(xx, y, 1);
      for (let xx = MP / 2; xx < W; xx += MP) for (let y = MS; y < H; y += MS) put(xx, y, 1);
      for (let y = MP / 2; y < H; y += MP) for (let xx = MP / 2; xx < W; xx += MP) put(xx, y, 3.4); };
    const pt = (out, X, Y, z, g, f) => out.push([X - W / 2, Y - H / 2, z, Math.hypot(X - W / 2, Y - H * .46) / Math.hypot(W / 2, H / 2), g, f]);
    const sheet = (Q) => { const out = [], [TL, TR, BR, BL] = Q, len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      const P = (u, v) => [lerp(lerp(TL[0], TR[0], u), lerp(BL[0], BR[0], u), v), lerp(lerp(TL[1], TR[1], u), lerp(BL[1], BR[1], u), v)];
      const nu = Math.round(len(TL, TR) / MP), nv = Math.round(len(TL, BL) / MP), m = .03, put = (q, g) => q[1] < H - 1 && pt(out, q[0], q[1], .5, g, 1);
      for (let b = 0; b < nv; b++) for (let a = 0; a <= (nu - 1) * 5; a++) put(P(m + (1 - 2 * m) * a / ((nu - 1) * 5), m + (1 - 2 * m) * b / (nv - 1)), a % 5 ? 1 : 3.4);
      for (let a = 0; a < nu; a++) for (let b = 0; b <= (nv - 1) * 5; b++) if (b % 5) put(P(m + (1 - 2 * m) * a / (nu - 1), m + (1 - 2 * m) * b / ((nv - 1) * 5)), 1);
      return out; };
    const rect = (x0, y0, x1, y1, deg) => { const c = [(x0 + x1) / 2, (y0 + y1) / 2], r = deg * Math.PI / 180, co = Math.cos(r), si = Math.sin(r);
      return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([a, b]) => [c[0] + (a - c[0]) * co - (b - c[1]) * si, c[1] + (a - c[0]) * si + (b - c[1]) * co]); };
    sets.print = sheet(rect(11.36, 17.46, 88.64, 122.74, -4));   // .lv-print's photo, inside its 4 % border, rotated −4°
    sets.screen = sheet(rect(17.5, 11.96, 82.5, 140.36, 0));     // .lv-scr's picture, inside its bezel
    const ready = new Promise((res) => { const im = new Image(); im.onload = () => {
      const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const g = c.getContext("2d"); g.drawImage(im, 0, 0);
      const D = g.getImageData(0, 0, im.width, im.height).data, w = im.width, h = im.height; let z = new Float32Array(w * h), f = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) { z[i] = D[4 * i] / 255; f[i] = D[4 * i + 3] / 255; }
      const box = (src, r, hz) => { const o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { let a = 0, n = 0;
        for (let q = -r; q <= r; q++) { const X = hz ? xx + q : xx, Y = hz ? y : y + q; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; a += src[Y * w + X]; n++; } o[y * w + xx] = a / n; } return o; };
      let zh = z; for (let q = 0; q < 2; q++) zh = box(box(zh, 9, true), 9, false);
      for (let i = 0; i < z.length; i++) z[i] = cl(zh[i] + 2.2 * (z[i] - zh[i]));   // the film's lift: local relief (eyes, lips, cheeks) over the broad shape
      const at = (a, X, Y) => { const fx = Math.min(w - 1.001, X / W * w), fy = Math.min(h - 1.001, Y / H * h), x0 = fx | 0, y0 = fy | 0, u = fx - x0, v = fy - y0;
        return lerp(lerp(a[y0 * w + x0], a[y0 * w + x0 + 1], u), lerp(a[(y0 + 1) * w + x0], a[(y0 + 1) * w + x0 + 1], u), v); };
      const out = []; grid((X, Y, g) => { const ff = at(f, X, Y); if (ff > .02) pt(out, X, Y, at(z, X, Y), g, ff); }); sets.live = out; res(); };
      im.src = cv.dataset.depth; });
    const size = () => { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!r.width) return false;
      if (r.width !== wpx) { wpx = r.width; cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); x = cv.getContext("2d"); } x.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); return true; };
    const paint = (t, k) => { if (!size()) return; x.clearRect(0, 0, W, H); const P = sets[k]; if (!P) return; const flat = k !== "live";
      const dep = W1 + 2 * WAVE + .62, turn = jerk(cl((t - dep) / .8)), yaw = .07 * turn * Math.sin(2 * Math.PI * (t - dep) / 2.8), cY = Math.cos(yaw), sY = Math.sin(yaw);
      for (const [X0, Y0, zn, d, g, f] of P) { let on = 0, pulse = 0, pc = PULSE[0];
        for (let q = 0; q < 3; q++) { const tau = t - (W1 + q * WAVE) - .32 * d; if (tau <= 0) break; on = Math.max(on, jerk(cl(tau / .3))); const b = tau < .4 ? Math.sin(Math.PI * tau / .4) : 0; if (b > pulse) { pulse = b; pc = PULSE[q]; } }
        if (on <= 0) continue;
        const out = 1 - jerk(cl((t - LEAVE - .3 * zn) / .25)); if (out <= 0) continue;
        const Z = (zn - .5) * ZK, xr = X0 * cY + Z * sY, zr = -X0 * sY + Z * cY, pp = F / (F - zr), pl = g > 1 ? pulse : .4 * pulse;
        const r = (.34 + .56 * zn * zn) / 3 * pp * g * on * out * (1 + .4 * pl), z3 = zn * zn * zn;
        const base = [lerp(20, 96, z3), lerp(52, 186, z3), lerp(190, 255, z3)], c = base.map((v, i) => Math.round(lerp(v, pc[i], .9 * pl)));
        x.globalAlpha = Math.min(1, f * (g > 1 ? .8 + .2 * zn : .5 + .4 * zn * zn) * on * out + .3 * pl * f);
        x.fillStyle = `rgb(${c})`; x.beginPath(); x.arc(W / 2 + xr * pp, H / 2 + Y0 * pp, r, 0, 6.2832); x.fill(); }
      x.globalAlpha = 1; };
    const loop = () => { const t = (performance.now() - t0) / 1000; paint(t, cur); raf = t < LEAVE + .7 ? requestAnimationFrame(loop) : 0; };
    return {
      start(k) { cancelAnimationFrame(raf); cur = k; t0 = performance.now(); ready.then(() => { if (cur === k && !raf) raf = requestAnimationFrame(loop); }); },
      stop() { cancelAnimationFrame(raf); raf = 0; size() && x.clearRect(0, 0, W, H); },
      still(k) { cancelAnimationFrame(raf); raf = 0; cur = k; ready.then(() => cur === k && !raf && paint(W1 + 2.5, k)); },
    };
  })();
  const fr = $(".lv-fr-hero", hero), seg = $("[data-lv-seg]", hero), vid = $("video", hero), ORDER = ["live", "print", "screen"];
  let T = [], cur = "live", seen = false;
  const after = (ms, f) => T.push(setTimeout(f, ms));
  const stop = () => { T.forEach(clearTimeout); T = []; clearInterval(hero._fi); delete hero.dataset.f; mesh && mesh.stop(); };
  const subject = (k) => { $$(".lv-s", hero).forEach((s) => s.classList.toggle("on", s.dataset.s === k));
    if (vid) k === "live" && seen && !RM ? vid.play().catch(() => {}) : vid.pause(); };
  const reset = () => { fr.classList.remove("lv-fill", "lv-part", "lv-done"); hero.classList.remove("lv-on"); delete hero.dataset.show; };
  const still = (k) => { stop(); reset(); cur = k; subject(k); pick(seg, "a", k);
    mesh && mesh.still(k); if (k === "live") fr.classList.add("lv-done"); hero.dataset.show = k; };
  const run = (k) => {
    if (RM) return still(k);
    stop(); cur = k; pick(seg, "a", k);
    reset(); subject(k);
    after(550, () => hero.classList.add("lv-on"));                                  // "Hold still…"
    mesh && mesh.start(k);                                                         // the mesh keeps its own clock: lands on the first three flashes, leaves at 5.3 s
    after(900, () => flash(hero, 6, 380));                                         // the screen's light changes: 6 × 380 ms
    after(1000, () => fr.classList.add(k === "live" ? "lv-fill" : "lv-part"));     // sticks light clockwise
    if (k === "live") {
      after(3400, () => { hero.classList.remove("lv-on"); hero.dataset.show = "live"; });
    } else {
      after(3200, () => { fr.classList.remove("lv-part"); hero.classList.remove("lv-on"); hero.dataset.show = k; });
    }
    after(7000, () => run(ORDER[(ORDER.indexOf(k) + 1) % ORDER.length]));
  };
  hero.addEventListener("lv-pick", (ev) => { run(ev.detail.dataset.a); });
  if (RM) { still("live"); return; }
  still("live");   // the first picture, before it plays
  new IntersectionObserver(([x]) => {
    if (x.isIntersecting) { if (!seen) { seen = true; if (vid && !vid.src) vid.src = vid.dataset.src; } run(cur); }
    else { stop(); vid && vid.pause(); }
  }, { threshold: .35 }).observe(hero);
})();
