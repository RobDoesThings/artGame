'use strict';
// ---------------------------------------------------------------------------
// Art: crude, deadpan people and office furniture. Everything wobbles.
// ---------------------------------------------------------------------------

const CAST = {
  you:       { name: 'you', shirt: '#9aa39a', pants: '#45505e', skin: '#e6cfb2', hair: '#2f2a26', style: 0 },
  Brad:      { name: 'Brad (Strategy)', shirt: '#dfe7f0', vest: '#34465f', pants: '#5b6170', skin: '#efc9a8', hair: '#c9a35f', style: 3, face: 'smug', h: 1.05 },
  Greg:      { name: 'Greg (VP of Vision)', shirt: '#565b67', tie: '#b0413e', pants: '#3c4049', skin: '#e2b99a', hair: '#8b8781', style: 1, h: 1.08 },
  Deborah:   { name: 'Deborah (Head of Alignment)', shirt: '#6f5a7e', pants: '#3b3542', skin: '#d9b08c', hair: '#5a3b2a', style: 2, lanyard: true },
  Tyler:     { name: 'Tyler (Intern)', shirt: '#e1a948', vest: '#2f4a3a', pants: '#7a7f86', skin: '#f0d5bf', hair: '#6b4a2b', style: 5, h: 0.94, face: 'smug' },
  Marguerite:{ name: 'Marguerite (Reception)', shirt: '#7c9a8a', pants: '#3a3f3c', skin: '#c99a78', hair: '#2b2320', style: 4, lanyard: true },
  Kev:       { name: 'Kev (IT)', shirt: '#4c5b49', pants: '#3a3a34', skin: '#e8c7a8', hair: '#3b2a1e', style: 6, h: 1.02 },
  DairyGuy:  { name: 'the dairy guy', shirt: '#e9e3d3', apron: '#a8473b', pants: '#3a3632', skin: '#b98563', hair: '#1f1b18', style: 0 },
  EggMan:    { name: 'a man with eggs', shirt: '#7d6b55', pants: '#4a4237', skin: '#e7c3a4', hair: '#4a5a6a', style: 6, h: 1.03 },
  HR:        { name: 'HR', shirt: '#b7c4cf', pants: '#4b5563', skin: '#dcb593', hair: '#a0522d', style: 4, lanyard: true },
  Marketing1:{ name: 'Chloe (Marketing)', shirt: '#d97b8a', pants: '#3e3a48', skin: '#f2d2bd', hair: '#e2c26c', style: 2 },
  Marketing2:{ name: 'Marcus (Marketing)', shirt: '#7fa7c9', pants: '#43434b', skin: '#8d5f45', hair: '#1c1a19', style: 5 },
  Stranger:  { name: 'someone from Finance', shirt: '#c9c3a9', tie: '#4a5d7a', pants: '#3f3f45', skin: '#e3c0a0', hair: '#5d4c3d', style: 3 },
  Cafe:      { name: 'cafeteria lady', shirt: '#f2efe6', apron: '#5f8a76', pants: '#3a3632', skin: '#e4b896', hair: '#b8b4ad', style: 4 },
  Sunbather: { name: 'a sunbather', shirt: '#e39b3c', pants: '#e39b3c', skin: '#f2d2bd', hair: '#e2c26c', style: 2, face: 'tired' },
  Stall:     { name: 'someone in the stall' },
};
for (const k in CAST) CAST[k].key = k;

