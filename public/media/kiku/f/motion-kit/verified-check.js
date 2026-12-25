/* The phone's "You are verified" tick for every product video (Francesc, 27 Nov: "the tick on the iphone should be always the one of
   document AI"). Taken from the Document AI film: a #41D97F ring draws (0.5 s), the tick strokes in (0.3 s, from 0.38 s), one settle
   0.94 → 1 (0.8 s); everything starts 0.15 s after the screen appears. A white disc under it masks whatever tick the capture has.
   Geometry in screen px of a 3× phone capture (Document AI's scr-6-verified.png): ring outer diameter 193, ring r 90, stroke 13.

   const chk = VerifiedCheck.mount(el, 193, [cx, cy]);   // el = the phone screen layer (px of the 1206×2622 capture); size = ring outer diameter
   chk.at(t - T.verified);                              // a pure function of seconds since the screen appeared (< 0: hidden)
   chk.root.style.opacity = …                           // the caller shows/hides it with its screen */
(function () {
  const bez = (x1, y1, x2, y2) => { const A = (a, b) => 1 - 3 * b + 3 * a, B = (a, b) => 3 * b - 6 * a, C = a => 3 * a, cv = (t, a, b) => ((A(a, b) * t + B(a, b)) * t + C(a)) * t;
    return x => { if (x <= 0) return 0; if (x >= 1) return 1; let lo = 0, hi = 1, t = x; for (let i = 0; i < 40; i++) { t = (lo + hi) / 2; if (cv(t, x1, x2) < x) lo = t; else hi = t; } return cv(t, y1, y2); }; };
  const inout = bez(.77, 0, .175, 1), long = bez(.22, 1, .36, 1), cl = v => Math.min(1, Math.max(0, v));
  const D0 = 193, R = 90, W = 13, MASK = 106, TICK = [[-37.5, 0], [-14, 23.5], [36.5, -18]], COLOR = '#41D97F', DELAY = 0.15;
  const NS = 'http://www.w3.org/2000/svg';
  function mount(el, size = D0, at = null) {
    const k = size / D0, box = 2 * MASK * k, root = document.createElement('div');
    Object.assign(root.style, { position: 'absolute', width: box + 'px', height: box + 'px', borderRadius: '50%', background: '#fff', pointerEvents: 'none' });
    if (at) Object.assign(root.style, { left: at[0] - box / 2 + 'px', top: at[1] - box / 2 + 'px' });
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `${-MASK} ${-MASK} ${2 * MASK} ${2 * MASK}`);
    Object.assign(svg.style, { position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' });
    svg.innerHTML = `<g><circle r="${R}" fill="none" stroke="${COLOR}" stroke-width="${W}" transform="rotate(-90)"/>` +
      `<path d="M${TICK.map(p => p.join(' ')).join(' L')}" fill="none" stroke="${COLOR}" stroke-width="${W}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
    root.appendChild(svg); el.appendChild(root);
    const g = svg.querySelector('g'), ring = svg.querySelector('circle'), tick = svg.querySelector('path'), RC = 2 * Math.PI * R, TL = tick.getTotalLength();
    ring.style.strokeDasharray = tick.style.strokeDasharray = '';
    return { root, at(s) {
      const t = s - DELAY, r = inout(cl(t / 0.5)), k2 = inout(cl((t - 0.38) / 0.3)), st = long(cl(t / 0.8));
      ring.style.strokeDasharray = `${RC} ${RC}`; ring.style.strokeDashoffset = RC * (1 - r); ring.style.opacity = t >= 0 ? 1 : 0;
      tick.style.strokeDasharray = `${TL} ${TL}`; tick.style.strokeDashoffset = TL * (1 - k2); tick.style.opacity = t >= 0.38 ? 1 : 0;
      g.setAttribute('transform', `scale(${(0.94 + 0.06 * st).toFixed(4)})`); } };
  }
  window.VerifiedCheck = { mount, SIZE: D0, DELAY };
})();
