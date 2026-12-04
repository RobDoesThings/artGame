'use strict';
// ---------------------------------------------------------------------------
// Minis: full-screen activities layered over the world.
//   ducks    – "Ducks In A Row", a shooting gallery of corporate ducks
//   holiday  – WanderLess.travel, browse real holiday photos you can't afford
//   scroll   – FEEDR, an endless doomscroll feed
// While a mini is open the real-time clock is paused; minis spend game time
// themselves (per post scrolled, per page viewed, per round played).
// ---------------------------------------------------------------------------

function openMini(type, o = {}) {
  selected = null;
  if (type === 'ducks') G.mini = { type, t: 0, dur: 25, score: 0, ducks: [], spawn: 0, shots: 0, hits: 0, pops: [], over: false, where: o.where || G.scene };
  if (type === 'holiday') { loadHolidayImages(); G.mini = { type, i: Math.floor(Math.random() * HOLIDAYS.length), views: 0, wish: G.wishlist || 0 }; holidayView(); }
  if (type === 'scroll') G.mini = { type, off: 0, vel: 0, cards: [], seen: 0, h: 0 };
}
function closeMini() { G.mini = null; }

function updateMini(dt) {
  const m = G.mini;
  if (m.type === 'ducks') updateDucks(m, dt);
  if (m.type === 'scroll') updateScroll(m, dt);
}
function drawMini() {
  const m = G.mini;
  if (m.type === 'ducks') drawDucks(m);
  if (m.type === 'holiday') drawHoliday(m);
  if (m.type === 'scroll') drawScroll(m);
}
function miniClick(x, y) {
  const m = G.mini;
  if (m.type === 'ducks') duckShot(m, x, y);
}
function onDrag(dy) {
  if (!G || !G.mini || queue.length || G.mini.type !== 'scroll') return;
  G.mini.off = Math.max(0, G.mini.off - dy);
  G.mini.vel = -dy * 30;
}