function person(x, y, o) {
  o = Object.assign({ shirt: '#999', pants: '#444', skin: '#e6cfb2', hair: '#333', style: 0, face: 'blank', h: 1, dir: 1, walk: 0, bob: 0 }, o);
  const prevJS = JS; JS = o.seed != null ? o.seed : x * 0.37 + y;
  const k = o.h, d = o.dir;
  ctx.save();
  ctx.translate(x, y + o.bob);
  ctx.scale(k, k);
  // remember where this person's head is (for the talk camera). not while zoomed in.
  if (o.key && !o.noHead && typeof TALK_ZOOM !== 'undefined' && !TALK_ZOOM) {
    const m = ctx.getTransform(), b = SCALE * DPR;
    HEADS[o.key] = { x: (m.c * -152 + m.e) / b, y: (m.d * -152 + m.f) / b, s: Math.hypot(m.c, m.d) / b };
  }
  const sw = Math.sin(o.walk) * 9;
  // legs + shoes
  poly([[-15, -68], [-2, -68], [-4 + sw * 0.5, -4], [-17 + sw, -4]], o.pants, INK, 2.5);
  poly([[2, -68], [15, -68], [17 - sw, -4], [4 - sw * 0.5, -4]], o.pants, INK, 2.5);
  ell(-11 + sw * 0.8 + d * 3, -3, 11, 5, INK, null);
  ell(11 - sw * 0.8 + d * 3, -3, 11, 5, INK, null);
  if (o.wet) ell(0, -54, 10, 14, o.wet === 'poop' ? 'rgba(92,62,30,0.6)' : 'rgba(30,45,80,0.5)', null);
  // torso
  poly([[-21, -126], [21, -126], [19, -62], [-19, -62]], o.shirt, INK, 2.5);
  if (o.apron) poly([[-16, -110], [16, -110], [17, -50], [-17, -50]], o.apron, INK, 2);
  if (o.vest) {
    poly([[-20, -124], [-6, -124], [-3, -64], [-18, -64]], o.vest, INK, 2);
    poly([[20, -124], [6, -124], [3, -64], [18, -64]], o.vest, INK, 2);
  }
  if (o.tie) poly([[-3, -123], [3, -123], [5, -88], [0, -80], [-5, -88]], o.tie, INK, 1.5);
  if (o.lanyard) {
    pline([[-9, -125], [0, -100], [9, -125]], '#3a6ea5', 2);
    rect(-6, -101, 12, 15, '#f4f4f0', INK, 1.5);
  }
  // arms
  const as = Math.sin(o.walk) * 8;
  limb(-20, -120, -26 - as * 0.3, -70, o.shirt, 8);
  ell(-26 - as * 0.3, -66, 5, 5, o.skin, INK, 2);
  if (o.phone) {
    limb(20, -120, 22, -146, o.shirt, 8);
    rect(12, -162, 9, 18, '#222', INK, 1.5);
  } else {
    limb(20, -120, 26 + as * 0.3, -70, o.shirt, 8);
    ell(26 + as * 0.3, -66, 5, 5, o.skin, INK, 2);
  }
  if (o.holding === 'coffee') { rect(20 + as * 0.3, -82, 14, 16, '#f2efe8', INK, 2); }
  if (o.holding === 'egg') { ell(30, -72, 6, 8, '#f6f1e3', INK, 2); }
  // neck + head
  rect(-5, -136, 10, 12, o.skin, INK, 2);
  ell(0, -152, 15, 19, o.skin, INK, 2.5);
  hair(o);
  face(o, d);
  ctx.restore();
  JS = prevJS;
}

function hair(o) {
  const c = o.hair;
  switch (o.style) {
    case 0: poly([[-16, -154], [-15, -166], [-5, -172], [8, -171], [16, -163], [16, -153], [9, -161], [0, -163], [-8, -160]], c, INK, 2); break;
    case 1: ell(-15, -150, 3, 6, c, INK, 1.5); ell(15, -150, 3, 6, c, INK, 1.5); line(-6, -168, 6, -168, 'rgba(255,255,255,0.4)', 2); break;
    case 2: poly([[-17, -150], [-15, -168], [0, -174], [15, -168], [18, -150], [20, -126], [12, -128], [11, -158], [-11, -158], [-12, -128], [-20, -126]], c, INK, 2); break;
    case 3: poly([[-16, -152], [-15, -167], [0, -173], [16, -167], [17, -156], [4, -164], [-9, -161]], c, INK, 2); break;
    case 4: poly([[-16, -152], [-14, -167], [0, -172], [14, -167], [16, -152], [8, -161], [-8, -161]], c, INK, 2); ell(0, -176, 8, 7, c, INK, 2); break;
    case 5: for (let i = 0; i < 7; i++) ell(-14 + i * 4.7, -166 + Math.abs(i - 3) * 2.2, 6, 6, c, INK, 1.5); break;
    case 6: poly([[-17, -152], [-16, -168], [0, -175], [16, -168], [17, -152]], c, INK, 2); line(-19, -153, 19, -153, INK, 3); break;
  }
}

