/* cbg-engine.js — replica of the Claude desktop new-session background, measured from the 15 Oct screen recording
   (numbers in CLAUDE-BG-STUDY.md), plus the Didit dot ports.
   Two WebGL2 passes: (1) one texel per grid cell computes the cell's light b (slow warped noise field + click waves +
   pointer dust), (2) every device pixel draws its cell as a glyph (Replica) or a round dot (Dots dark / bright).
   Time-based (any refresh rate), pauses when hidden or off-screen, reduced motion = static rest state.
   create(canvas, opts) → { set(opts), click(x, y), renderAt(t), addWave(t, x, y, shape, hold), stats(), destroy() } */

export const SYMBOL = { w: 142.26, h: 186.841, r: 71.13, band: 16.827 };   // logo-final/didit-symbol.svg outer stadium
export const PRESETS = { field: { pitch: 15.6, dot: 1.4 }, fine: { pitch: 10.6, dot: 1.05 } };   // Fine = 0.68× / 0.75× of Field
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');
const CHARS = 'abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzaeoeoaAERSKBCD012345678903';   // 74 % lower (a e o most), 10 % upper, 15 % digits, as counted
// peak colour of a glyph vs its light, sampled from the recording (b = 0 … 1.1, 17 steps; b = (peak − 18) / 182)
const LUT_REF = [18,18,18,28,28,30,38,40,42,38,47,55,42,57,67,47,67,80,51,76,93,54,84,106,55,91,117,47,96,130,37,99,142,34,107,156,32,113,168,32,119,180,30,125,192,30,128,200,30,128,200];
const MAXW = 24;
const STUB = { supported: false, set() {}, addWave: () => null, waves: [], renderAt() {}, unfreeze() {}, dustCentroid: () => null, clock: 0, destroy() {},
  stats: () => ({ fps: 0, mx: 0, cells: 0, dust: 0, dmax: 0, lmax: 0 }) };   // no WebGL2 (or no float targets): no dots, the page keeps its CSS ground and nothing throws

/* Matrix = light sliding under a fixed grid (Pinterest "Dotted Light Pattern Motion", measured 4 Dec, CLAUDE-BG-STUDY.md §7.1).
   Three masks of rectangular patches (hashed cells of 3×1, 1×2 and 2×2 pitches, 10 % lit at one of four light levels, soft
   edges 0.5 pitch wide) scroll at their own constant velocity (→, ↓, ↖), combined by max. Sampled PER PIXEL in the draw
   pass, so a dot is revealed from the side the edge comes from, never grows. uMxT = scroll clock (s × Matrix slider). */
const MASK = `
uniform float uMxSoft;   // widens the edge of the Matrix patches (0 = crisp)
float hu(int i,int j,int k){ uint h=uint(i)*374761393u+uint(j)*668265263u+uint(k)*1440662683u; h=(h^(h>>13u))*1274126177u; h^=h>>16u; return float(h)/4294967296.; }
float mh(vec3 p){ ivec3 i=ivec3(p); return hu(i.x,i.y,i.z); }   // integer hash: the same pattern on every GPU (sin-hashes band on some phones)
float mvn(vec3 p){ vec3 i=floor(p), f=fract(p), u=f*f*(3.-2.*f);
  float a=mix(mh(i),mh(i+vec3(1,0,0)),u.x), b=mix(mh(i+vec3(0,1,0)),mh(i+vec3(1,1,0)),u.x);
  float c=mix(mh(i+vec3(0,0,1)),mh(i+vec3(1,0,1)),u.x), d=mix(mh(i+vec3(0,1,1)),mh(i+vec3(1,1,1)),u.x);
  return mix(mix(a,b,u.y),mix(c,d,u.y),u.z); }
// 7 Dec: organic. No rectangles on rails: the light is a slow, warped noise field (like drifting cloud shadows); patches
// form, wander, change shape and dissolve. Still sampled per pixel, so a dot is lit from the side the light arrives.
float matrixLight(vec2 q,ivec2 c){   // q = position in pitches (css y down), c = the dot's cell
  float t=uMxT; vec2 s=q/6.5+vec2(t*.05,-t*.03);
  vec2 w=vec2(mvn(vec3(s*1.3+3.1,t*.06)),mvn(vec3(s*1.3+11.7,t*.06)))-.5;
  float a=.62*mvn(vec3(s+w*1.7,t*.09))+.38*mvn(vec3(s*2.4+w*.8,t*.15+5.));
  float m=sst(.555-uMxSoft,.63+uMxSoft,a)*(.48+.36*sst(.3,.72,mvn(vec3(q/4.5+7.3,t*.16))));
  float d=hu(c.x,c.y,17); m*=d<.1?.15:.8+.2*hu(c.x,c.y,19);                            // static per-dot dither: gaps in patches
  return uTw*m; }`;

