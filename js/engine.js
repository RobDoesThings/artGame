'use strict';
// ---------------------------------------------------------------------------
// Engine: canvas setup, wobbly "boiling" line drawing, text, buttons, input.
// Everything is drawn in a fixed 960x600 logical space and scaled to fit.
// ---------------------------------------------------------------------------
const W = 960, H = 600;
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
let DPR = 1, SCALE = 1;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  SCALE = Math.min(window.innerWidth / W, window.innerHeight / H);
  cv.style.width = Math.floor(W * SCALE) + 'px';
  cv.style.height = Math.floor(H * SCALE) + 'px';
  cv.width = Math.round(W * SCALE * DPR);
  cv.height = Math.round(H * SCALE * DPR);
}
window.addEventListener('resize', resize);
resize();
function beginFrame() { ctx.setTransform(SCALE * DPR, 0, 0, SCALE * DPR, 0, 0); }

const INK = '#2b2926';
const PAPER = '#ebe5d6';
const FONT_UI = '"Trebuchet MS","Segoe UI",Arial,sans-serif';
const FONT_HAND = '"Comic Sans MS","Comic Neue","Chalkboard SE","Marker Felt",cursive';

// --- jitter ----------------------------------------------------------------
// BOIL ticks a few times per second so every line re-wobbles ("line boil").
let BOIL = 0;
let JS = 0; // per-object seed so two identical shapes don't wobble identically
function hj(a, b, c) {
  const h = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719 + BOIL * 17.17 + JS * 3.31) * 43758.5453;
  return (h - Math.floor(h)) * 2 - 1;
}

function wpath(pts, closed, amp) {
  amp = amp == null ? 1.4 : amp;
  const n = pts.length, segs = closed ? n : n - 1;
  ctx.beginPath();
  let first = true;
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const k = Math.max(1, Math.round(len / 20));
    for (let j = (i === 0 ? 0 : 1); j <= k; j++) {
      if (closed && i === segs - 1 && j === k) break;
      const t = j / k;
      const bx = a[0] + (b[0] - a[0]) * t, by = a[1] + (b[1] - a[1]) * t;
      const x = bx + hj(bx, by, 1) * amp, y = by + hj(bx, by, 2) * amp;
      if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
    }
  }
  if (closed) ctx.closePath();
}

function stroke(color, lw) {
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
}
function poly(pts, fill, strokeCol = INK, lw = 3, amp) {
  wpath(pts, true, amp);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (strokeCol) stroke(strokeCol, lw);
}
function rect(x, y, w, h, fill, strokeCol = INK, lw = 3, amp) {
  poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill, strokeCol, lw, amp);
}
function ell(cx, cy, rx, ry, fill, strokeCol = INK, lw = 3) {
  const n = Math.max(10, Math.round((rx + ry) / 2.5));
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 1 + hj(cx + i, cy, 3) * 0.035;
    pts.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]);
  }
  poly(pts, fill, strokeCol, lw, 0.5);
}
function line(x1, y1, x2, y2, color = INK, lw = 3) {
  wpath([[x1, y1], [x2, y2]], false); stroke(color, lw);
}
function pline(pts, color = INK, lw = 3) { wpath(pts, false); stroke(color, lw); }
function limb(x1, y1, x2, y2, color, w) {
  line(x1, y1, x2, y2, INK, w + 4);
  line(x1, y1, x2, y2, color, w);
}

function setFont(size, font = FONT_UI, weight = '') { ctx.font = `${weight} ${size}px ${font}`; }
function txt(s, x, y, size = 16, color = INK, align = 'left', font = FONT_UI, weight = '') {
  setFont(size, font, weight);
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}
function otxt(s, x, y, size, fill = '#fff', outline = INK, align = 'center', weight = 'bold') {
  setFont(size, FONT_UI, weight);
  ctx.textAlign = align; ctx.lineJoin = 'round';
  ctx.strokeStyle = outline; ctx.lineWidth = size * 0.28; ctx.strokeText(s, x, y);
  ctx.fillStyle = fill; ctx.fillText(s, x, y);
}
function wrap(s, maxW, size, font = FONT_UI, weight = '') {
  setFont(size, font, weight);
  const out = [];
  for (const para of String(s).split('\n')) {
    if (para === '') { out.push(''); continue; }
    let cur = '';
    for (const w of para.split(' ')) {
      const test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && cur) { out.push(cur); cur = w; }
      else cur = test;
    }
    out.push(cur);
  }
  return out;
}