function face(o, d) {
  const ox = d * 2.5;
  let f = o.face;
  const now = performance.now();
  const talking = typeof G !== 'undefined' && G && G.talk && o.key && G.talk.who === o.key;
  if (talking && G.talk.mood) f = G.talk.mood;
  const blink = f !== 'dead' && ((now / 1000 + JS * 0.37) % 4.1) < 0.14;
  if (blink) {
    line(-9 + ox, -153, -3 + ox, -153, INK, 2); line(3 + ox, -153, 9 + ox, -153, INK, 2);
  } else if (f === 'wide') {
    ell(-6 + ox, -153, 4, 4, '#fff', INK, 1.5); ell(6 + ox, -153, 4, 4, '#fff', INK, 1.5);
    ell(-6 + ox, -153, 1.4, 1.4, INK, null); ell(6 + ox, -153, 1.4, 1.4, INK, null);
  } else if (f === 'tired' || f === 'smug') {
    line(-9 + ox, -152, -3 + ox, -152, INK, 2); line(3 + ox, -152, 9 + ox, -152, INK, 2);
  } else if (f === 'happy') {
    pline([[-9 + ox, -152], [-6 + ox, -155], [-3 + ox, -152]], INK, 1.8);
    pline([[3 + ox, -152], [6 + ox, -155], [9 + ox, -152]], INK, 1.8);
  } else if (f === 'dead') {
    line(-9 + ox, -156, -3 + ox, -150, INK, 1.8); line(-9 + ox, -150, -3 + ox, -156, INK, 1.8);
    line(3 + ox, -156, 9 + ox, -150, INK, 1.8); line(3 + ox, -150, 9 + ox, -156, INK, 1.8);
  } else {
    ell(-6 + ox, -153, 1.8, 2, INK, null); ell(6 + ox, -153, 1.8, 2, INK, null);
  }
  if (f === 'angry') { line(-10 + ox, -160, -3 + ox, -157, INK, 2.2); line(3 + ox, -157, 10 + ox, -160, INK, 2.2); }
  // eye bags: everyone has them
  pline([[-9 + ox, -148.5], [-6 + ox, -147], [-3 + ox, -148.5]], 'rgba(120,80,70,0.6)', 1.3);
  pline([[3 + ox, -148.5], [6 + ox, -147], [9 + ox, -148.5]], 'rgba(120,80,70,0.6)', 1.3);
  if (f === 'happy') ctx.save(), ctx.globalAlpha = 0.35, ell(-10 + ox, -145, 3, 2, '#d9674e', null), ell(10 + ox, -145, 3, 2, '#d9674e', null), ctx.restore();
  // mouth: flaps while they're talking to you
  if (talking && now < G.talk.speakUntil && Math.floor(now / 105) % 2) ell(ox, -140, 3.6, f === 'angry' ? 2 : 3.2, '#5a2f2f', INK, 1.3);
  else if (f === 'smug') pline([[-5 + ox, -140], [0 + ox, -139], [6 + ox, -142]], INK, 1.8);
  else if (f === 'happy') pline([[-6 + ox, -142], [0 + ox, -138], [6 + ox, -142]], INK, 1.8);
  else if (f === 'angry') pline([[-5 + ox, -138], [0 + ox, -141], [5 + ox, -138]], INK, 1.8);
  else if (f === 'tired' || f === 'sad') pline([[-5 + ox, -139], [0 + ox, -140.5], [5 + ox, -139]], INK, 1.8);
  else if (f === 'wide') ell(ox, -139, 3, 2.5, '#5a2f2f', INK, 1.3);
  else line(-4 + ox, -140, 4 + ox, -140, INK, 1.8);
}

// Head-and-shoulders portrait for pop-up windows.
function portrait(key, x, y, w, h) {
  const c = typeof key === 'string' ? CAST[key] : key;
  if (!c) return;
  ctx.save();
  rect(x, y, w, h, '#cfd6d0', INK, 2.5);
  ctx.beginPath(); ctx.rect(x + 2, y + 2, w - 4, h - 4); ctx.clip();
  person(x + w / 2, y + h + 150, Object.assign({}, c, { h: 1.45, seed: 7, noHead: true }));
  ctx.restore();
  txt(c.name, x + w / 2, y + h + 16, 12, INK, 'center', FONT_HAND);
}