// ============================================================================ DUCKS
const DUCK_KINDS = {
  duck: { pts: 1, speed: [130, 210], body: '#8a7a5c', head: '#2f6b4a', label: null },
  manager: { pts: 3, speed: [200, 300], body: '#7a7f8c', head: '#2f6b4a', tie: '#b0413e', label: 'middle mgmt' },
  gold: { pts: 10, speed: [320, 420], body: '#e3b23c', head: '#e3b23c', label: 'bonus' },
  greg: { pts: -5, speed: [110, 160], body: '#565b67', head: '#e2b99a', tie: '#b0413e', label: 'Greg?' },
};
function spawnDuck(m) {
  const r = Math.random();
  const kind = r < 0.06 ? 'gold' : r < 0.32 ? 'manager' : r < 0.42 ? 'greg' : 'duck';
  const k = DUCK_KINDS[kind], dir = Math.random() < 0.5 ? 1 : -1;
  m.ducks.push({ kind, dir, x: dir > 0 ? -40 : W + 40, y: rint(130, 360), vx: dir * rint(...k.speed), ph: Math.random() * 6, dead: false, vy: 0 });
}
function updateDucks(m, dt) {
  if (m.over) return;
  m.t += dt;
  m.spawn -= dt;
  if (m.spawn <= 0) { spawnDuck(m); m.spawn = Math.max(0.35, 0.9 - m.t * 0.02); }
  for (const d of m.ducks) {
    d.ph += dt * 12;
    if (d.dead) { d.vy += 900 * dt; d.y += d.vy * dt; }
    else { d.x += d.vx * dt; d.y += Math.sin(d.ph * 0.3) * 40 * dt; }
  }
  m.ducks = m.ducks.filter(d => d.x > -80 && d.x < W + 80 && d.y < 520);
  m.pops = m.pops.filter(p => (p.t += dt) < 1);
  if (m.t >= m.dur) finishDucks(m);
}
function duckShot(m, x, y) {
  if (m.over || y < 70) return;
  m.shots++;
  SND.sfx('gun');
  for (let i = m.ducks.length - 1; i >= 0; i--) {
    const d = m.ducks[i];
    if (!d.dead && Math.hypot(d.x - x, d.y - y) < 38) {
      d.dead = true; d.vy = -120; m.hits++;
      const pts = DUCK_KINDS[d.kind].pts;
      m.score += pts;
      m.pops.push({ x: d.x, y: d.y, t: 0, text: d.kind === 'greg' ? '-5 (that was Greg)' : `+${pts}` });
      SND.sfx('quack');
      return;
    }
  }
}
function finishDucks(m) {
  m.over = true;
  G.duckBest = Math.max(G.duckBest || 0, m.score);
  try { localStorage.setItem('pmle_ducks', String(Math.max(+localStorage.getItem('pmle_ducks') || 0, m.score))); } catch (e) { }
}
function leaveDucks(m) {
  closeMini();
  advanceTime(15);
  const relief = clamp(Math.round(m.score * 0.6), 2, 15);
  fx({ stress: -relief, energy: -2 });
  if (m.where === 'desk' && isWorkHours() && chance(0.4)) {
    fx({ vis: -3, stress: 5 });
    ask('Greg', 'Greg has been standing behind you for some time. "are we... shooting ducks?" you say it\'s a "team-building prototype". he says "love that. put it in a deck."', [
      { label: 'put it in a deck', fn: () => { addTask(); say('you now own "Gamify Q3 With Ducks". it\'s the most exciting task you\'ve ever had.'); } },
    ], { portrait: 'Greg' });
  } else say(`ducks in a row: ${m.score} points, ${m.hits}/${m.shots} shots. the ducks are in a row now. nothing else is.`);
}
function drawDuck(d) {
  const k = DUCK_KINDS[d.kind];
  const prev = JS; JS = d.ph;
  ctx.save(); ctx.translate(d.x, d.y); ctx.scale(d.dir, d.dead ? -1 : 1);
  const flap = Math.sin(d.ph) * 14;
  ell(0, 0, 26, 15, k.body, INK, 2.5);
  poly([[-6, -4], [12, -4], [4, -16 - flap]], shade(k.body), INK, 2); // wing
  if (d.kind === 'greg') {
    ell(24, -18, 12, 13, k.head, INK, 2.5);
    ell(28, -20, 1.6, 1.6, INK, null);
    line(22, -12, 30, -12, INK, 1.5);
  } else {
    ell(24, -16, 11, 10, k.head, INK, 2.5);
    poly([[33, -17], [46, -14], [33, -11]], '#e39b3c', INK, 2);
    ell(27, -19, 1.8, 1.8, INK, null);
  }
  if (k.tie) poly([[18, -6], [24, -6], [22, 10], [20, 10]], k.tie, INK, 1.5);
  ctx.restore();
  if (k.label && !d.dead) txt(k.label, d.x, d.y + 32, 11, INK, 'center', FONT_HAND);
  JS = prev;
}
function shade(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) * 0.75, g = ((n >> 8) & 255) * 0.75, b = (n & 255) * 0.75;
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
function drawDucks(m) {
  rect(-5, 66, W + 10, 540, '#bcd3dc', null);
  // distant office towers, because even the pond can see the office
  for (let i = 0; i < 8; i++) rect(40 + i * 120, 250 - (i * 37) % 90, 70, 200, '#9aa7ad', 'rgba(0,0,0,0.3)', 2);
  rect(-5, 380, W + 10, 120, '#5f8a9a', INK, 3);
  for (let i = 0; i < 10; i++) line(i * 100 + (performance.now() / 30) % 100, 410 + (i % 3) * 20, i * 100 + 40 + (performance.now() / 30) % 100, 410 + (i % 3) * 20, 'rgba(255,255,255,0.5)', 2);
  for (let x = 0; x < W; x += 26) { line(x, 500, x + 6, 430 - (x * 7) % 40, '#5c7a3a', 4); ell(x + 6, 425 - (x * 7) % 40, 4, 10, '#7a5a3d', INK, 1.5); }
  m.ducks.forEach(drawDuck);
  m.pops.forEach(p => { ctx.save(); ctx.globalAlpha = 1 - p.t; otxt(p.text, p.x, p.y - 30 - p.t * 40, 20, p.text.startsWith('-') ? '#f2a28f' : '#fff2a8'); ctx.restore(); });
  // header
  rect(-5, 66, W + 10, 44, '#2b2926', null);
  txt('DUCKS IN A ROW', 20, 96, 22, '#fff2a8', 'left', FONT_UI, 'bold');
  txt(`score ${m.score}   ·   time ${Math.max(0, Math.ceil(m.dur - m.t))}s   ·   best ${Math.max(G.duckBest || 0, +localStorage.getItem('pmle_ducks') || 0)}`, W - 20, 96, 16, '#f4f1ea', 'right', FONT_UI, 'bold');
  if (!m.over) {
    // crosshair
    const px = pointer.x, py = pointer.y;
    if (py > 110) { ell(px, py, 18, 18, null, '#c8553d', 2.5); line(px - 26, py, px + 26, py, '#c8553d', 2); line(px, py - 26, px, py + 26, '#c8553d', 2); }
    txt('tap the ducks. ties are worth more. don\'t shoot Greg.', W / 2, 585, 14, INK, 'center', FONT_HAND);
    btns.push({ x: 0, y: 110, w: W, h: 490, fn: () => duckShot(m, pointer.x, pointer.y), silent: true });
  } else {
    rect(260, 180, 440, 230, '#f4f1ea', INK, 3);
    otxt('TIME\'S UP', W / 2, 235, 34, '#fff2a8');
    txt(`${m.score} points · ${m.hits} hits from ${m.shots} shots`, W / 2, 280, 18, INK, 'center', FONT_UI, 'bold');
    txt(m.score >= 30 ? 'you are a natural leader of ducks.' : m.score > 10 ? 'solid. "meets expectations".' : 'the ducks remain unaligned.', W / 2, 310, 16, INK, 'center', FONT_HAND);
    button(370, 335, 220, 50, 'back to reality (15m)', () => leaveDucks(m), { bold: true });
  }
}