const FIELD = `#version 300 es
precision highp float;
uniform float uT, uSpeed, uFront, uTw, uSym, uMxT, uGrid, uShpOn; uniform vec2 uCells, uPitch, uOrigin, uDustSz, uCss; uniform vec4 uSymP; uniform sampler2D uShp;
uniform vec4 uW[${MAXW}]; uniform float uHold[${MAXW}]; uniform int uN; uniform sampler2D uDust; uniform float uReact;
out vec4 o;
float sst(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
${MASK}
float h3(vec3 p){ return mh(p); }
float vn(vec3 p){ vec3 i=floor(p), f=fract(p), u=f*f*(3.-2.*f);
  float a=mix(h3(i),h3(i+vec3(1,0,0)),u.x), b=mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),u.x);
  float c=mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),u.x), d=mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),u.x);
  return mix(mix(a,b,u.y),mix(c,d,u.y),u.z); }
float fbm(vec3 p){ return .5*vn(p)+.3*vn(vec3(p.xy*2.03+vec2(5.2,1.3),p.z*1.7))+.2*vn(vec3(p.xy*4.1+vec2(9.1,3.7),p.z*2.3)); }
float field(vec2 p,float t){ vec2 s=p/260.; float z=t*.22;
  float qx=fbm(vec3(s,z)), qy=fbm(vec3(s+vec2(4.3,7.1),z));
  return fbm(vec3(s.x*.8+2.4*qx, s.y*1.4+2.4*qy, z*1.3)); }
float sdHeart(vec2 p){ p.x=abs(p.x);
  if(p.y+p.x>1.) return length(p-vec2(.25,.75))-sqrt(2.)/4.;
  vec2 m=vec2(.5*max(p.x+p.y,0.)); return sqrt(min(dot(p-vec2(0,1),p-vec2(0,1)),dot(p-m,p-m)))*sign(p.x-p.y); }
float sdStadium(vec2 p,float r,float h){ return length(vec2(p.x,p.y-clamp(p.y,-h,h)))-r; }
// one click: front r(τ)=627(1−e^(−τ/1.235)) px; band 40 px with a sharp leading edge, a lit gap, a second ring that is a
// filled body until ~0.6 s, then an afterglow; everything bends with the water field n
float wave(vec2 p,vec4 w,float hold,float n,float seed){
  float tau=(uT-w.z)*uSpeed; if(tau<0.||tau>3.4) return 0.;
  float tb=tau-1.*clamp(hold,0.,1.)*sst(0.,.6,tau);               // holding the press keeps the body lit longer
  float R1=627.*(1.-exp(-tau/1.235)); vec2 d=p-w.xy; float u;
  if(w.w>1.5){ float S=1.94*R1+1e-3; u=-sdHeart(vec2(d.x/S,-(d.y/S)/1.06+.52))*S; }
  else if(w.w>.5){ float r=.86*R1; u=-sdStadium(d,r,r*.3134); }   // Didit symbol outer stadium (h/2−r)/r = 0.3134
  else { float th=atan(d.y,d.x); u=R1*(1.+.035*cos(2.*th+seed*6.3)+.02*cos(3.*th+seed*11.))-length(d); }
  u+=(n-.5)*(30.+120.*sst(0.,160.,u))*(.5+sst(.1,.8,tau));          // the water field bends every band, more behind the front
  float e=5.+10.*sst(.2,1.6,tau);
  float a1=(.85-.22*sst(.4,.65,tau))*(1.-sst(1.,2.2,tau));
  float a2=.72-.3*sst(.3,.6,tb)-.42*sst(1.2,2.,tb);
  float ag=mix(a1,.3-.15*sst(.4,.8,tau)-.15*sst(1.,2.,tau),sst(.12,.3,tau));   // early on the gap is still lit: a filled disc
  float af=.25*(1.-sst(.7,1.8,tb));
  float D2=78.+30.*sst(.3,.8,tau), D3=150.+80.*(1.-sst(.75,1.,tb));
  float s1=sst(-e,e*.4,u), sB=sst(40.-e,40.+e,u), s2=sst(D2-e,D2+e,u), s3=sst(D3-e,D3+e,u);
  return s1*(1.-sB)*a1 + sB*(1.-s2)*ag + s2*(1.-s3)*a2 + s3*max(a2*(1.-sst(.5,.8,tb)),af);
}
void main(){
  vec2 c=floor(gl_FragCoord.xy); vec2 p=uOrigin+c*uPitch;            // cell centre, CSS px
  float n=field(p,uT), W=0.;
  for(int k=0;k<${MAXW};k++){ if(k>=uN) break; float w=wave(p,uW[k],uHold[k],n,float(k)*.37)*uReact; W=1.-(1.-W)*(1.-w); }
  vec4 dz=texture(uDust,p/uDustSz);                                   // r: pointer dust, g: reference hover lift
  W=1.-(1.-W)*(1.-clamp(dz.r*uReact,0.,1.));   // react: how strongly a click and the pointer light the field (1 = the page default)
  if(uSym>.5){ vec2 q=(p-uSymP.xy)/uSymP.z; float o1=sdStadium(q,71.13,22.29), i1=sdStadium(q,54.303,22.29);
    float band=sst(1.2,-1.2,max(o1,-i1)*uSymP.z/uPitch.x*1.4); W=1.-(1.-W)*(1.-.62*band); }
  if(uShpOn>.5){ float band=texture(uShp,p/uCss).r; W=1.-(1.-W)*(1.-.62*band); }   // any shape: r = its band (7 Dec, stats field)
  float m=1.+1.4*(n-.5), x=W*m;
  float lit=max(.3*clamp(x/.45,0.,1.)+.7*sst(.23,.67,x),.16*sst(.03,.12,W));   // behind a front every glyph keeps a grey glow, as in the recording
  float amb=.12*sst(.48,.72,n+dz.g);
  float hc=fract(sin(dot(c,vec2(12.9898,78.233)))*43758.5453), hr=fract(sin(dot(c.yx*vec2(1.7,.3),vec2(39.34,11.13)))*1735.13);
  // Matrix at the cell centre (only for the aura; the draw pass samples it per pixel)
  float ml=uTw>0.?matrixLight((p-uOrigin)/uPitch,ivec2(c)):0.;
  float g=1.+.09*(hr*2.-1.)*1.7+.05*(fract(sin(dot(vec2(floor(c.x/4.),c.y),vec2(7.1,113.3)))*917.3)-.5)*2.;
  if(hc<.03) g=.08;                                                    // a few nearly empty cells, as measured
  if(uGrid>0.) g=1.;                                                   // 7 Dec: dots are even, no empty or weaker cells (those were measured on the Claude glyph grid)
  float L=lit*(uGrid>0.?1.12:.9);                                      // dots: the crest reaches full accent
  float b=max(max(amb,uGrid),1.-(1.-L)*(1.-ml))*g;
  float gl=floor(fract(sin(dot(c+floor(uT*(1.5+5.*b)+hr*7.+b*3.),vec2(3.17,71.9)))*9137.1)*${CHARS.length}.);
  o=vec4(clamp(b,0.,1.2),gl+min(lit,.99),L,g);                         // g: glyph index + interactive light (drives swell); b: wave/dust light; a: gain
}`;

