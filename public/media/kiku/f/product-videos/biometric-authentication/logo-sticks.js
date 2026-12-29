/* logo-sticks.js — the series' capture sticks (LEARNINGS rules 9 + 13, Francesc 3 Dec). The same file is copied into each film folder.
   A face is clipped to the Didit symbol's INNER path (stadium 108.606 × 153.187, scaled only); these sticks stand in the band between it
   and the OUTER path (142.260 × 186.841, band 16.827), so face + sticks read as the logo. Stick size and gap = face-search round 4,
   drawn for a 420 px wide face: 7 wide, round caps, from 30 to 52 px outside the face's edge (27 → 59 when lit), ~26 px apart along
   the path, the ring gradient "Clean on φ" from 12 o'clock. Alive: one soft wave travels round while the face is analysed (tt, seconds);
   to complete, the wave itself grows (prog 0 → 1) until it closes the shape.
   const k = LogoSticks.make(parent); LogoSticks.set(k, cx, cy, faceWidth, prog, opacity, tt, { dark, green, still, mono }) */
const LogoSticks = (() => {
  const W = 420, K = W / 108.606, H = 153.187 * K, BAND = 16.827 * K, R = W / 2, L = H - W, CW = 560, CH = Math.ceil(H + 2 * BAND + 12);
  const RG = [[0, [37, 103, 255]], [0.0902, [47, 74, 232]], [0.382, [68, 64, 221]], [0.5, [44, 164, 245]], [0.618, [76, 188, 255]], [0.7639, [76, 188, 255]], [1, [37, 103, 255]]];
  const lerp = (a, b, u) => a + (b - a) * u;
  const ringCol = q => { for (let k = 1; k < RG.length; k++) if (q <= RG[k][0]) { const u = (q - RG[k - 1][0]) / (RG[k][0] - RG[k - 1][0]); return RG[k - 1][1].map((v, i) => lerp(v, RG[k][1][i], u)); } return RG[0][1]; };
  // a point on the stadium d px outside the inner path, q = 0–1 clockwise from 12 o'clock → [x, y, nx, ny] about the face's centre
  const at = (q, d) => { const r = R + d, c = Math.PI * r / 2; let s = q * (4 * c + 2 * L);
    if (s < c) { const a = s / r; return [r * Math.sin(a), -L / 2 - r * Math.cos(a), Math.sin(a), -Math.cos(a)]; } s -= c;
    if (s < L) return [r, -L / 2 + s, 1, 0]; s -= L;
    if (s < 2 * c) { const a = s / r; return [r * Math.cos(a), L / 2 + r * Math.sin(a), Math.cos(a), Math.sin(a)]; } s -= 2 * c;
    if (s < L) return [-r, L / 2 - s, -1, 0]; s -= L;
    const a = s / r; return [-r * Math.cos(a), -L / 2 - r * Math.sin(a), -Math.cos(a), -Math.sin(a)]; };
  const N = Math.round((2 * Math.PI * (R + 41) + 2 * L) / 26), M = [...Array(N)].map((_, i) => at(i / N, 41));   // 74 sticks, 26 px apart at their middle
  const GREEN = [65, 217, 127];
  function make(parent) { const c = document.createElement('canvas'); c.width = 2 * CW; c.height = 2 * CH;
    Object.assign(c.style, { position: 'absolute', left: 0, top: 0, width: CW + 'px', height: CH + 'px', transformOrigin: '0 0', pointerEvents: 'none' }); parent.appendChild(c); return { el: c, ctx: c.getContext('2d') }; }
  // o.dark: 0–1, on a camera's dark ground the resting sticks are white; o.green: 0–1 or q => 0–1, the taken sweep; o.still: no wave (nothing is being analysed)
  // o.mono: [r, g, b], one colour for every stick (on a full-colour ground where the gradient would not show)
  function set(k, cx, cy, faceW, prog = 0, op = 1, tt = 0, o = {}) { const s = k.el.style; s.opacity = (+op).toFixed(4); s.visibility = op > 0.001 ? 'visible' : 'hidden'; if (op <= 0.001) return;
    s.transform = `translate(${(cx - CW / 2 * faceW / W).toFixed(2)}px,${(cy - CH / 2 * faceW / W).toFixed(2)}px) scale(${(faceW / W).toFixed(5)})`;
    const x = k.ctx, dark = o.dark || 0; x.setTransform(2, 0, 0, 2, CW, CH); x.clearRect(-CW / 2, -CH / 2, CW, CH); x.lineCap = 'round'; x.lineWidth = 7;
    for (let i = 0; i < N; i++) { const q = i / N, m = M[i], g = typeof o.green === 'function' ? o.green(q) : o.green || 0;
      const wv = 0.5 + 0.5 * Math.cos(2 * Math.PI * (q - 0.5 * tt)), e = Math.max(o.still ? prog : lerp(0.42, 1, prog) * Math.pow(wv, 3 * (1 - prog)), g);
      let c = o.mono || ringCol(q); if (dark > 0 && !o.mono) c = c.map(v => lerp(v, lerp(255, v, e), dark)); if (g > 0) c = c.map((v, j) => lerp(v, GREEN[j], g));
      x.strokeStyle = `rgba(${c.map(Math.round).join(',')},${(lerp(0.24, 0.34, dark) + lerp(0.76, 0.66, dark) * e).toFixed(3)})`;
      const d0 = -11 - 3 * e, d1 = 11 + 7 * e; x.beginPath(); x.moveTo(m[0] + m[2] * d0, m[1] + m[3] * d0); x.lineTo(m[0] + m[2] * d1, m[1] + m[3] * d1); x.stroke(); } }
  return { make, set, RATIO: 153.187 / 108.606, OUTER: 186.841 / 108.606, OUTER_W: 142.26 / 108.606, N };
})();