// ============================================================================ HOLIDAYS
let HOLI_IMGS = null;
function loadHolidayImages() {
  if (HOLI_IMGS) return;
  HOLI_IMGS = HOLIDAYS.map(h => { const im = new Image(); im.src = 'assets/holidays/' + h.file; return im; });
}
function holidayView() {
  const m = G.mini;
  m.views++;
  advanceTime(3);
  if (m.views <= 3) fx({ stress: -2 }); else if (m.views % 2 === 0) fx({ stress: 2 });
}
function drawHoliday(m) {
  const h = HOLIDAYS[m.i], im = HOLI_IMGS[m.i];
  ctx.fillStyle = 'rgba(20,18,16,0.55)'; ctx.fillRect(0, 70, W, 530);
  rect(30, 78, 900, 514, '#fbfaf7', INK, 3);
  rect(30, 78, 900, 30, '#d9d5cc', INK, 3);
  ['#c8553d', '#e3b23c', '#7fb069'].forEach((c, i) => ell(48 + i * 18, 93, 5, 5, c, INK, 1.5));
  rect(120, 84, 520, 18, '#fff', INK, 1.5);
  txt('https://wanderless.travel/escape?you=deserve_this&budget=no', 128, 98, 11, '#555', 'left');
  txt('WanderLess', 50, 140, 26, '#1e5f74', 'left', FONT_UI, 'bold');
  setFont(26, FONT_UI, 'bold');
  txt('.travel — because you deserve it (you can\'t afford it)', 50 + ctx.measureText('WanderLess').width + 4, 140, 14, '#1e5f74', 'left', FONT_UI);
  // the photo: the only real-looking thing in your life
  const px = 50, py = 156, pw = 560, ph = 350;
  ctx.fillStyle = '#ddd'; ctx.fillRect(px, py, pw, ph);
  if (im && im.complete && im.naturalWidth) {
    const s = Math.max(pw / im.naturalWidth, ph / im.naturalHeight);
    const sw = pw / s, sh = ph / s;
    ctx.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, px, py, pw, ph);
  } else txt('loading paradise…', px + pw / 2, py + ph / 2, 18, '#777', 'center');
  rect(px, py, pw, ph, null, INK, 3);
  txt(`photo: ${h.credit} · ${h.license} · Wikimedia Commons`, px, py + ph + 16, 10, '#777', 'left');
  // info
  const ix = 636;
  wrap(h.place, 270, 24, FONT_UI, 'bold').forEach((l, i) => txt(l, ix, 180 + i * 28, 24, INK, 'left', FONT_UI, 'bold'));
  wrap(h.blurb, 270, 14).forEach((l, i) => txt(l, ix, 250 + i * 19, 14, '#444'));
  txt(`$${h.price.toLocaleString()}`, ix, 372, 34, '#b0413e', 'left', FONT_UI, 'bold');
  txt(`per person · ${h.nights} nights`, ix, 394, 13, '#444');
  txt(`your balance: $${G.money.toFixed(2)}`, ix, 420, 13, '#444', 'left', FONT_UI, 'bold');
  txt('your leave: 2.5 days (pending since March)', ix, 438, 13, '#444');
  txt(`${rint(3, 9)} people are looking at this right now. they're also at work.`, ix, 456, 11, '#b0413e', 'left', FONT_HAND);
  button(ix, 470, 130, 42, 'book now', () => bookHoliday(h), { bold: true, fill: '#fff2a8' });
  button(ix + 140, 470, 130, 42, `wishlist (${G.wishlist || 0})`, () => { G.wishlist = (G.wishlist || 0) + 1; say(`added. your wishlist now has ${G.wishlist} places you will never go.`); });
  button(50, 534, 140, 44, '◀ previous', () => { m.i = (m.i + HOLIDAYS.length - 1) % HOLIDAYS.length; holidayView(); });
  button(200, 534, 140, 44, 'next ▶', () => { m.i = (m.i + 1) % HOLIDAYS.length; holidayView(); });
  button(730, 534, 180, 44, 'close the tab', () => { closeMini(); say(m.views > 4 ? 'you close the tab. you can still see the water when you blink.' : 'you close the tab. back to the beige.'); });
  txt(`browsing: ${m.views * 3} min`, 470, 562, 13, '#777', 'center', FONT_HAND);
}
function bookHoliday(h) {
  if (G.money < h.price) {
    ask('WanderLess.travel', `payment declined. your card has made a small sad noise. you need $${(h.price - G.money).toLocaleString(undefined, { maximumFractionDigits: 2 })} more. that's about ${Math.ceil((h.price - G.money) / 600)} more weeks of not eating.`, [
      { label: 'close', fn: () => fx({ stress: 4 }) },
      { label: 'set up 12 interest-free payments', fn: () => { fx({ stress: 9 }); say('"interest-free" until you miss one. you will miss one. you close the tab before it can happen.'); } },
    ]);
  } else {
    ask('Leave Request', `you request ${h.nights} days of leave. auto-reply from Greg: "love this for you!! unfortunately not during Q4. or Q1. let\'s revisit post-reorg 🙂"`, [
      { label: 'cry quietly', fn: () => fx({ stress: 6 }) },
    ], { portrait: 'Greg' });
  }
}