const DRAW = `#version 300 es
precision highp float;
uniform sampler2D uCell, uAtlas, uSoft; uniform vec2 uPitch, uOrigin, uTile; uniform float uDpr, uMode, uDot, uSwell, uH, uTreat;
uniform vec3 uBg, uBgB, uInk, uLut[17]; uniform vec4 uAura; uniform float uTw, uMxT, uGrid;
uniform float uSym, uT, uSpeed, uNW, uWake, uChroma, uReactD, uBlink, uMagR; uniform sampler2D uDustD; uniform vec2 uDustSz; uniform vec4 uSymP, uWv[8]; uniform vec3 uPtr; uniform float uInkL[17], uGrow, uShpOn; uniform vec2 uCss; uniform sampler2D uShp;
float sdStadium(vec2 p,float r,float h){ return length(vec2(p.x,p.y-clamp(p.y,-h,h)))-r; }
out vec4 o;
float sst(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
${MASK}
// light treatments (Dots bright): 0 Now, 1 Glow, 2 Halftone ink, 3 Frost. Aura = the cell light, mip-blurred (σ ≈ 3 cells)
float aura(vec2 uv,vec2 px){ float s=textureLod(uSoft,uv,2.).r*.2;
  for(int i=0;i<8;i++){ float a=float(i)*.7854+.39; s+=textureLod(uSoft,uv+vec2(cos(a),sin(a))*px*3.2,2.5).r*.1; } return s; }
vec3 lut(float b){ float x=clamp(b,0.,1.1)/1.1*16.; int i=int(min(floor(x),15.)); return mix(uLut[i],uLut[i+1],x-float(i)); }
float inkAt(float b){ float x=clamp(b,0.,1.1)/1.1*16.; int i=int(min(floor(x),15.)); return mix(uInkL[i],uInkL[i+1],x-float(i)); }   // how much of the dot is ink: the canvas is see-through where there is none
// boat wake: dots slide down the slope of the smoke field, away from the path, and close again as it fades
vec2 wakeD(vec2 p){ vec2 gr=vec2(texture(uDustD,(p+vec2(10,0))/uDustSz).r-texture(uDustD,(p-vec2(10,0))/uDustSz).r,
    texture(uDustD,(p+vec2(0,10))/uDustSz).r-texture(uDustD,(p-vec2(0,10))/uDustSz).r)/20.;
  vec2 D=-gr*330.*uWake; float dl=length(D), mx=uPitch.x*1.1; return dl>mx?D*mx/dl:D; }
// a click's wave front shoves the dots outwards as it passes (push at p, css px)
vec2 waveD(vec2 p){ vec2 D=vec2(0); int n=int(uNW);
  for(int k=0;k<8;k++){ if(k>=n) break; float tau=(uT-uWv[k].z)*uSpeed; if(tau<0.||tau>3.) continue;
    vec2 dw=p-uWv[k].xy; float R=.86*627.*(1.-exp(-tau/1.235)), e=(R-sdStadium(dw,0.,R*.3134)-18.)/34.; if(abs(e)>2.6) continue;
    D+=dw/(length(dw)+1e-3)*uPitch.x*1.5*exp(-e*e)*(1.-sst(.9,2.6,tau)); }
  return D; }
vec2 pushD(vec2 p){ vec2 D=vec2(0); if(uWake>0.) D+=wakeD(p); if(uNW>.5) D+=waveD(p)*uReactD; return D; }
// returns colour over uBg + alpha. ks scales every push (wake, magnet, wave): the three colour channels are drawn with
// slightly different pushes. nd = how far the dot under this pixel was pushed (0 when no dot is near): main() only pays for
// the colour split where that matters.
vec4 shade(vec2 css,float ks,out float nd){
  nd=0.; vec2 css0=css, D=vec2(0); bool mv=uMode>.5&&(uWake>0.||uNW>.5);
  // the shape's own (costlier) path only runs within 5.5 pitches of the symbol, so a symbol can sit in a full-page field
  bool sym=uShpOn>.5?texture(uShp,css/uCss).g>.004:uSym>.5&&sdStadium((css-uSymP.xy)/uSymP.z,71.13,22.29)*uSymP.z/uPitch.x<5.5;
  // 7 Dec, stress pass: which dot lands on this pixel? Follow the push back (two fixed-point steps) instead of testing 25
  // neighbours per pixel; calm pixels (push exactly 0) cost one lookup. Waves went from 16-56 ms a frame to a few ms.
  if(mv){ if(!sym){ D=pushD(css); if(D!=vec2(0)){ css=css0-D*ks; D=pushD(css); css=css0-D*ks; } } else css-=wakeD(css)*ks; }
  vec2 cf=floor((css-uOrigin)/uPitch+.5); ivec2 ci=ivec2(cf), sz=textureSize(uCell,0);
  if(mv&&(sym||D!=vec2(0))){ D=!sym?pushD(uOrigin+cf*uPitch):wakeD(uOrigin+cf*uPitch); css=css0-D*ks; }   // the whole dot moves by the push at its own centre, so it stays round
  vec3 bg=uTreat>2.5?mix(uBg,uBgB,sst(0.,1.,css.y*uDpr/uH)):uBg;
  if(uAura.a>0.){ vec2 szf=vec2(textureSize(uCell,0)); bg=mix(bg,uAura.rgb,uAura.a*sst(uTreat>2.5?.22:.26,.95,aura(((css-uOrigin)/uPitch+.5)/szf,1./szf))); }
  if(ci.x<0||ci.y<0||ci.x>=sz.x||ci.y>=sz.y) return vec4(bg,0.);
  if(uMode>.5&&sym){   // the shape: bigger symbol dots + negative magnet + wave push; the shape moves more than the ground around it
    float cov=0., rw=0., dw0=0.; ivec2 cw=ci; vec2 off=vec2(0); int nw=int(uNW);
    for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ ivec2 cn=ci+ivec2(i,j); if(cn.x<0||cn.y<0||cn.x>=sz.x||cn.y>=sz.y) continue;
      vec2 c0=uOrigin+vec2(cn)*uPitch, cd=c0; float band, fall;
      if(uShpOn>.5){ vec4 sh=texture(uShp,c0/uCss); band=sh.r; fall=1.-sst(.0,.6,sh.g); }   // g = the shape blurred ~4 pitches: 0 far → the open field
      else { vec2 q=(c0-uSymP.xy)/uSymP.z; float so=sdStadium(q,71.13,22.29);
        band=sst(1.2,-1.2,max(so,-sdStadium(q,54.303,22.29))*uSymP.z/uPitch.x*1.4); fall=sst(1.5,4.,so*uSymP.z/uPitch.x); }
      float k=mix(mix(.3,1.,fall),1.7,band);   // 4 pitches out the ground behaves like the open field: no seam
      vec2 v=c0-uPtr.xy; float dl=length(v)+1e-3, sg=uPitch.x*uMagR; cd+=v/dl*uPtr.z*(1.-fall)*uPitch.x*1.35*k*exp(-dl*dl/(2.*sg*sg));
      for(int n=0;n<8;n++){ if(n>=nw) break; float tau=(uT-uWv[n].z)*uSpeed; if(tau<0.||tau>3.) continue;
        vec2 dw=c0-uWv[n].xy; float R=.86*627.*(1.-exp(-tau/1.235)), u=R-sdStadium(dw,0.,R*.3134);
        float e=(u-18.)/34.; if(abs(e)>2.6) continue; cd+=dw/(length(dw)+1e-3)*uPitch.x*1.5*k*exp(-e*e)*(1.-sst(.9,2.6,tau)); }
      cd=c0+(cd-c0)*ks; float rr=uDot*.5*(1.+1.5*band), dd=length(css-cd), cc=clamp((rr-dd)*uDpr+.5,0.,1.);
      if(cc>cov){ cov=cc; cw=cn; off=cd-c0; rw=rr; dw0=dd; } }
    vec4 cv=texelFetch(uCell,cw,0); float bb=cv.r; nd=1e3;
    if(uTw>0.){ float ml=matrixLight((css-off-uOrigin)/uPitch,cw); bb=max(uGrid,1.-(1.-cv.b)*(1.-ml))*cv.a; }   // same per-pixel Matrix, ink jitter and halo as the open field
    bb*=1.+.04*(fract(floor(cv.g)*.618)-.5);
    if(uBlink>0.){ float h=fract(sin(dot(vec2(cw),vec2(12.9898,78.233)))*43758.5453), s=sin(uT*(.35+.9*h)+h*40.);   // blink: each dot now and then lights up and fades, slow and few (as the console Home dots)
      bb=min(1.,bb+uBlink*(s<.9?0.:pow(s,40.))*(.35+.65*texture(uShp,(uOrigin+vec2(cw)*uPitch)/uCss).r)); }
    if(uTreat<1.5&&rw>0.){ float e=max(dw0-rw,0.)/(rw*1.1); cov+=(1.-cov)*.28*sst(uTreat>.5?.85:.6,1.,bb)*exp(-e*e); }
    return vec4(mix(bg,lut(bb),cov),cov*inkAt(bb)); }
  vec4 cv=texelFetch(uCell,ci,0); float b=cv.r, g=floor(cv.g), il=fract(cv.g);
  vec2 ctr=uOrigin+cf*uPitch; float cov;
  if(uMode<.5){ vec2 lp=floor((css-ctr+uPitch*.5)*uDpr);
    cov=texelFetch(uAtlas,ivec2(int(g*uTile.x+clamp(lp.x,0.,uTile.x-1.)),int(clamp(lp.y,0.,uTile.y-1.))),0).a; }
  else { float r=uDot*.5*(1.+uSwell*.25*sst(.2,.85,il))*(1.+uGrow*sst(.12,.8,cv.r)), d=length(css-ctr), ml=0., dm=length(D);   // grow: halftone, the light of a dot is its size
    if(d<r*3.3+1.+dm*.5) nd=dm;
    // Matrix per pixel: a mask edge crossing the dot lights it from that side; the dot's size never changes
    if(uTw>0.&&d<r*4.+1.){ ml=matrixLight((css-uOrigin)/uPitch,ci); b=max(uGrid,1.-(1.-cv.b)*(1.-ml))*cv.a; }
    float jit=1.+.04*(fract(g*.618)-.5); b*=jit;                          // glyph ink differences → tiny brightness differences
    if(uTreat>1.5&&uTreat<2.5){   // halftone: wave/dust tone = coverage (area), rest 0.8 px → Dot; the Matrix only inks a fixed full-size dot
      float f=sst(.12,1.05,max(uGrid,cv.b)*cv.a*jit); float rs=sqrt(mix(0.,uDot*uDot*.25,f));
      cov=max(clamp((rs-d)*uDpr+.5,0.,1.),clamp((r-d)*uDpr+.5,0.,1.)*sst(.12,1.05,ml*cv.a*jit)); }
    else cov=clamp((r-d)*uDpr+.5,0.,1.);
    if(uTreat>2.5){ float e=max(d-r,0.)/(r*2.2); bg=mix(bg,vec3(1),.85*sst(.3,.75,b)*exp(-e*e)); }   // frost: lit dots are lights, a soft white halo
    else if(uTreat<1.5){ float e=max(d-r,0.)/(r*1.1); cov+=(1.-cov)*.28*sst(uTreat>.5?.85:.6,1.,b)*exp(-e*e); } }   // r3's hair of soft halo on the brightest dots
  bool ht=uTreat>1.5&&uTreat<2.5;
  return vec4(mix(bg,ht?uInk:lut(b),cov),cov*(ht?1.:inkAt(b)));
}
void main(){
  vec2 css=vec2(gl_FragCoord.x, uH-gl_FragCoord.y)/uDpr; float nd, x; vec4 c=shade(css,1.,nd);
  // glass: where the dots are pushed the light splits like through glass. Red is bent a little less and blue a little more
  // than green, so displaced dots get coloured fringes; every other pixel is drawn once.
  if(uChroma>0.&&nd*uChroma>.15){ vec4 r=shade(css,1.-uChroma,x), b=shade(css,1.+uChroma,x); c=vec4(r.r,c.g,b.b,max(c.a,max(r.a,b.a))); }
  // 7 Dec, stress pass: the canvas is see-through. Only the dots are drawn (premultiplied), the ground is the page's own
  // CSS background: no colour seam, nothing to shift when the browser moves the canvas to its own layer, any ground works.
  if(uMode<.5||uTreat>.5||uAura.a>0.) o=vec4(c.rgb,1.);
  else o=vec4(clamp(c.rgb-(1.-c.a)*uBg,0.,c.a),c.a);
}`;