// --- environment pieces --------------------------------------------------------
let FLICKER = false;
function room(wall, floor, o = {}) {
  rect(-10, 66, 980, 330, wall, null);
  if (o.stripe) rect(-10, o.stripe[0], 980, o.stripe[1], o.stripeCol || 'rgba(0,0,0,0.06)', null);
  poly([[-10, 392], [970, 392], [970, 490], [-10, 490]], floor, null);
  if (o.tiles) {
    for (let x = -200; x < 1200; x += 70) line(x, 392, x + (x - 480) * 0.35, 482, 'rgba(0,0,0,0.13)', 2);
    for (let y = 412; y < 480; y += 24) line(-10, y, 970, y, 'rgba(0,0,0,0.1)', 2);
  }
  if (o.carpet) for (let i = 0; i < 40; i++) { const x = (i * 97) % 960, y = 400 + (i * 37) % 75; line(x, y, x + 6, y + 2, 'rgba(0,0,0,0.12)', 2); }
  line(-10, 392, 970, 392, INK, 3);
  if (o.baseboard) rect(-10, 382, 980, 10, o.baseboard, INK, 2);
}
function ceilLight(x) {
  rect(x - 60, 72, 120, 9, '#f4f2df', INK, 2);
  if (!FLICKER) poly([[x - 58, 82], [x + 58, 82], [x + 110, 200], [x - 110, 200]], 'rgba(255,255,225,0.12)', null);
}
function skyCol() {
  const t = G ? G.time : 720;
  if (t < 6.5 * 60 || t > 20 * 60) return '#2b3550';
  if (t < 8 * 60) return '#e8c9a0';
  if (t > 18.5 * 60) return '#d98f6a';
  return '#bcd3dc';
}
function windowBox(x, y, w, h, o = {}) {
  rect(x, y, w, h, skyCol(), INK, 3);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (o.city) {
    const night = skyCol() === '#2b3550';
    for (let i = 0; i < 9; i++) {
      const bw = 30 + (i * 17) % 35, bh = 40 + (i * 53) % (h * 0.8);
      const bx = x + (i * 61 + (o.shift || 0)) % (w + 40) - 20;
      rect(bx, y + h - bh, bw, bh + 5, night ? '#1d2233' : '#8f9aa1', 'rgba(0,0,0,0.4)', 1.5);
      for (let wy = y + h - bh + 8; wy < y + h - 6; wy += 12) for (let wx = bx + 5; wx < bx + bw - 6; wx += 10)
        if ((wx * 7 + wy * 3) % 5 < 2) rect(wx, wy, 4, 5, night ? '#e9d27a' : '#c4ccd0', null);
    }
  }
  ctx.restore();
  if (o.blinds) for (let yy = y + 6; yy < y + h * o.blinds; yy += 9) line(x + 2, yy, x + w - 2, yy, '#e4dfcf', 4);
  if (o.cross !== false) { line(x + w / 2, y, x + w / 2, y + h, INK, 3); }
  rect(x - 4, y + h, w + 8, 7, '#d8d1bd', INK, 2);
}
function door(x, w, col, sign, o = {}) {
  const y = o.y || 168, h = 392 - y;
  rect(x, y, w, h, col, INK, 3);
  if (o.glass) rect(x + 10, y + 16, w - 20, 54, '#b9ccd2', INK, 2);
  if (o.lines) for (let i = 1; i < 3; i++) line(x + 8, y + h * i / 3, x + w - 8, y + h * i / 3, 'rgba(0,0,0,0.15)', 2);
  ell(x + w - 12, y + h * 0.55, 4, 4, '#c9b26b', INK, 1.5);
  if (sign) {
    setFont(12, FONT_UI, 'bold');
    const sw = Math.max(70, ctx.measureText(sign).width + 16);
    rect(x + w / 2 - sw / 2, y - 28, sw, 21, '#f6f3ea', INK, 2);
    txt(sign, x + w / 2, y - 13, 12, INK, 'center', FONT_UI, 'bold');
  }
}
function desk(x, w, top = 336, col = '#b8a07a') {
  line(x + 8, top + 10, x + 6, 430, INK, 4);
  line(x + w - 8, top + 10, x + w - 6, 430, INK, 4);
  rect(x, top, w, 13, col, INK, 3);
}
function monitor(x, top, screen = '#a8c8d8', o = {}) {
  rect(x - 4, top - 12, 8, 12, '#3a3a3a', INK, 2);
  rect(x - 16, top - 4, 32, 5, '#3a3a3a', INK, 2);
  rect(x - 40, top - 62, 80, 52, '#2f3338', INK, 3);
  rect(x - 35, top - 57, 70, 42, screen, null);
  if (o.text) txt(o.text, x, top - 32, 10, '#24425a', 'center', FONT_UI, 'bold');
  else for (let i = 0; i < 3; i++) line(x - 28, top - 50 + i * 10, x - 28 + 30 + ((i * 13) % 25), top - 50 + i * 10, 'rgba(30,50,70,0.5)', 2);
}
function officeChair(x, y = 430, col = '#3d3f46') {
  line(x, y - 40, x, y - 8, INK, 4);
  line(x - 18, y - 4, x + 18, y - 4, INK, 4);
  rect(x - 22, y - 52, 44, 12, col, INK, 2.5);
  rect(x - 18, y - 100, 36, 46, col, INK, 2.5);
}
function plant(x, y = 430, s = 1) {
  ell(x - 10 * s, y - 70 * s, 12 * s, 26 * s, '#6f8f5a', INK, 2);
  ell(x + 12 * s, y - 66 * s, 11 * s, 22 * s, '#7c9c62', INK, 2);
  ell(x, y - 84 * s, 10 * s, 26 * s, '#5f7f4e', INK, 2);
  poly([[x - 18 * s, y - 46 * s], [x + 18 * s, y - 46 * s], [x + 13 * s, y], [x - 13 * s, y]], '#b86b4b', INK, 2.5);
}
function coffeeMachine(x) {
  rect(x - 10, 320, 80, 12, '#a99a80', INK, 2);
  line(x - 4, 332, x - 4, 430, INK, 4); line(x + 64, 332, x + 64, 430, INK, 4);
  rect(x, 240, 60, 80, '#3b3b3f', INK, 3);
  rect(x + 8, 250, 44, 18, '#9bc49b', INK, 2);
  txt('DESCALE', x + 30, 263, 9, '#1f3d1f', 'center', FONT_UI, 'bold');
  rect(x + 20, 296, 20, 22, '#f2efe8', INK, 2);
}
function vending(x) {
  rect(x, 170, 90, 222, '#a83a3a', INK, 3);
  rect(x + 10, 184, 52, 150, '#c9dde2', INK, 2);
  const cols = ['#e3b23c', '#5c8a4a', '#d9674e', '#3e6e9a', '#f0e6c8'];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) rect(x + 15 + c * 16, 192 + r * 28, 11, 16, cols[(r + c) % 5], INK, 1.2);
  rect(x + 68, 200, 14, 40, '#2b2b2b', INK, 2);
  rect(x + 14, 350, 60, 20, '#2b2b2b', INK, 2);
}
function fridge(x, y = 190, w = 80) {
  rect(x, y, w, 392 - y + 30, '#e8e8e0', INK, 3);
  line(x, y + 70, x + w, y + 70, INK, 2.5);
  line(x + w - 12, y + 20, x + w - 12, y + 50, INK, 4);
  line(x + w - 12, y + 90, x + w - 12, y + 140, INK, 4);
  rect(x + 14, y + 100, 16, 12, '#d9674e', INK, 1.5);
  rect(x + 34, y + 120, 12, 16, '#e3b23c', INK, 1.5);
}
function stall(x, w, occupied, col = '#8fa7a3') {
  rect(x, 170, w, 250, col, INK, 3);
  rect(x + 10, 180, w - 20, 228, 'rgba(255,255,255,0.12)', INK, 2);
  ell(x + w - 22, 300, 6, 5, occupied ? '#c8553d' : '#5c8a4a', INK, 1.5);
  rect(x - 4, 165, w + 8, 8, '#6f8784', INK, 2);
  if (occupied) {
    ell(x + w / 2 - 14, 437, 13, 6, INK, null);
    ell(x + w / 2 + 14, 437, 13, 6, INK, null);
    rect(x + w / 2 - 26, 426, 52, 8, '#45505e', INK, 1.5);
  }
}
function bed(x, w) {
  rect(x, 300, 14, 130, '#7a5a3d', INK, 3);
  rect(x, 360, w, 50, '#7a5a3d', INK, 3);
  rect(x + 10, 340, w - 14, 26, '#eae6da', INK, 2.5);
  poly([[x + 70, 338], [x + w - 2, 336], [x + w + 2, 380], [x + 60, 382]], '#5e7d9a', INK, 2.5);
  ell(x + 40, 336, 26, 12, '#f2efe6', INK, 2.5);
  line(x + 100, 350, x + 160, 352, 'rgba(0,0,0,0.2)', 2);
}
function counter(x, w, top = 330, col = '#c9b48f') {
  rect(x, top, w, 392 - top + 40, col, INK, 3);
  rect(x - 6, top - 8, w + 12, 12, '#e5dccb', INK, 2.5);
}
function whiteboard(x, y, w, h, lines) {
  rect(x, y, w, h, '#f7f7f2', INK, 3);
  (lines || []).forEach((l, i) => txt(l, x + 12, y + 26 + i * 22, 15, l.startsWith('!') ? '#b0413e' : '#2c4f7c', 'left', FONT_HAND));
  rect(x + 10, y + h, w - 20, 6, '#bbb', INK, 2);
}
function longTable(x, w, top = 350) {
  line(x + 30, top + 12, x + 30, 440, INK, 5); line(x + w - 30, top + 12, x + w - 30, 440, INK, 5);
  poly([[x, top], [x + w, top], [x + w + 20, top + 16], [x - 20, top + 16]], '#7d5e45', INK, 3);
}
function mug(x, y, col = '#f2efe8') { rect(x - 7, y - 14, 14, 14, col, INK, 2); pline([[x + 7, y - 11], [x + 11, y - 8], [x + 7, y - 4]], INK, 2); }