// ============================================================================ DOOMSCROLL
const FEED = [
  { k: 'news', who: 'NEWS', pic: 'chart', s: 3, t: 'BREAKING: AI now writes 90% of breaking news. this headline was written by AI. it is confident.' },
  { k: 'news', who: 'NEWS', pic: 'house', s: 4, t: 'average rent now exceeds average income. experts recommend "just having rich parents".' },
  { k: 'news', who: 'NEWS', pic: 'chart', s: 3, t: 'study: office workers spend 31 hours a week in meetings about productivity.' },
  { k: 'news', who: 'NEWS', pic: 'sunset', s: 4, t: 'scientists confirm the ocean is now "just fully warm". beach bookings up 40%.' },
  { k: 'news', who: 'NEWS', pic: 'chart', s: 4, t: 'CEO who laid off 4,000 staff receives bonus for "cost leadership".' },
  { k: 'news', who: 'NEWS', pic: null, s: 3, t: 'four-day work week trial declared a huge success. trial cancelled.' },
  { k: 'news', who: 'NEWS', pic: 'rocket', s: 3, t: 'billionaire launches himself into space again. comes back again.' },
  { k: 'news', who: 'NEWS', pic: 'robot', s: 4, t: 'OfficeBrain™ maker announces record profits, thanks "our 12 remaining humans".' },
  { k: 'friend', who: 'Jess', pic: 'ring', s: 2, t: 'WE\'RE ENGAGED 💍 (in Santorini) (he proposed on a boat) (the boat had a boat)' },
  { k: 'friend', who: 'old flatmate', pic: 'house', s: 3, t: 'so proud to finally own our first home 🏡 (his parents bought it)' },
  { k: 'friend', who: 'someone from school', pic: null, s: 2, t: 'thrilled to announce I\'m leaving corporate to "follow my passion". the passion is crypto.' },
  { k: 'friend', who: 'cousin', pic: 'sunset', s: 2, t: 'bali day 9 🌴 not checking emails lol' },
  { k: 'ad', who: 'Sponsored', pic: 'sunset', s: 1, t: 'you looked at holidays once. here are 40 more holidays. you have $' },
  { k: 'ad', who: 'Sponsored', pic: null, s: 0, t: 'MOUSE JIGGLER PRO™ — be "active" forever. as seen in your manager\'s nightmares.' },
  { k: 'ad', who: 'Sponsored', pic: 'robot', s: 2, t: 'OfficeBrain™ Premium: replace yourself before someone else does.' },
  { k: 'ad', who: 'Sponsored', pic: null, s: 1, t: 'therapy, but it\'s an app. also it\'s AI. also it\'s $49/month. feel better?' },
  { k: 'rage', who: 'thought leader', pic: null, s: 5, t: 'unpopular opinion: young people should be GRATEFUL to have a job. (posted from a yacht)' },
  { k: 'rage', who: 'LinkedUp', pic: 'chart', s: 4, t: 'I only hire people who answer emails at 2am. here\'s why that makes me a visionary 🧵1/94' },
  { k: 'rage', who: 'Brad', pic: 'rocket', s: 5, t: 'proud of what I built this quarter 🚀 (it\'s your spreadsheet. it\'s literally your spreadsheet.)' },
  { k: 'cute', who: 'goodboys', pic: 'dog', s: -5, t: 'a dog in a tiny raincoat refuses to go outside. legend.' },
  { k: 'cute', who: 'pond facts', pic: 'duck', s: -4, t: 'a duck walks in a perfectly straight line for 40 seconds. the duck has its life together.' },
  { k: 'cute', who: 'goodboys', pic: 'dog', s: -4, t: 'this dog has never sent a follow-up email. be like this dog.' },
];
const PIC_SKY = { sunset: ['#e39b5c', '#c95b6b'], dog: ['#bcd3dc', '#9fb069'], duck: ['#bcd3dc', '#5f8a9a'], chart: ['#f4f4ee', '#f4f4ee'], house: ['#bcd3dc', '#9fb069'], ring: ['#3a7ca5', '#f2d2a0'], robot: ['#2c3e50', '#46658c'], rocket: ['#1d2233', '#2b3550'] };