// --- buttons & input ---------------------------------------------------------
let btns = [];
const pointer = { x: -1, y: -1 };
function inBox(b, x, y) { return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }
function button(x, y, w, h, label, fn, o = {}) {
  const hov = !o.disabled && inBox({ x, y, w, h }, pointer.x, pointer.y);
  const dark = !!o.dark;
  rect(x + 3, y + 4, w, h, 'rgba(0,0,0,0.2)', null);
  const fill = dark ? (o.disabled ? '#2a2724' : hov ? '#5a4a2a' : '#34302b') : (o.disabled ? '#d6d0c3' : (hov ? '#fff2a8' : (o.fill || '#fbf8f0')));
  rect(x, y, w, h, fill, dark ? '#bdb29a' : INK, dark ? 1.8 : 2.5);
  const size = o.size || 15;
  const lines = wrap(label, w - 16, size, FONT_UI, o.bold ? 'bold' : '');
  const lh = size * 1.15;
  const ty = y + h / 2 - (lines.length - 1) * lh / 2 + size * 0.36;
  const col = dark ? (o.disabled ? '#6f685c' : '#f1e6c8') : (o.disabled ? '#8a857a' : INK);
  lines.forEach((l, i) => txt(l, x + w / 2, ty + i * lh, size, col, 'center', FONT_UI, o.bold ? 'bold' : ''));
  btns.push({ x, y, w, h, fn, disabled: o.disabled, silent: o.silent });
}
function toLogical(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) / SCALE, y: (e.clientY - r.top) / SCALE };
}
// drag (for scrolling feeds): onDrag(dy) gets called while a pointer is held down
const drag = { down: false, y: 0, moved: 0 };
cv.addEventListener('pointermove', e => {
  const p = toLogical(e); pointer.x = p.x; pointer.y = p.y;
  if (drag.down) {
    const dy = p.y - drag.y; drag.y = p.y; drag.moved += Math.abs(dy);
    if (typeof onDrag === 'function') onDrag(dy);
  }
});
window.addEventListener('pointerup', () => { drag.down = false; });
// audio unlock: try on every kind of gesture (mobile needs touchend/click)
['pointerup', 'touchend', 'click', 'keydown'].forEach(ev => window.addEventListener(ev, () => {
  if (typeof SND !== 'undefined' && !SND.running) SND.start();
}, { passive: true }));
cv.addEventListener('wheel', e => { e.preventDefault(); if (typeof onDrag === 'function') onDrag(-e.deltaY * 0.6); }, { passive: false });
cv.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (typeof SND !== 'undefined') SND.start();
  const p = toLogical(e);
  pointer.x = p.x; pointer.y = p.y;
  drag.down = true; drag.y = p.y; drag.moved = 0;
  for (let i = btns.length - 1; i >= 0; i--) {
    const b = btns[i];
    if (inBox(b, p.x, p.y)) {
      if (!b.disabled && b.fn) { if (typeof SND !== 'undefined' && !b.silent) SND.sfx('click'); b.fn(); }
      return;
    }
  }
  if (typeof onWorldClick === 'function') onWorldClick(p.x, p.y);
});

// --- film grain ---------------------------------------------------------------
const grainCanvas = document.createElement('canvas');
grainCanvas.width = grainCanvas.height = 180;
(function () {
  const g = grainCanvas.getContext('2d');
  const img = g.createImageData(180, 180);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = Math.random() < 0.55 ? 255 : 0;
  }
  g.putImageData(img, 0, 0);
})();
let grainPattern = null;
function drawGrain() {
  if (!grainPattern) grainPattern = ctx.createPattern(grainCanvas, 'repeat');
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.translate(-((BOIL * 37) % 180), -((BOIL * 53) % 180));
  ctx.fillStyle = grainPattern;
  ctx.fillRect(0, 0, W + 360, H + 360);
  ctx.restore();
}

// --- utils ----------------------------------------------------------------------
const rand = Math.random;
function rint(a, b) { return a + Math.floor(rand() * (b - a + 1)); }
function pick(a) { return a[Math.floor(rand() * a.length)]; }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function pickN(a, n) { return shuffle(a.slice()).slice(0, n); }
function chance(p) { return rand() < p; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function fmtTime(m) {
  m = Math.floor(m) % (24 * 60);
  const h = Math.floor(m / 60), mm = m % 60;
  return String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}