export function create(canvas, opts = {}) {
  const o = { mode: 'replica', front: 'claude', pitch: 15, dot: 2.0, speed: 1, twinkle: 0, swell: false, hover: 'dust',
    size: 44, sizeMin: 30, stay: 2, drift: 0.4, wake: 1, spread: 70, glass: 0.12, light: 'now', rest: 0, tone: 'grey', gamma: 0.5, mxSoft: 0, grow: 0, symbol: false, symBox: null, react: 1, magnet: 1, blink: 0, magnetR: 4.2, shape: null, shapeV: 0, fixedGrid: false, ...opts };
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, preserveDrawingBuffer: !!opts.preserve, failIfMajorPerformanceCaveat: true, powerPreference: 'low-power' });
  if (!gl) return STUB;
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  if (typeof renderer === 'string' && /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i.test(renderer)) return STUB;
  let pf, pd, cells, fbos, atlasTex, dustTex, shpTex, shpV = -1, soft, lost = false;
  function initGL() {   // everything that lives on the GPU; run again when the browser gives a lost context back
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const VS = '#version 300 es\nin vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }';
    const prog = fs => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const U = {}; return { p, U: n => U[n] ??= gl.getUniformLocation(p, n) }; };
    pf = prog(FIELD); pd = prog(DRAW);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const tex = (f = gl.NEAREST) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float');
    cells = [tex(), tex()]; fbos = [gl.createFramebuffer(), gl.createFramebuffer()]; atlasTex = tex(); dustTex = tex(gl.LINEAR); shpTex = tex(gl.LINEAR); shpV = -1;
    gl.bindTexture(gl.TEXTURE_2D, atlasTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));   // glyphs are only built for the replica
    soft = gl.createSampler();   // trilinear view of the cell light for the Glow / Frost aura
    gl.samplerParameteri(soft, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.samplerParameteri(soft, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.samplerParameteri(soft, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(soft, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, cells[0]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 1, 1, 0, gl.RGBA, gl.HALF_FLOAT, null);   // can this GPU draw into a half-float texture?
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[0]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cells[0], 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null); return ok;
  }
  try { if (!initGL()) return STUB; } catch (e) { console.warn('dots background off:', e.message); return STUB; }
  let cur = 0, mxT = Math.random() * 100;   // Matrix scroll clock: seconds × Matrix slider

  // state
  const waves = [];   // {t, x, y, shape, down, up}
  let clicks = 0, G = {}, dust = null, raf = 0, last = 0, visible = true, onScreen = true, frozen = null, reduced = REDUCED.matches;
  let clock = 0, fpsN = 0, fpsT = 0, fps = 0;
  const P = { x: 0, y: 0, vx: 0, vy: 0, inside: false, lastT: 0, down: null, tap: null, sx: 0, sy: 0, mag: 0 };
  const uW = new Float32Array(MAXW * 4), uHold = new Float32Array(MAXW), uWv = new Float32Array(32);   // reused every frame

  function layout() {
    const raw = devicePixelRatio || 1, W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    // sharp up to 2x, up to 3x on small canvases (phones), never more pixels than a GPU surface can hold
    const dpr = Math.min(raw, W * H * 9 <= 4e6 ? 3 : 2, 8192 / W, 8192 / H);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    let pw, ph, ox, oy;
    if (o.mode === 'replica') { pw = 7; ph = 14; ox = 5 + 3.5; oy = 9 + 7; if (!o.fixedGrid) { ox = ((W % 7) / 2) + 3.5; oy = ((H % 14) / 2) + 7; } }
    else {   // one dot sits on the centre, so the grid opens and closes from the middle; pitch and centre are snapped to whole
      // device pixels, so every dot covers the same pixels (unsnapped, dots on a 1x screen were all drawn differently)
      pw = ph = Math.max(1, Math.round(o.pitch * dpr)) / dpr;
      ox = ((Math.floor(canvas.width / 2) + .5) / dpr) % pw - pw; oy = ((Math.floor(canvas.height / 2) + .5) / dpr) % ph - ph; }
    const cols = Math.ceil((W - ox + pw / 2) / pw) + 1, rows = Math.ceil((H - oy + ph / 2) / ph) + 1;
    G = { dpr, raw, W, H, pw, ph, ox: ox - 0, oy, cols, rows };
    for (let k = 0; k < 2; k++) { gl.bindTexture(gl.TEXTURE_2D, cells[k]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, cols, rows, 0, gl.RGBA, gl.HALF_FLOAT, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[k]); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, cells[k], 0);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (o.mode === 'replica') buildAtlas(); buildDust();
  }
  function buildAtlas() {   // glyph tiles at device resolution: ui-monospace (SF Mono on macOS), 0.6 em advance = 7 css px
    const tw = Math.round(7 * G.dpr), th = Math.round(14 * G.dpr), c = new OffscreenCanvas(tw * CHARS.length, th), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.font = `300 ${(10.25 * G.dpr).toFixed(2)}px ui-monospace, "SF Mono", Menlo, monospace`; x.textBaseline = 'alphabetic'; x.textAlign = 'center';
    for (let i = 0; i < CHARS.length; i++) x.fillText(CHARS[i], i * tw + tw / 2, Math.round(10.5 * G.dpr));
    gl.bindTexture(gl.TEXTURE_2D, atlasTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); G.tw = tw; G.th = th;
  }
  // pointer dust: particles thrown along the pointer's velocity, splatted to a coarse grid (6 css px), sampled linearly
  function buildDust() { const s = 8, w = Math.ceil(G.W / s) + 2, h = Math.ceil(G.H / s) + 2;
    dust = { s, w, h, a: new Float32Array(w * h), lift: new Float32Array(w * h), liftT: new Float32Array(w * h), px: [], carry: 0, nx: 0, ny: 1, busy: true, buf: new Uint8Array(w * h * 4) }; }
  function emit(x0, y0, x1, y1, vx, vy, dt) {
    const dist = Math.hypot(x1 - x0, y1 - y0), speed = Math.hypot(vx, vy), D = dust; if (!D) return; D.busy = true;
    // reference: a faint lift of the water field along the path (σ ≈ 60 px), rises in ~0.1 s, fades over ~2.5 s
    for (let k = 0, n = Math.max(1, Math.ceil(dist / 16)); k < n; k++) { const x = x0 + (x1 - x0) * (k + .5) / n, y = y0 + (y1 - y0) * (k + .5) / n;
      splat(D.liftT, x, y, 60, 0.0009 * Math.min(dist / n, 24)); }
    if (o.hover !== 'dust') return;
    // 7 Dec: air, not droplets. No randomness: one puff every fixed step along the path (carried across frames), all the
    // same size, strength and life, thrown straight along the pointer's direction; the puffs overlap into one even ribbon.
    // 7 Dec, real boat wake: two THIN lines, not puffs. Each step leaves one small mark per side; the marks travel straight
    // out across the path at one constant speed (never slowed, never tied to pointer speed), so the two lines are straight,
    // open into a V and end in a point at the pointer. Same when it slows or stops: the V just closes on the last point.
    const fine = Math.min(1, speed / 1400), r = (o.size + (o.sizeMin - o.size) * fine) * 0.3, step = Math.max(3, r * 0.5);
    const a = 0.5 * step / r, vl = o.spread / o.stay;
    if (speed > 40) { D.nx = -vy / speed; D.ny = vx / speed; }             // below that the direction is noise: keep the last one
    let d = step - D.carry;
    for (; d <= dist && dist > 0; d += step) { const f = d / dist;
      for (const sd of [-1, 1]) D.px.push({ x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f, vx: vx * o.drift, vy: vy * o.drift,
        lx: D.nx * vl * sd, ly: D.ny * vl * sd, age: 0, life: o.stay, r, a }); }
    D.carry = dist - (d - step);
    if (D.px.length > 8000) D.px.splice(0, D.px.length - 8000);
  }
  function splat(arr, x, y, r, a) { const D = dust, s = D.s, gx = x / s, gy = y / s, R = r / s, k = 1 / (2 * R * R);
    for (let j = Math.max(0, Math.floor(gy - 2.2 * R)); j <= Math.min(D.h - 1, Math.ceil(gy + 2.2 * R)); j++)
      for (let i = Math.max(0, Math.floor(gx - 2.2 * R)); i <= Math.min(D.w - 1, Math.ceil(gx + 2.2 * R)); i++) {
        const d2 = (i + .5 - gx) ** 2 + (j + .5 - gy) ** 2; if (d2 < 4.84 * R * R) arr[j * D.w + i] += a * Math.exp(-d2 * k); } }
  function stepDust(dt) {
    const D = dust; if (!D) return false; if (!D.px.length && !D.busy) return false;   // nothing in the air: no work, no upload
    D.a.fill(0); const drag = Math.exp(-dt / 0.5);
    for (let k = D.px.length - 1; k >= 0; k--) { const p = D.px[k]; p.age += dt; if (p.age > p.life) { D.px.splice(k, 1); continue; }
      p.vx *= drag; p.vy *= drag; p.x += (p.vx + p.lx) * dt; p.y += (p.vy + p.ly) * dt;   // momentum dies out; the sideways travel never does
      const f = p.age / p.life, g = 1 + 0.35 * f, u = Math.max(0, (f - 0.3) / 0.7), fade = (1 - u * u * (3 - 2 * u)) * Math.min(1, p.age / 0.12) / g;   // a line: barely widens, long soft fade
      splat(D.a, p.x, p.y, p.r * g, p.a * fade); }
    const kl = 1 - Math.exp(-dt / 0.08), dl = Math.exp(-dt / 2.5); let busy = D.px.length > 0;
    for (let i = 0; i < D.a.length; i++) { D.liftT[i] *= dl; D.lift[i] += (D.liftT[i] - D.lift[i]) * kl; if (D.lift[i] > 1e-3) busy = true;
      D.buf[i * 4] = Math.min(255, D.a[i] * 255); D.buf[i * 4 + 1] = Math.min(255, D.lift[i] * 255); }
    gl.bindTexture(gl.TEXTURE_2D, dustTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, D.w, D.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, D.buf);
    D.busy = busy; return busy;
  }

  function colours() {   // 17-step colour + ink tables per mode
    const L = [], I = [];
    const lin = c => { c /= 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
    const Lstar = rgb => { const Y = .2126 * lin(rgb[0]) + .7152 * lin(rgb[1]) + .0722 * lin(rgb[2]); return Y > .008856 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y; };
    const ref = k => LUT_REF.slice(k * 3, k * 3 + 3);
    const bgDark = [18, 18, 18], blue = [37, 103, 255];
    const T = o.mode === 'bright' ? o.light : 'now', ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    for (let k = 0; k < 17; k++) {
      const r = ref(k);
      if (o.mode === 'replica') { L.push(...r); I.push(1); continue; }
      const bb = k / 16 * 1.1;
      if (T === 'l1') {   // Glow: restrained ramp: lit dots a soft blue-grey, only the peaks reach the accent
        const ink = 0.8 * ss(.14, .5, bb) + 0.2 * ss(.8, 1.05, bb);
        L.push(...mixc([255, 255, 255], mixc([104, 126, 188], blue, ss(.6, 1.0, bb)), ink)); I.push(1); continue; }
      if (T === 'l3') {   // Frost: rest dots a touch darker than the ground, lit dots go white, blue core at the crest
        L.push(...(bb < .9 ? mixc([146, 162, 198], [255, 255, 255], ss(.16, .55, bb)) : mixc([255, 255, 255], [60, 118, 255], ss(.93, 1.1, bb)))); I.push(1); continue; }
      // Dots (dark and bright), set by eye for a page, not matched to the app: ink = max(0.09·ss(0, .13, b), ((b − .11) / .89)^0.5)
      // off dots ≈ 9 % ink (grid just perceptible), Matrix steps ≈ 40–75 %, wave crest and dust core 90–100 % accent
      const b = k / 16 * 1.1, x = Math.max(0, Math.min(1, (b - 0.14) / 0.86));
      const ink = Math.max(o.rest, Math.min(1, x ** o.gamma)), t = o.tone === 'blue' ? 1 : Math.min(1, x / 0.3);   // rest 0: unlit dots are hidden completely (4 Dec); rest > 0: a faint grid stays. tone blue: one hue, light = opacity
      const greyBlue = o.mode === 'bright' ? [120, 136, 170] : [120, 132, 160];
      const top = o.mode === 'bright' ? blue : [70, 130, 255], c = greyBlue.map((v, i) => v + (top[i] - v) * t), g0 = o.mode === 'bright' ? [255, 255, 255] : bgDark;
      L.push(...c.map((v, i) => g0[i] + (v - g0[i]) * ink)); I.push(ink);
    }
    const bg = o.mode !== 'bright' ? bgDark : T === 'l3' ? [229, 235, 245] : [255, 255, 255];
    return { L: L.map(v => v / 255), I, bg: bg.map(v => v / 255), bgB: (T === 'l3' ? [244, 247, 252] : bg).map(v => v / 255),
      treat: { now: 0, l1: 1, l2: 2, l3: 3 }[T] ?? 0, ink: [37 / 255, 103 / 255, 1],
      aura: T === 'l1' ? [37 / 255, 103 / 255, 1, .085] : T === 'l3' ? [1, 1, 1, 1] : [0, 0, 0, 0] };
  }
  let COL = colours();
  const symP = () => o.symBox ? [o.symBox.cx, o.symBox.cy, o.symBox.h / SYMBOL.h] : [G.W / 2, G.H / 2, Math.min(G.H * .74 / SYMBOL.h, G.W * .74 / SYMBOL.w)];

  function render(t) {
    if (!G.cols || lost) return;
    const ti = Math.min(1, clock / 0.9), tw = o.twinkle * (reduced || frozen !== null ? 1 : ti * ti * (3 - 2 * ti));   // the Matrix fades in over the first 0.9 s instead of popping on
    // pass 1: cells
    const nx = 1 - cur;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[nx]); gl.viewport(0, 0, G.cols, G.rows); gl.useProgram(pf.p);
    gl.uniform1f(pf.U('uMxT'), mxT); gl.uniform1f(pf.U('uMxSoft'), o.mxSoft);
    gl.uniform1f(pf.U('uGrid'), o.mode === 'replica' ? 0 : 0.0001);
    gl.uniform1f(pf.U('uT'), t); gl.uniform1f(pf.U('uSpeed'), o.speed); gl.uniform1f(pf.U('uTw'), tw);
    gl.uniform2f(pf.U('uPitch'), G.pw, G.ph); gl.uniform2f(pf.U('uOrigin'), G.ox, G.oy); gl.uniform2f(pf.U('uCells'), G.cols, G.rows);
    const ws = waves.filter(w => (t - w.t) * o.speed < 3.4 && t >= w.t).slice(-MAXW);
    ws.forEach((w, i) => { uW.set([w.x, w.y, w.t, o.front === 'didit' ? 1 : w.shape === 'heart' ? 2 : 0], i * 4); uHold[i] = (w.up ?? t) - w.t; });
    gl.uniform4fv(pf.U('uW'), uW); gl.uniform1fv(pf.U('uHold'), uHold); gl.uniform1i(pf.U('uN'), ws.length); gl.uniform1f(pf.U('uReact'), o.react);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, dustTex); gl.uniform1i(pf.U('uDust'), 0);
    gl.uniform2f(pf.U('uDustSz'), dust.w * dust.s, dust.h * dust.s);
    gl.uniform1f(pf.U('uSym'), o.symbol ? 1 : 0);
    if (o.symbol) gl.uniform4f(pf.U('uSymP'), ...symP(), 0);
    // shape: any canvas (r = shape band, g = the band blurred ~4 pitches), stretched over the canvas; set({shapeV}) re-uploads it
    gl.uniform1f(pf.U('uShpOn'), o.shape ? 1 : 0); gl.uniform2f(pf.U('uCss'), G.W, G.H);
    if (o.shape) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, shpTex);
      if (shpV !== o.shapeV) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, o.shape); shpV = o.shapeV; }
      gl.uniform1i(pf.U('uShp'), 4); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // pass 2: pixels
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(pd.p);
    cur = nx; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cells[cur]); gl.uniform1i(pd.U('uCell'), 0);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, cells[cur]); gl.uniform1i(pd.U('uSoft'), 2);
    if (COL.aura[3] > 0) { gl.generateMipmap(gl.TEXTURE_2D); gl.bindSampler(2, soft); } else gl.bindSampler(2, null);
    gl.uniform1f(pd.U('uTw'), tw); gl.uniform1f(pd.U('uMxT'), mxT); gl.uniform1f(pd.U('uMxSoft'), o.mxSoft); gl.uniform1f(pd.U('uGrid'), o.mode === 'replica' ? 0 : 0.0001);
    gl.uniform1f(pd.U('uTreat'), COL.treat); gl.uniform3f(pd.U('uBgB'), ...COL.bgB); gl.uniform3f(pd.U('uInk'), ...COL.ink); gl.uniform4f(pd.U('uAura'), ...COL.aura);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, atlasTex); gl.uniform1i(pd.U('uAtlas'), 1);
    gl.uniform2f(pd.U('uPitch'), G.pw, G.ph); gl.uniform2f(pd.U('uOrigin'), G.ox, G.oy); gl.uniform1f(pd.U('uDpr'), G.dpr);
    gl.uniform2f(pd.U('uTile'), G.tw, G.th); gl.uniform1f(pd.U('uH'), canvas.height);
    gl.uniform1f(pd.U('uMode'), o.mode === 'replica' ? 0 : 1); gl.uniform1f(pd.U('uDot'), o.dot); gl.uniform1f(pd.U('uSwell'), o.swell ? 1 : 0);
    gl.uniform3fv(pd.U('uLut'), COL.L); gl.uniform1fv(pd.U('uInkL'), COL.I); gl.uniform1f(pd.U('uGrow'), o.grow); gl.uniform3f(pd.U('uBg'), ...COL.bg);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, dustTex); gl.uniform1i(pd.U('uDustD'), 3); gl.uniform2f(pd.U('uDustSz'), dust.w * dust.s, dust.h * dust.s);
    gl.uniform1f(pd.U('uWake'), o.hover === 'dust' ? o.wake : 0); gl.uniform1f(pd.U('uReactD'), o.react); gl.uniform1f(pd.U('uBlink'), o.blink); gl.uniform1f(pd.U('uMagR'), o.magnetR); gl.uniform1f(pd.U('uChroma'), o.glass);
    gl.uniform1f(pd.U('uSym'), o.symbol ? 1 : 0); gl.uniform3f(pd.U('uPtr'), P.sx, P.sy, P.mag * o.magnet);   // magnet: how far a shape's dots move away from the pointer (1 = default)
    { const wn = ws.slice(-8); wn.forEach((w, i) => uWv.set([w.x, w.y, w.t, 1], i * 4)); gl.uniform4fv(pd.U('uWv'), uWv); gl.uniform1f(pd.U('uNW'), o.mode === 'replica' ? 0 : wn.length); gl.uniform1f(pd.U('uT'), t); gl.uniform1f(pd.U('uSpeed'), o.speed); }
    if (o.symbol) gl.uniform4f(pd.U('uSymP'), ...symP(), 0);
    gl.uniform1f(pd.U('uShpOn'), o.shape ? 1 : 0); gl.uniform2f(pd.U('uCss'), G.W, G.H);
    if (o.shape) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, shpTex); gl.uniform1i(pd.U('uShp'), 4); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    raf = 0; if (!visible || lost) return;
    if (last && now - last < 15) { raf = requestAnimationFrame(frame); return; }   // cap ~60 fps (15 Dec); dt still measured from the last drawn frame
    if ((devicePixelRatio || 1) !== G.raw) layout();   // moved to another screen, or the page was zoomed
    const dt = last ? Math.min((now - last) / 1000, 1 / 20) : 1 / 60; last = now;
    if (frozen === null) clock += reduced ? 0 : dt;
    if (!reduced) mxT += dt * (o.mxSpeed ?? o.twinkle);   // Matrix slider = strength, Matrix speed = its own slider
    if (P.inside && now / 1000 - P.lastT > 0.05) { P.vx *= Math.exp(-dt / .05); P.vy *= Math.exp(-dt / .05); }
    { const k = 1 - Math.exp(-dt / 0.07), km = 1 - Math.exp(-dt / (P.inside ? 0.16 : 0.4));   // magnet: follows the pointer softly, lets go slowly
      if (P.mag < 0.01) { P.sx = P.x; P.sy = P.y; } P.sx += (P.x - P.sx) * k; P.sy += (P.y - P.sy) * k; P.mag += ((P.inside && !reduced ? 1 : 0) - P.mag) * km; }
    stepDust(reduced ? 0 : dt);
    render(frozen ?? clock);
    fpsN++; if (now - fpsT > 500) { fps = fpsN * 1000 / (now - fpsT); fpsN = 0; fpsT = now; }
    if (!reduced) raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (!raf && visible && !lost) { last = 0; raf = requestAnimationFrame(frame); } };

  // pointer
  const target = o.target || canvas;
  function sample(e, r) { const x = e.clientX - r.left, y = e.clientY - r.top, t = e.timeStamp / 1000;
    if (P.inside && P.lastT) { const gap = t - P.lastT, dt = Math.max(gap, 1 / 1000), k = 1 - Math.exp(-dt / 0.035);
      // after a rest, or a jump (the page scrolled under a still pointer), a new stroke starts here: no streak from the old spot
      if (gap > 0.12 || Math.hypot(x - P.x, y - P.y) > 260) { P.vx = P.vy = 0; if (dust) dust.carry = 0; }
      else { const vx = (x - P.x) / dt, vy = (y - P.y) / dt; P.vx += (vx - P.vx) * k; P.vy += (vy - P.vy) * k;
        if (!reduced) emit(P.x, P.y, x, y, P.vx, P.vy, dt); } }
    P.x = x; P.y = y; P.lastT = t; P.inside = true; }
  const onMove = e => { if (e.pointerType === 'touch') return;   // a finger scrolls the page: no trail
    const r = canvas.getBoundingClientRect(), ce = e.getCoalescedEvents?.(); (ce && ce.length ? ce : [e]).forEach(c => sample(c, r)); wake(); };
  const onLeave = () => { P.inside = false; P.lastT = 0; P.vx = P.vy = 0; };
  // a click starts a wave only on the background or on text: never on a control, a picture, or anything drawn as a component
  // (its own fill or shadow: a card, a phone, a pill). Text and plain layout boxes are see-through, so they still count as the background.
  const CTRL = 'a,button,input,select,textarea,label,summary,details,[role],[tabindex],[contenteditable],img,svg,video,picture,canvas,iframe,[data-no-wave],[data-bn],[aria-hidden=true]';
  const quiet = el => { for (let n = el; n && n !== target && n !== document.body; n = n.parentElement) {
    if (n !== canvas && n.matches?.(CTRL)) return true;
    const cs = getComputedStyle(n); if (!/^(transparent|rgba\(0, 0, 0, 0\))$/.test(cs.backgroundColor) || cs.backgroundImage !== 'none' || cs.boxShadow !== 'none') return true; }
    return false; };
  const onDown = e => { if (e.button > 0 || quiet(e.target)) return; const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (e.pointerType === 'touch') { P.tap = { x, y, cx: e.clientX, cy: e.clientY, t: e.timeStamp }; return; }   // wait: is it a tap or the start of a scroll?
    sample(e, r); P.down = addWave(clock, x, y); wake(); };
  const onUp = e => { if (P.down) { P.down.up = clock; P.down = null; }
    if (P.tap && e.type === 'pointerup' && e.timeStamp - P.tap.t < 600 && Math.hypot(e.clientX - P.tap.cx, e.clientY - P.tap.cy) < 12) { addWave(clock, P.tap.x, P.tap.y, undefined, 0.1); wake(); }
    P.tap = null; };
  function addWave(t, x, y, shape, hold) {
    if (reduced) return null;
    const w = { t, x, y, shape: shape || (clicks++ % 3 === 1 ? 'heart' : 'circle') };   // measured: every third click is a heart
    if (hold !== undefined) w.up = t + hold;
    waves.push(w); if (waves.length > 64) waves.shift(); return w; }
  target.addEventListener('pointermove', onMove); target.addEventListener('pointerleave', onLeave);
  target.addEventListener('pointerdown', onDown); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);

  // draw in the same frame as the resize: setting the canvas size clears it, so waiting for the next frame flashed blank
  const ro = new ResizeObserver(() => { layout(); if (G.cols && !lost) { stepDust(0); render(frozen ?? clock); } wake(); }); ro.observe(canvas);
  const onLost = e => { e.preventDefault(); lost = true; if (raf) { cancelAnimationFrame(raf); raf = 0; } };
  const onRestored = () => { try { if (initGL()) { lost = false; layout(); wake(); } } catch (e) { console.warn('dots background off:', e.message); } };
  canvas.addEventListener('webglcontextlost', onLost); canvas.addEventListener('webglcontextrestored', onRestored);
  const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; vis(); }); io.observe(canvas);
  const vis = () => { visible = onScreen && !document.hidden; if (visible) wake(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } };
  document.addEventListener('visibilitychange', vis);
  const onRM = () => { reduced = REDUCED.matches; wake(); render(0); }; REDUCED.addEventListener('change', onRM);

  return {
    set(n) { const re = (n.mode && n.mode !== o.mode) || (n.pitch !== undefined && n.pitch !== o.pitch);
      Object.assign(o, n); COL = colours(); if (re) layout(); wake(); },
    addWave, waves,
    renderAt(t) { frozen = t; stepDust(0); render(t); },
    unfreeze() { frozen = null; },
    stats: () => ({ fps: Math.round(fps), mx: +mxT.toFixed(4), cells: G.cols * G.rows, dust: dust?.px.length || 0, dmax: dust ? +Math.max(...dust.a).toFixed(3) : 0, lmax: dust ? +Math.max(...dust.lift).toFixed(3) : 0 }),
    dustCentroid(y0, y1) { const D = dust; let sx = 0, sw = 0;   // test hook: x centre of the dust between two css y lines
      for (let j = Math.floor(y0 / D.s); j <= Math.ceil(y1 / D.s); j++) for (let i = 0; i < D.w; i++) { const v = D.a[j * D.w + i] || 0; sx += v * (i + .5) * D.s; sw += v; }
      return sw ? [+(sx / sw).toFixed(1), +sw.toFixed(2)] : null; },
    get clock() { return clock; },
    destroy() { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener('visibilitychange', vis);
      REDUCED.removeEventListener('change', onRM); target.removeEventListener('pointermove', onMove); target.removeEventListener('pointerleave', onLeave);
      target.removeEventListener('pointerdown', onDown); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onRestored);
      gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