function makeCard(m) {
  const n = m.cards.length;
  let c;
  if (n > 0 && n % 12 === 11) c = { k: 'nag', who: 'FEEDR', pic: null, s: 1, t: `you\'ve been scrolling for ${m.seen} minutes. want to take a break? (we hope not)` };
  else c = Object.assign({}, pick(FEED));
  if (c.t.endsWith('$')) c.t += G.money.toFixed(2) + '.';
  c.likes = rint(3, 99) + (chance(0.3) ? 'k' : '');
  const lines = wrap(c.t, 268, 14);
  c.lines = lines;
  c.h = 56 + lines.length * 18 + (c.pic ? 130 : 0) + 30;
  c.y = m.h;
  m.h += c.h + 12;
  m.cards.push(c);
}
function updateScroll(m, dt) {
  if (Math.abs(m.vel) > 5 && !drag.down) { m.off = Math.max(0, m.off + m.vel * dt); m.vel *= Math.pow(0.04, dt); }
  while (m.h < m.off + 900) makeCard(m);
  // every card scrolled past costs a minute of your life
  while (m.seen < m.cards.length && m.cards[m.seen].y + m.cards[m.seen].h < m.off + 40) {
    const c = m.cards[m.seen];
    m.seen++;
    advanceTime(1);
    fx({ stress: c.s, energy: -0.5 });
    if (c.k === 'cute') SND.sfx('ping');
    if (m.seen % 10 === 0 && isWorkHours() && !isLunch() && chance(0.3)) bossCall();
    if (queue.length) break;
  }
}
function drawPic(kind, x, y, w, h) {
  const [a, b] = PIC_SKY[kind] || ['#ccc', '#aaa'];
  rect(x, y, w, h * 0.6, a, null); rect(x, y + h * 0.6, w, h * 0.4, b, null);
  switch (kind) {
    case 'sunset': ell(x + w / 2, y + h * 0.6, 30, 30, '#f2d27a', null); for (let i = 0; i < 4; i++) line(x + 30, y + h * 0.7 + i * 10, x + w - 30, y + h * 0.7 + i * 10, 'rgba(255,255,255,0.4)', 2); break;
    case 'dog': ell(x + w / 2, y + h * 0.62, 44, 26, '#c98a3e', INK, 2.5); ell(x + w / 2 + 40, y + h * 0.42, 20, 18, '#c98a3e', INK, 2.5); rect(x + w / 2 - 30, y + h * 0.45, 70, 34, '#e3b23c', INK, 2); ell(x + w / 2 + 46, y + h * 0.4, 2, 2, INK, null); break;
    case 'duck': drawDuck({ kind: 'duck', x: x + w / 2, y: y + h * 0.6, dir: 1, ph: BOIL, dead: false }); break;
    case 'chart': pline([[x + 20, y + 20], [x + 80, y + 50], [x + 140, y + 40], [x + 200, y + 95], [x + w - 20, y + h - 15]], '#c8553d', 4); line(x + 15, y + h - 10, x + w - 10, y + h - 10, INK, 2); line(x + 15, y + 10, x + 15, y + h - 10, INK, 2); break;
    case 'house': poly([[x + w / 2 - 50, y + h * 0.5], [x + w / 2, y + 20], [x + w / 2 + 50, y + h * 0.5]], '#b0413e', INK, 2.5); rect(x + w / 2 - 42, y + h * 0.5, 84, 46, '#e8dcc0', INK, 2.5); txt('$2.1M', x + w / 2, y + h * 0.5 + 30, 14, INK, 'center', FONT_UI, 'bold'); break;
    case 'ring': ell(x + w / 2, y + h * 0.55, 26, 26, null, '#e3b23c', 6); poly([[x + w / 2 - 10, y + h * 0.3], [x + w / 2 + 10, y + h * 0.3], [x + w / 2, y + h * 0.18]], '#bfe0f0', INK, 2); break;
    case 'robot': rect(x + w / 2 - 30, y + 20, 60, 50, '#9aa7ad', INK, 2.5); ell(x + w / 2 - 12, y + 42, 6, 6, '#e3b23c', null); ell(x + w / 2 + 12, y + 42, 6, 6, '#e3b23c', null); rect(x + w / 2 - 40, y + 74, 80, 40, '#7a7f8c', INK, 2.5); break;
    case 'rocket': poly([[x + w / 2, y + 10], [x + w / 2 + 18, y + 60], [x + w / 2 + 18, y + 100], [x + w / 2 - 18, y + 100], [x + w / 2 - 18, y + 60]], '#f4f1ea', INK, 2.5); poly([[x + w / 2 - 12, y + 100], [x + w / 2 + 12, y + 100], [x + w / 2, y + 125]], '#e39b3c', null); break;
  }
  rect(x, y, w, h, null, INK, 2);
}
function drawScroll(m) {
  ctx.fillStyle = 'rgba(20,18,16,0.6)'; ctx.fillRect(0, 70, W, 530);
  const px = W / 2 - 170, py = 76, pw = 340, ph = 520;
  rect(px - 10, py - 4, pw + 20, ph + 8, '#1c1b1a', INK, 3);
  rect(px, py + 8, pw, ph - 16, '#f6f4ef', null);
  txt('FEEDR', px + 14, py + 34, 20, '#c8553d', 'left', FONT_UI, 'bold');
  txt(`${m.seen} min · 🔋14%`, px + pw - 14, py + 34, 13, '#555', 'right', FONT_UI, 'bold');
  line(px, py + 46, px + pw, py + 46, INK, 2);
  ctx.save(); ctx.beginPath(); ctx.rect(px, py + 48, pw, ph - 118); ctx.clip();
  for (const c of m.cards) {
    const y = py + 56 + c.y - m.off;
    if (y > py + ph || y + c.h < py) continue;
    const cx = px + 12, cw = pw - 24;
    rect(cx, y, cw, c.h, c.k === 'nag' ? '#fff2a8' : c.k === 'ad' ? '#eef4f7' : '#fff', INK, 2);
    ell(cx + 22, y + 22, 13, 13, { news: '#2c3e50', friend: '#d97b8a', ad: '#3e6e9a', rage: '#c8553d', cute: '#7fb069', nag: '#e3b23c' }[c.k], INK, 2);
    txt(c.who, cx + 42, y + 27, 14, INK, 'left', FONT_UI, 'bold');
    c.lines.forEach((l, i) => txt(l, cx + 12, y + 56 + i * 18, 14, INK));
    let yy = y + 50 + c.lines.length * 18;
    if (c.pic) { drawPic(c.pic, cx + 12, yy, cw - 24, 120); yy += 130; }
    txt(`♥ ${c.likes}   ↻ share   💬 ${c.t.length % 97}`, cx + 12, yy + 20, 12, '#777');
  }
  ctx.restore();
  // swipe surface
  btns.push({ x: px, y: py + 48, w: pw, h: ph - 118, fn: null, silent: true });
  button(px + 10, py + ph - 64, 150, 48, 'scroll ↓', () => { m.vel = 900; }, { bold: true });
  button(px + 170, py + ph - 64, 160, 48, 'put the phone down', () => {
    closeMini();
    say(m.seen >= 30 ? `you scrolled for ${m.seen} minutes. you can't remember a single thing you saw. you feel worse in a way you can't describe.` : m.seen > 0 ? `you scrolled for ${m.seen} minutes. the feed will still be there. it's always there.` : 'you put the phone down. a rare victory.');
  });
  txt('drag, swipe or mouse-wheel to scroll', W / 2, 590, 12, '#bbb', 'center', FONT_HAND);
}
