'use strict';
// ---------------------------------------------------------------------------
// Game: state, the clock, your body, work, meetings, power grabs, rendering.
// ---------------------------------------------------------------------------
const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
const DAYTYPE = ['office', 'wfh', 'office', 'office', 'wfh', 'weekend', 'weekend'];
const PAY_RATE = 31.5; // dollars per logged hour
const OFFICE_SCENES = ['lobby', 'elevator', 'desk', 'big', 'small', 'cafeteria', 'toilets'];
const STATK = ['hunger', 'energy', 'stress', 'pee', 'poop'];
const BAR = {
  hunger: { label: 'HUNGER', col: '#d19a4a' },
  energy: { label: 'ENERGY', col: '#7fb069' },
  stress: { label: 'STRESS', col: '#c8553d' },
  pee:    { label: 'PEE',    col: '#e3c84d' },
  poop:   { label: 'POOP',   col: '#8b5e3c' },
};
const ROOMNAME = { big: 'Big Meeting Room', small: 'Focus Pod' };
const SEC_PER_MIN = 0.6; // real seconds per in-game minute

let G = null;
let player = { x: 200, tx: 200, dir: 1, walk: 0, onArrive: null };
let selected = null;
let caption = null;
let floaters = [];
let queue = [];
let acc = 0;

function newGame() {
  G = {
    mode: 'title', day: 0, time: 7 * 60, scene: 'home',
    s: { hunger: 25, energy: 70, stress: 15, pee: 30, poop: 20 },
    money: 60, fridge: 3, vis: 5, done: 0, manual: 0, ai: 0, aiMess: 0, stolen: 0,
    accidents: 0, breakdowns: 0, tasks: [], usedTasks: [], meetings: [], wet: false,
    flags: {}, today: {}, warned: {}, bradHostile: false, jiggler: false, lotto: false,
    lastEvent: 0, inMeeting: null, elevFrom: 'lobby', reviewed: false,
    weekMins: 0, overtime: 0, lateMins: 0, lastWork: 0, lastBoss: 0, mini: null, wishlist: 0,
    pay: null, verdict: null, duckBest: 0,
    rel: {}, met: {}, hrWarn: 0, rogue: 0, talk: null, ended: null,
  };
  HEADS = {};
}

// --- helpers ------------------------------------------------------------------
function isOfficeDay() { return DAYTYPE[G.day] === 'office'; }
function isWeekend() { return DAYTYPE[G.day] === 'weekend'; }
function isWorkHours() { return !isWeekend() && G.time >= 9 * 60 && G.time < 17 * 60; }
function isLunch() { return G.time >= 12 * 60 && G.time < 13 * 60; }
function atWork() {
  if (isWeekend()) return false;
  if (isOfficeDay()) return !!G.today.clockedIn && OFFICE_SCENES.includes(G.scene);
  return !!G.today.loggedIn && (G.scene === 'home' || !!G.inMeeting);
}
function clockStatus() {
  if (isWeekend()) return 'NO WORK (IN THEORY)';
  if (G.time < 9 * 60) return 'BEFORE WORK';
  if (G.time >= 17 * 60) return atWork() ? 'UNPAID OVERTIME' : 'OFF THE CLOCK';
  if (isLunch()) return 'LUNCH BREAK';
  return atWork() ? 'ON THE CLOCK' : 'NOT AT WORK (!)';
}
function markWork() { G.lastWork = G.time; }
function clockIn() {
  if (G.today.clockedIn || isWeekend()) return;
  G.today.clockedIn = true;
  if (G.time > 9 * 60 + 5 && G.time < 17 * 60 && !G.today.lateCounted) { G.today.lateCounted = true; G.lateMins += G.time - 9 * 60; }
  markWork();
}
function openTasks() { return G.tasks; }
function aiPct() { const tot = G.ai + G.manual; return tot ? Math.round(100 * G.ai / tot) : 0; }
function sceneName() { return SCENES[G.scene].name; }
function currentMeetingIn(room) { return G.inMeeting && G.inMeeting.room === room && !G.inMeeting.call ? G.inMeeting : null; }

function say(text) { if (text) caption = { text, t: performance.now() }; }
function ask(title, text, options, o = {}) {
  const m = { title, text, options, portrait: o.portrait };
  SND.sfx(/incoming call/i.test(title) ? 'ring' : /Uh oh|Oh no/.test(title) ? 'fart' : 'ping');
  if (o.first) queue.unshift(m); else queue.push(m);
}
function fx(e) {
  for (const k in e) {
    const v = e[k];
    if (STATK.includes(k)) {
      G.s[k] = clamp(G.s[k] + v, 0, 100);
      if (Math.abs(v) >= 1) floaters.push({ k, v, t: performance.now() });
    } else if (k === 'money') G.money = Math.round((G.money + v) * 100) / 100;
    else G[k] = (G[k] || 0) + v;
  }
  checkThresholds();
}
function act(mins, eff, text, after) {
  advanceTime(mins);
  if (eff) fx(eff);
  say(text);
  if (after) after();
  selected = null;
}
function addTask() {
  let pool = TASK_NAMES.filter(n => !G.usedTasks.includes(n));
  if (!pool.length) { G.usedTasks = []; pool = TASK_NAMES.slice(); }
  const t = { name: pick(pool), effort: rint(1, 2), progress: 0 };
  G.usedTasks.push(t.name);
  G.tasks.push(t);
  return t;
}
function whereNote() {
  switch (G.scene) {
    case 'toilets': return ' you are on the toilet.';
    case 'dairy': return ' you are in the dairy. the dairy guy is watching.';
    case 'bus': return ' you are on the bus. everyone can hear.';
    case 'elevator': return ' you are in the elevator. the signal is one bar.';
    case 'cafeteria': return ' you are mid-bite.';
    case 'beach': return ' you are at the beach. there are seagulls. they are loud.';
    default: return '';
  }
}

// --- clock --------------------------------------------------------------------
function advanceTime(m) { for (let i = 0; i < m; i++) minuteTick(true); }

function minuteTick(passive) {
  G.time++;
  const s = G.s;
  s.hunger += 0.1; s.energy -= 0.075; s.pee += 0.13; s.poop += 0.05;
  let st = 0;
  if (isWorkHours() && !isLunch() && atWork()) G.weekMins++;
  if (!isWeekend() && G.time >= 17 * 60 && G.time < 22 * 60 && atWork() && isOfficeDay()) G.overtime++;
  if (isWorkHours()) st += 0.02 + 0.008 * G.tasks.length;
  if (G.scene === 'home' && !isWorkHours()) st -= 0.06;
  if (isWeekend()) st -= 0.03;
  if (G.day === 6 && G.time >= 16 * 60) st += 0.05; // the sunday scaries
  if (s.hunger > 70) st += 0.03;
  if (s.energy < 25) st += 0.03;
  if (G.wet) st += 0.08;
  if (s.pee > 80 || s.poop > 80) st += 0.04;
  s.stress += st;
  for (const k of STATK) s[k] = clamp(s[k], 0, 100);
  checkThresholds();
  checkSchedule();
  timeEvents();
  if (!passive) randomEvents();
}

function checkThresholds() {
  const s = G.s;
  if (s.pee >= 100) { s.pee = 0; accident('pee'); }
  if (s.poop >= 100) { s.poop = 0; s.pee = Math.max(0, s.pee - 30); accident('poop'); }
  if (s.hunger >= 100) { s.hunger = 80; faint(); }
  if (s.energy <= 0) { s.energy = 22; fallAsleep(); }
  if (s.stress >= 100) { s.stress = 55; breakdown(); }
  const WARN = {
    pee: 'you really need to pee. it\'s become your whole personality.',
    poop: 'something is happening in your lower intestine. it has a deadline.',
    hunger: 'you are very hungry. your stomach makes a noise in a quiet room.',
    stress: 'your eye is twitching. it has its own calendar now.',
  };
  for (const k in WARN) {
    if (s[k] >= 80 && !G.warned[k]) { G.warned[k] = true; say(WARN[k]); }
    if (s[k] < 60) G.warned[k] = false;
  }
  if (s.energy <= 15 && !G.warned.energy) { G.warned.energy = true; say('you are so tired you can hear colours.'); }
  if (s.energy > 30) G.warned.energy = false;
}

function accident(kind) {
  if (G.scene === 'home') {
    fx({ stress: 6 });
    say('you didn\'t make it to the bathroom. but you\'re at home. you change, and you never speak of it. not even to yourself.');
    return;
  }
  G.accidents++; G.wet = kind;
  G.s.stress = clamp(G.s.stress + 22, 0, 99);
  G.vis -= 4;
  const where = sceneName().toLowerCase();
  let text = kind === 'pee'
    ? `you have wet yourself in the ${where}. you stand very still. nobody says anything. everybody knows.`
    : `you have pooped yourself in the ${where}. time stops. somewhere, a printer jams in solidarity.`;
  if (G.scene === 'toilets') text = 'you made it to the toilets. you did not make it to the toilet. so close. so far.';
  if (G.inMeeting) text += ' you are in a meeting. you keep nodding.';
  text += ' (the hand dryer in the toilets can fix your trousers. nothing can fix the rest.)';
  ask(kind === 'pee' ? 'Uh oh.' : 'Oh no.', text, [
    { label: 'stand very still', fn: () => say('you stand very still for a while. it doesn\'t help, but it doesn\'t not help.') },
    { label: 'pretend you spilled a coffee', fn: () => {
      if (chance(0.5)) { fx({ stress: -8 }); say('"oh no, my coffee," you say. nobody believes you. but they let you have it. that\'s almost kindness.'); }
      else { fx({ vis: -2 }); say('"oh no, my coffee," you say. you are not holding a coffee. you have never held a coffee.'); }
    } },
  ], { first: true, portrait: 'you' });
}
function faint() {
  G.time += 25; G.vis -= 1;
  ask('...', `you see spots. you lie down on the floor of the ${sceneName().toLowerCase()} for 25 minutes. when you get up, someone has put a "wet floor" sign next to you. (eat something.)`,
    [{ label: 'get up', fn: () => { } }], { first: true });
}
function fallAsleep() {
  G.time += 40;
  if (isWorkHours()) G.vis -= 3;
  ask('zzz', `you fall asleep standing up in the ${sceneName().toLowerCase()}. you dream about a spreadsheet. it\'s a good spreadsheet. you wake up 40 minutes later with a keyboard imprint on your soul. (drink coffee. go to bed earlier. lol.)`,
    [{ label: 'wake up', fn: () => { } }], { first: true });
}
function breakdown() {
  G.breakdowns++;
  G.time += 35;
  ask('a small breakdown', 'you have a small, quiet breakdown. you find the nearest enclosed space and stare at a single tile for 35 minutes. then you get back to it, because that\'s the job.',
    [{ label: 'get back to it', fn: () => { } }], { first: true, portrait: Object.assign({}, CAST.you, { face: 'dead' }) });
}

// --- schedule & meetings ----------------------------------------------------------
function makeSchedule(d) {
  const pool = shuffle(MEETING_TITLES.slice());
  const hosts = ['Deborah', 'Greg', 'Brad'];
  const list = [
    { t: 9 * 60 + 30, title: 'Daily Standup (Seated)', host: 'Deborah', room: 'small', dur: 15 },
    { t: 10 * 60 + pick([30, 45]), title: pool[0], host: pick(hosts), room: 'big', dur: 45 },
    { t: 13 * 60 + pick([0, 30]), title: pool[1], host: pick(hosts), room: pick(['big', 'small']), dur: 30 },
    { t: 15 * 60 + pick([0, 30]), title: pool[2], host: pick(hosts), room: 'big', dur: pick([30, 60]) },
  ];
  if (d === 4) list.push({ t: 16 * 60 + 30, title: '1:1 Performance Chat', host: 'Greg', room: 'small', dur: 30, review: true });
  return list;
}
function nextMeeting() { return G.meetings.find(m => !m.state && !(m.t + m.dur <= G.time)); }

function checkSchedule() {
  for (const m of G.meetings) {
    if (m.state || m.review) continue;
    if (!m.reminded && G.time >= m.t - 5 && G.time < m.t) {
      m.reminded = true;
      say(`reminder: "${m.title}" in 5 minutes — ${isOfficeDay() ? ROOMNAME[m.room] : 'on Hudl'}.`);
    }
    if (G.time >= m.t) {
      if (G.inMeeting) { m.state = 'missed'; say(`you missed "${m.title}" because you were in "${G.inMeeting.title}". they were the same meeting.`); }
      else if (G.time >= m.t + m.dur) { m.state = 'missed'; G.vis -= 2; say(`you missed "${m.title}". it has been noted. not the meeting — your absence.`); }
      else { m.state = 'started'; meetingPrompt(m); }
    }
  }
}

function meetingPrompt(m) {
  if (!isOfficeDay()) {
    ask('Hudl — meeting starting', `"${m.title}" is starting. host: ${m.host}.${whereNote()}`, [
      { label: 'join (camera off)', fn: () => runMeeting(m, { call: true }) },
      { label: 'join (camera ON, be seen)', fn: () => { fx({ vis: 2, stress: 3 }); runMeeting(m, { call: true }); } },
      { label: '"my wifi is bad today"', fn: () => { m.state = 'missed'; fx({ vis: -3, stress: -2 }); say('you send "sorry, wifi is terrible today 😩". your wifi is fine. it\'s the only thing that is.'); } },
    ], { portrait: m.host });
  } else if (G.scene === m.room) {
    ask('Calendar', `"${m.title}" is starting. you\'re already in the room. that\'s commitment. or hiding.`, [
      { label: 'sit down', fn: () => runMeeting(m, {}) },
    ], { portrait: m.host });
  } else {
    const away = G.scene;
    ask('Calendar', `"${m.title}" has started in the ${ROOMNAME[m.room]}. ${m.host} is looking at the door.${whereNote()}`, [
      { label: 'walk over (arrive late)', fn: () => { advanceTime(3); goScene(m.room); fx({ vis: -1 }); runMeeting(m, { late: true }); } },
      { label: away === 'toilets' ? 'dial in from the toilet' : 'dial in from here', fn: () => runMeeting(m, { call: true, from: away }) },
      { label: 'skip it', fn: () => { m.state = 'missed'; fx({ vis: -4, stress: 3 }); say('you skip it. you will hear about it in a different meeting.'); } },
    ], { portrait: m.host });
  }
}

function meetingOptions(o) {
  const L = [
    { label: 'nod slowly', fn: () => { fx({ vis: 1 }); say('you nod slowly. it is a very good nod. people feel heard.'); } },
    { label: 'say "let\'s take this offline"', fn: () => { fx({ vis: 3, stress: 2 }); say('"let\'s take this offline," you say. everyone agrees. there is no offline. there never was.'); } },
    { label: 'say "could AI help here?"', fn: () => { fx({ vis: 4, ai: 1 }); say('you say "AI". the room changes. Greg writes something down. it counts as AI usage. you\'re an early adopter now.'); } },
    { label: 'actually answer the question', fn: () => {
      fx({ stress: 4 });
      if (chance(0.5)) { G.stolen++; say('you give a clear, correct answer. ten minutes later Brad says the same thing, louder. people clap for Brad.'); }
      else { fx({ vis: -1 }); say('you give a clear, correct answer. a long silence. someone says "interesting". it was not a compliment.'); }
    } },
    { label: 'zone out', fn: () => { fx({ stress: -5, vis: -1 }); say(pick(ZONE_LINES)); } },
    { label: 'volunteer to own it', fn: () => { const t = addTask(); fx({ vis: 5, stress: 5 }); say(`you volunteer. you now own "${t.name}". power is just more work in a nicer font.`); } },
    { label: 'check your phone under the table', fn: () => {
      if (chance(0.35)) { fx({ vis: -3, stress: 3 }); say('you get caught. the host says "are we keeping you?" you are being kept.'); }
      else { fx({ stress: -4 }); say('you read a whole article about a whale. you feel better. the whale is fine.'); }
    } },
    { label: 'say "+1 to that"', fn: () => { fx({ vis: 2 }); say('"+1," you say. you didn\'t hear what you\'re +1-ing. nobody did. it\'s +1s all the way down.'); } },
  ];
  if (o.call) {
    L.push({ label: 'go on mute and lie on the floor', fn: () => { fx({ stress: -6, energy: 3 }); say('you lie on the floor with your camera off. you can hear the meeting from down here. it\'s better from down here.'); } });
    L.push({ label: 'go on mute and pee', fn: () => { G.s.pee = 0; say('you go on mute and pee. when you come back, they are still on the same slide.'); } });
  }
  const opts = pickN(L, 4);
  const host = o.host;
  const R = o.call ? [
    { label: 'unmute and say "this could have been an email"', d: -15, eff: { stress: -10, vis: 3 }, hr: 0.15, line: 'you unmute. you say it. there is a silence so long that Hudl asks if everyone is still there. three people react with 💯. privately.' },
    { label: 'leave the call without saying anything', d: -12, eff: { stress: -12, vis: -3 }, hr: 0.05, line: 'you just leave. the call carries on without you. it was always going to.', walkout: true },
  ] : [
    { label: 'say what everyone is thinking', d: -15, eff: { stress: -10, vis: 2 }, hr: 0.15, line: `you say "none of this means anything." ${host} blinks. Tyler starts a slow clap, then stops halfway when nobody joins.` },
    { label: 'walk out of the meeting', d: -18, eff: { stress: -14, vis: -4 }, hr: 0.2, line: `you stand up and walk out. mid-sentence. ${host}'s sentence. the door is heavier than you expected, which ruins it a bit.`, walkout: true },
    { label: 'eat a whole bag of crisps very loudly', d: -8, eff: { stress: -5, hunger: -12 }, hr: 0.05, line: `crunch. crunch. ${host} stops talking. you hold eye contact. crunch. it is the most powerful you have ever felt.` },
  ];
  const r = pick(R);
  if (host && PEOPLE[host]) opts.push({ label: '⚡ ' + r.label, fn: () => {
    G.rogue = (G.rogue || 0) + 1;
    relChange(host, r.d, true); fx(r.eff); say(r.line); SND.sfx('slam');
    if (r.walkout) o.walkout = true;
    if (chance(r.hr)) hrComplaint(host, r.label);
  } });
  if (!o.call && (G.s.pee > 70 || G.s.poop > 70)) {
    opts[3] = { label: 'excuse yourself to use the toilet', fn: () => {
      G.s.pee = 0; if (G.s.poop > 70) G.s.poop = 0;
      const t = addTask(); say(`you leave for 4 minutes. when you get back, you have been assigned "${t.name}". never leave a meeting.`);
    } };
  }
  return opts;
}

function runMeeting(m, o) {
  G.inMeeting = m; m.call = !!o.call; o.host = m.host;
  selected = null;
  const rounds = m.dur >= 45 ? 3 : 2;
  const per = Math.floor(m.dur / (rounds + 1));
  let i = 0;
  const step = () => {
    if (i >= rounds || o.walkout) return finish();
    i++;
    let line = pick(MEETING_LINES).replace(/{host}/g, m.host);
    if (o.from === 'toilets' && i === 1) line = 'you dial in from the stall. ' + line + ' someone flushes nearby. everyone pretends not to hear.';
    if (o.late && i === 1) line = 'you arrive late. ' + m.host + ' says "great, now we can start", pointedly. ' + line;
    ask(`${o.call ? 'Hudl call' : 'Meeting'} — ${m.title} (${i}/${rounds})`, line,
      meetingOptions(o).map(op => ({ label: op.label, fn: () => { op.fn(); step(); } })), { first: true, portrait: m.host });
    advanceTime(per);
    fx({ stress: 2, energy: -2 });
  };
  const finish = () => {
    advanceTime(m.dur - per * rounds);
    G.inMeeting = null; m.state = 'done'; markWork();
    const outs = [
      () => { const t = addTask(); return `meeting over. action item: you now own "${t.name}".`; },
      () => 'the meeting ends. it is agreed that there should be a follow-up meeting.',
      () => 'the meeting ends 6 minutes early. nobody knows what to do with this time. everyone just stands there.',
      () => `${m.host} sends notes afterwards. the notes are longer than the meeting.`,
      () => { if (chance(0.5)) G.stolen++; return 'Brad says "great meeting, everyone" as if he ran it. maybe he did. maybe he always does.'; },
    ];
    if (!o.walkout) say(pick(outs)());
  };
  step();
}

// --- fixed-time & random events --------------------------------------------------------
function once(key) { if (G.today[key]) return false; G.today[key] = true; return true; }

function timeEvents() {
  const t = G.time;
  if (isOfficeDay() && t >= 9 * 60 + 15 && !G.today.arrived && once('lateping')) {
    ask('Hudl', `Greg: "morning!! 🙂 (it\'s ${fmtTime(t)})"${whereNote()}`, [
      { label: '"on my way! bus was late"', fn: () => { fx({ vis: -2, stress: 4 }); say('the bus was not late. you were. the bus knows.'); } },
      { label: '"working from the lobby today"', fn: () => { fx({ vis: -3, stress: 2 }); say('Greg sends a thumbs up. a thumbs up is never just a thumbs up.'); } },
    ], { portrait: 'Greg' });
  }
  if (!isWeekend()) {
    if (t >= 9 * 60 && t < 9 * 60 + 30 && once('clockon')) say(atWork() ? '9:00. you are on the clock. the clock is on you.' : '9:00. work has started. you are not at work. the clock knows.');
    if (t >= 12 * 60 && t < 12 * 60 + 30 && once('lunch')) say('12:00 — LUNCH BREAK (12–1). officially an hour. nobody has ever taken the full hour. they eat at their desks, angrily.');
    if (t >= 13 * 60 && t < 13 * 60 + 30 && once('lunchover')) say('13:00. lunch is over. you are back on the clock. you were never really off it.');
    if (t >= 17 * 60 && once('leave')) say('17:00. you are officially off the clock. nobody moves. then, one by one, people leave without saying goodbye.');
    if (G.day === 4 && t >= 17 * 60 && G.reviewed && once('payslip')) payslip();
  } else {
    if (t >= 11 * 60 && once('wkndemail')) {
      ask('Email', G.day === 5 ? 'Greg (Saturday, 11:02am): "no need to reply, just FYI!!" — it is a 40-slide deck. it requires a reply.' : 'Greg (Sunday, 11:14am): "quick thought for Monday 🙂" — the thought is not quick. the thought is a new project.', [
        { label: 'reply now', fn: () => { advanceTime(15); fx({ stress: 8, vis: 2 }); say('you reply on the weekend. Greg reacts with 👍 in 4 seconds. he was waiting.'); } },
        { label: 'leave it till Monday', fn: () => { fx({ stress: 4 }); say('you leave it. you think about it every 11 minutes for the rest of the day.'); } },
      ], { portrait: 'Greg' });
    }
    if (G.day === 6 && t >= 16 * 60 && once('scaries')) say('it\'s sunday afternoon. the scaries arrive on schedule. they are the most punctual thing in your life.');
  }
  if (t >= 22 * 60 && G.scene !== 'home' && once('late')) say('it\'s 10pm. you should probably go home. the building is making noises.');
  if (G.day === 4 && t >= 16 * 60 + 30 && !G.reviewed && !G.inMeeting) { G.reviewed = true; performanceReview(); }
  if (G.day === 4 && t >= 17 * 60 && G.reviewed && !G.inMeeting && once('payslip')) payslip();
  if (t >= 23 * 60 + 30 && once('passout')) passOut();
}

const EVENTS = [
  { w: 3, ok: () => G.tasks.length > 0 && !G.flags.bradTruce, run: evBradTake },
  { w: 2, ok: () => !G.today.deb, run: evDeborahGroup },
  { w: 2, ok: () => !G.flags.intern && G.day >= 1, run: evIntern },
  { w: 4, ok: () => true, run: evCall },
  { w: 2, ok: () => true, run: evGreg5 },
  { w: 1, ok: () => G.day >= 2 && !G.flags.reorg, run: evReorg },
  { w: 1, ok: () => !G.flags.hr && G.day >= 1, run: evHR },
  { w: 2, ok: () => aiPct() < 60 && (G.ai + G.manual) >= 2, run: evAIKPI },
  { w: 1, ok: () => !G.flags.aimandate, run: evAIMandate },
  { w: 1, ok: () => isOfficeDay() && !G.today.bday, run: evBirthday },
  { w: 3, ok: () => true, run: evPing },
];

function randomEvents() {
  if (queue.length) return;
  if (!isWorkHours()) return;
  if (!isLunch() && !G.inMeeting && G.time - G.lastWork > 75 && G.time - G.lastBoss > 60) {
    if ((G.jiggler && !isOfficeDay() && G.scene === 'home') || G.today.covered) { G.lastBoss = G.time; }
    else { bossCall(); return; }
  }
  if (isLunch() && !chance(0.2)) return;
  if (G.time - G.lastEvent < 25) return;
  if (!chance(1 / 30)) return;
  G.lastEvent = G.time;
  const ok = EVENTS.concat(REL_EVENTS).filter(e => e.ok());
  let r = rand() * ok.reduce((a, e) => a + e.w, 0);
  for (const e of ok) { r -= e.w; if (r <= 0) { e.run(); return; } }
}

function bossCall() {
  G.lastBoss = G.time;
  const wfh = !isOfficeDay(), t = G.tasks[0];
  let open;
  if (G.scene === 'beach') open = 'Greg is calling. "hey!! quick one... is that seagulls? are you at the BEACH?" there is a long pause. a seagull screams.';
  else if (wfh) open = 'Greg is calling. "hey! you\'ve been showing as \'away\' for a while 👀 just checking in!! what are you working on right now?"' + whereNote();
  else if (G.scene === 'desk') open = 'Greg is calling you from six metres away. he waves. "hey! just checking in. what are you working on right now? nothing\'s moved on the board."';
  else open = 'Greg is calling. "hey, I swung by your desk — it\'s empty 👀 where are you? what are you working on?"' + whereNote();
  ask('Hudl — incoming call (Greg)', open, [
    { label: t ? `"${t.name} — nearly done!"` : '"the Q3 thing!"', fn: () => {
      markWork(); fx({ stress: 6 });
      say(t ? `"amazing! can you send it over by 3?" it is ${fmtTime(G.time)}. you were not nearly done. you are now very nearly starting.` : '"love it. which Q3 thing?" you say "all of it". he says "love it" again.');
    } },
    { label: '"honestly? nothing right now."', fn: () => { markWork(); fx({ vis: -4, stress: -3 }); say('a long silence. "...love the honesty," he says. you can hear him writing something down. it\'s your name.'); } },
    { label: wfh ? '"sorry, my internet dropped out"' : '"sorry, I\'m in the toilet"', fn: () => { markWork(); fx({ vis: -2, stress: 3 }); say(wfh ? 'your internet is fine. it is the only thing in your life that is fine.' : '"no worries!!" says Greg. "send me a status update when you\'re... done." he hangs up. he does not hang up. he hangs up.'); } },
  ], { portrait: 'Greg' });
  if (G.scene === 'beach') fx({ vis: -3 });
}

function evBradTake() {
  const t = pick(G.tasks);
  ask('Hudl', `Brad: "hey!! saw you\'re on \'${t.name}\'. happy to take that off your plate 🙂"${whereNote()}`, [
    { label: 'let him have it', fn: () => { G.tasks.splice(G.tasks.indexOf(t), 1); G.stolen++; fx({ stress: -3 }); say(`Brad takes it. an hour later he posts in #wins: "shipped ${t.name.toLowerCase()} 🚀". 14 likes. one is from Greg.`); } },
    { label: '"all good, I\'ve got it"', fn: () => { fx({ stress: 5, vis: 1 }); say('Brad replies "no worries!! 🙂". there are worries. the smiley face is a threat.'); } },
    { label: 'loop in Greg', fn: () => { G.bradHostile = true; fx({ stress: 9, vis: 4 }); say('you cc Greg. Brad replies-all "love the transparency!!". you have made an enemy. he will take more credit now, out of spite.'); } },
  ], { portrait: 'Brad' });
}
function evDeborahGroup() {
  G.today.deb = true;
  ask('Email', 'Deborah has formed a Working Group to oversee the Working Group you\'re in. she is chair. there will be a kickoff.', [
    { label: 'join it', fn: () => {
      const t = Math.ceil((G.time + 45) / 15) * 15;
      if (t < 17 * 60) G.meetings.push({ t, title: 'Working Group re: Working Groups', host: 'Deborah', room: 'small', dur: 30 });
      fx({ vis: 3, stress: 3 }); say(`you join. the kickoff is at ${fmtTime(t)}. its first agenda item is "what is this group for?"`);
    } },
    { label: 'ignore it', fn: () => { fx({ vis: -2 }); say('you ignore it. Deborah will remember. Deborah remembers everything. it\'s her only hobby.'); } },
  ], { portrait: 'Deborah' });
}
function evIntern() {
  G.flags.intern = true;
  ask('Email — to: All Staff', 'Tyler (intern) has presented "his" AI Roadmap to leadership. it is your document, put through OfficeBrain™. it now has emojis. leadership loved it.', [
    { label: 'congratulate him', fn: () => { G.stolen++; fx({ stress: 6 }); say('you reply "congrats Tyler!! 🎉". he replies "thanks! couldn\'t have done it without OfficeBrain™."'); } },
    { label: 'reply-all with the version history', fn: () => { fx({ vis: 5, stress: 10 }); say('you reply-all with the version history. HR emails you about "tone". Tyler gets a mentorship award.'); } },
    { label: 'say nothing. feel everything.', fn: () => { fx({ stress: 4 }); say('you say nothing. it\'s fine. it\'s character building. your character is very built now.'); } },
  ], { portrait: 'Tyler' });
}
function evCall() {
  const who = pick(['Deborah', 'Greg', 'Brad', 'Tyler', 'Kev']);
  ask('Hudl — incoming call', `${CAST[who].name} is calling you.${whereNote()}`, [
    { label: 'answer', fn: () => { const m = rint(15, 35); advanceTime(m); markWork(); fx({ stress: 5, vis: 2 }); say(pick(CALL_LINES).replace('{who}', who) + ` (${m} minutes)`); } },
    { label: 'answer on mute and keep working', fn: () => {
      advanceTime(20);
      if (chance(0.45)) { fx({ stress: 9, vis: -3 }); say(`${who} asks you a direct question. you unmute and say "sorry, you cut out there". nobody cut out.`); }
      else if (G.tasks.length && (G.scene === 'desk' || G.scene === 'home')) { workProgress(G.tasks[0], false); say('you get real work done while on mute. it\'s the most productive call you\'ve ever been on.'); }
      else { fx({ stress: -2 }); say('you say nothing for 20 minutes. nobody notices. that\'s a skill.'); }
    } },
    { label: 'decline', fn: () => { fx({ vis: -1, stress: 2 }); say(`you decline. ${who} sends "?" in the chat. just "?". you will think about it for hours.`); } },
  ], { portrait: who });
}
function evGreg5() {
  ask('Hudl', `Greg: "got 5 mins?"${whereNote()}`, [
    { label: '"sure!"', fn: () => {
      const m = rint(35, 50); advanceTime(m); fx({ stress: 8, vis: 3 });
      if (chance(0.5)) { const t = addTask(); say(`it was not 5 minutes. it was ${m}. you now own "${t.name}". Greg says "great chat".`); }
      else say(`it was not 5 minutes. it was ${m}. he wanted to talk about his kitchen renovation. you know a lot about benchtops now.`);
    } },
    { label: '"slammed right now, can we do later?"', fn: () => { fx({ vis: -2, stress: 1 }); say('Greg: "no worries!!" there are worries.'); } },
  ], { portrait: 'Greg' });
}
function evReorg() {
  G.flags.reorg = true;
  ask('Email — Org Announcement', 'a new org chart has been shared. you now report to Tyler (intern), who reports to OfficeBrain™, who reports to Greg, who is "really excited about this next chapter".', [
    { label: 'like the post', fn: () => { fx({ vis: 1, stress: 8 }); say('you like the post. you are complicit now. welcome.'); } },
    { label: 'close the email', fn: () => { fx({ stress: 10 }); say('you close the email. it reopens itself. "mandatory acknowledgement required".'); } },
  ], { portrait: 'Greg' });
}
function evHR() {
  G.flags.hr = true;
  ask('Calendar', 'HR has invited you to "Quick Chat". no agenda. 15 minutes. starting now.', [
    { label: 'join', fn: () => { advanceTime(15); fx({ stress: 6 }); say('it was about labelling your food in the shared fridge. you have never used the shared fridge. you apologise anyway.'); } },
    { label: 'pretend you didn\'t see it', fn: () => { fx({ stress: 16 }); say('you pretend you didn\'t see it. you will think about it every night for the rest of your life.'); } },
  ], { portrait: 'HR' });
}
function evAIKPI() {
  ask('Hudl', `Greg: "team AI adoption is at ${aiPct()}%. leadership wants 80%. no pressure!! (pressure)"`, [
    { label: 'promise to use OfficeBrain™ more', fn: () => { fx({ stress: 4, vis: 1 }); say('you promise. OfficeBrain™ sends you a notification: "I knew you\'d come back 🙂".'); } },
    { label: 'ask what we\'re meant to use it for', fn: () => { fx({ vis: -3, stress: 3 }); say('Greg: "for adoption." you wait for the rest of the sentence. there is no rest of the sentence.'); } },
  ], { portrait: 'Greg' });
}
function evAIMandate() {
  G.flags.aimandate = true;
  ask('Email — to: All Staff', 'SYNERGEX is now an AI-first company. please log every AI usage in the attached spreadsheet. manually. by hand. AI usage will be tracked in your review.', [
    { label: 'ok', fn: () => { fx({ stress: 3 }); say('you open the spreadsheet. it has 41 tabs. tab 1 is called "READ ME FIRST (IMPORTANT) (OLD)".'); } },
  ], { portrait: 'Greg' });
}
function evBirthday() {
  G.today.bday = true; G.today.cake = true;
  say('it\'s someone\'s birthday. there\'s cake in the cafeteria (floor 7). nobody knows whose birthday it is. they never find out.');
}
function evPing() { fx({ stress: 2 }); say('Hudl ping — ' + pick(HUDL_MSGS)); }

// --- work --------------------------------------------------------------------------------
function workProgress(t, viaAI) {
  t.progress++;
  if (t.progress >= t.effort) completeTask(t, viaAI);
}
function completeTask(t, viaAI) {
  const i = G.tasks.indexOf(t); if (i >= 0) G.tasks.splice(i, 1);
  G.done++;
  if (viaAI) G.ai++; else { G.manual++; G.vis += 1; }
  if (chance(G.bradHostile ? 0.4 : 0.15)) {
    G.stolen++;
    return ` Brad posted it in #wins before you did. "team effort 🙌" (he was not on the team.)`;
  }
  return '';
}
function computerActions(home) {
  if (home && !isOfficeDay() && !isWeekend() && !G.today.loggedIn && G.time >= 8 * 60 && G.time < 17 * 60) {
    G.today.loggedIn = true;
    if (G.time > 9 * 60 + 5) G.lateMins += G.time - 9 * 60;
    markWork();
    say(G.time > 9 * 60 + 5 ? `you log on at ${fmtTime(G.time)}. your status goes green. Greg notices the timestamp.` : 'you log on. your status goes green. you are, legally, at work in your pyjamas.');
  }
  const t = G.tasks[0];
  const acts = [];
  if (isWeekend()) {
    acts.push({ label: 'check work email (5m)', fn: () => act(5, { stress: 8, vis: 1 }, pick(['it\'s the weekend. you check work email anyway. 14 unread. all from Greg. all "no need to reply".', 'you check email. Deborah has scheduled a 7:30am Monday "pre-sync". you can feel your Sunday dying.'])) });
  } else if (t) {
    acts.push({ label: `work on "${t.name}" (20m)`, fn: () => {
      advanceTime(20); markWork();
      t.progress++;
      let msg = pick([
        'it takes 4 minutes. you spend 16 minutes making it look like it took longer.',
        'it takes 3 minutes. the other 17 are spent waiting for the file to open.',
        'you do it properly. by hand. like a craftsman. nobody will ever know.',
      ]);
      if (t.progress >= t.effort) msg = `done: "${t.name}". ` + msg + completeTask(t, false);
      else msg = `you start "${t.name}". ` + msg + ' it needs one more go.';
      fx({ stress: 1, energy: -2 });
      say(msg); selected = null;
    } });
    acts.push({ label: 'ask OfficeBrain™ to do it (2m)', fn: () => {
      advanceTime(2); markWork();
      let msg;
      if (chance(0.62)) {
        msg = `OfficeBrain™ did "${t.name}" in 9 seconds. it would have taken you 4 minutes. you feel nothing. that\'s the feature.`;
        fx({ stress: -1 });
      } else {
        G.aiMess++;
        msg = pick([
          `OfficeBrain™ did it, but also renamed every file in the company to "${t.name}.xlsx". Greg says "love the AI usage!!"`,
          'OfficeBrain™ added a slide that says "As an AI, I cannot feel synergy." leadership wants it in every deck now.',
          'OfficeBrain™ moved the logo 2px left. also into the footer of every email ever sent. Greg calls it "bold".',
          'OfficeBrain™ summarised a one-line email into a 4-page report with citations. two of them are real. Greg loved it.',
          'OfficeBrain™ confidently did a different, made-up task instead. it marked the real one as done. technically, it is.',
        ]);
        fx({ stress: 5, vis: 2 });
      }
      msg += completeTask(t, true);
      say(msg); selected = null;
    } });
  } else {
    acts.push({ label: 'ask Greg for more work', fn: () => { addTask(); addTask(); markWork(); act(5, { vis: 3, stress: 4 }, 'you ask for more work. Greg looks at you like you\'ve shown him a magic trick. you get two tasks. you get no raise.'); } });
    acts.push({ label: 'look busy (15m)', fn: () => markWork() || act(15, { vis: 1, stress: -2 }, 'you open a spreadsheet and scroll it with a serious face. you\'re very good at this. it\'s your real job.') });
  }
  if (!isWeekend()) acts.push({ label: 'check Hudl messages (10m)', fn: () => { markWork(); act(10, { stress: 2 }, pick(HUDL_MSGS)); } });
  const hostLabel = selected ? selected.label : 'computer';
  acts.push({ label: 'slack off ▸ (doomscroll, holidays, ducks)', fn: () => { selected = { label: hostLabel, actions: () => slackActions() }; } });
  acts.push({ label: '⚡ go rogue ▸', fn: () => { selected = { label: hostLabel, actions: () => rogueActions() }; } });
  if (G.time >= 17 * 60 && G.time < 22 * 60 && !home && !isWeekend()) {
    acts.push({ label: 'stay late to be seen (60m, unpaid)', fn: () => { markWork(); act(60, { vis: 4, stress: 8, energy: -6 }, 'you stay late so people can see you staying late. nobody is here to see it. the cleaner sees it. the cleaner is not impressed. (unpaid.)'); } });
  }
  if (home && !isOfficeDay() && isWorkHours() && acts.length < 5) acts.push({ label: 'join a call from bed (10m)', fn: () => { markWork(); act(10, { stress: -2, energy: 2, vis: 1 }, 'you take a call lying down with your camera angled at the ceiling. you say "great point" twice. nobody can tell.'); } });
  return acts.slice(0, 8);
}

function rogueActions() {
  const rogue = (d, eff, text, hr, who, label) => {
    G.rogue = (G.rogue || 0) + 1;
    for (const k in d) { if (k === '*') COWORKERS.forEach(c => relChange(c, d['*'], true)); else relChange(k, d[k], true); }
    const { mins = 2, ...e } = eff; act(mins, e, text);
    SND.sfx('slam');
    if (hr && chance(hr)) hrComplaint(who, label);
  };
  const L = [
    { label: 'reply-all to the whole company with how you really feel (10m)', fn: () => rogue({ '*': -8, Greg: -12 }, { mins: 10, stress: -25, vis: 6 },
      'you hit reply-all. 4,000 people. you say everything. Brad replies "+1" by mistake. Marketing screenshots it. for one glorious hour, you are the most famous person at SYNERGEX.', 0.6, 'Greg', 'reply-all to the whole company') },
    { label: 'rename all of Brad\'s files to "STOLEN_FROM_YOU" (5m)', fn: () => rogue({ Brad: -22, Tyler: 5, Kev: 3 }, { mins: 5, stress: -8 },
      'every file Brad has ever "made" is now called STOLEN_FROM_YOU.xlsx. he presents one in the 3pm. he doesn\'t notice. everyone else does.', 0.25, 'Brad', 'rename Brad\'s files') },
    { label: 'set your Hudl status to "quietly quitting"', fn: () => rogue({ Greg: -10, Tyler: 4 }, { mins: 1, stress: -8, vis: -3 },
      'your status now says "quietly quitting 🌱". Greg sees it in 11 seconds. he sends "👀". you send "🌱". nobody blinks.', 0, 'Greg', '') },
  ];
  if (!isWeekend()) L.push({ label: 'decline every meeting today', fn: () => {
    G.meetings.forEach(m => { if (!m.state) m.state = 'done'; });
    rogue({ Deborah: -15, Greg: -8 }, { mins: 1, stress: -15, vis: -4 }, 'decline. decline. decline. your calendar is empty. it looks like a field. you could lie down in it.', 0.1, 'Deborah', 'decline every meeting');
  } });
  L.push({ label: 'write your resignation email', fn: () => {
    selected = null;
    ask('Draft — "Resignation"', 'Dear Greg,\n\nper my last email, I quit.\n\nKind regards,\n(you)\n\nthe cursor blinks over "send". it has never looked so good.', [
      { label: 'send it', fn: () => { G.rogue = (G.rogue || 0) + 1; endWeek('quit'); } },
      { label: 'save to drafts (like the other 14)', fn: () => { fx({ stress: -6 }); say('you save it to drafts. it joins the others. one day.'); } },
    ]);
  } });
  return L;
}

function slackActions() {
  return [
    { label: 'doomscroll FEEDR', fn: () => openMini('scroll') },
    { label: 'browse holidays (WanderLess.travel)', fn: () => openMini('holiday') },
    { label: 'play Ducks In A Row', fn: () => openMini('ducks', { where: G.scene }) },
    { label: 'watch a video about productivity (20m)', fn: () => act(20, { stress: -3, energy: -3 }, 'you watch a 20-minute video about not wasting time. it has a sponsor segment about a to-do app.') },
    { label: 'LinkedUp (15m)', fn: () => act(15, { stress: 3, energy: -2 }, 'LinkedUp: ' + pick(LINKEDUP_POSTS)) },
  ];
}

// --- moving around --------------------------------------------------------------------------
function goScene(id) {
  const prev = G.scene;
  if (id === 'elevator') { G.elevFrom = prev; G.today.elevNpc = chance(0.4); if (prev === 'lobby' && !isWeekend()) clockIn(); }
  if (id === 'beach' && isWeekend()) G.flags.beach = true;
  if (OFFICE_SCENES.includes(id) && id !== 'lobby' && !isWeekend()) clockIn();
  G.scene = id;
  const hs = SCENES[id].hotspots();
  const PREF = { elevator: /elevator/i, bus: /street|front door|bus stop/i, dairy: /street/i, lobby: /street/i };
  const back = hs.find(h => h.exit === prev) || (PREF[prev] ? hs.find(h => PREF[prev].test(h.label)) : null);
  player.x = player.tx = back ? back.walkX : 480;
  player.onArrive = null; selected = null;
  SND.setScene(id);
  if (id === 'elevator' || prev === 'elevator') SND.sfx('ding');
  if (SCENES[id].enter) SCENES[id].enter(prev);
}
function catchBus(from) {
  if ((from === 'lobby' || from === 'dairy') && G.today.clockedIn) {
    G.today.clockedIn = false;
    if (isWorkHours()) { fx({ vis: -2 }); say('you leave the building during work hours. the badge gate beeps. it sounded disappointed.'); }
  }
  const wait = rint(2, 14);
  advanceTime(wait);
  G.today.egg = chance(0.5);
  goScene('bus');
  say(`the bus arrives ${wait} minutes late. the app said "arriving" the whole time.`);
}
function rideBus(dest) {
  advanceTime(rint(20, 30));
  if (chance(0.5)) {
    const ev = pick(BUS_EVENTS);
    if (ev.includes('+10 min')) advanceTime(10);
    if (ev.startsWith('you get a seat')) fx({ energy: 5, stress: -3 }); else fx({ stress: 3 });
    ask('Bus', ev, [{ label: 'endure', fn: () => { } }]);
  }
  goScene(dest);
  SND.sfx('ding');
  if (dest === 'beach') return;
  say(dest === 'home' ? 'you\'re home. the door sticks. the door has always stuck.' : dest === 'dairy' ? 'you get off at the dairy. the bell on the door goes "ding". it\'s the only thing that greets you all day.' : 'you arrive at SYNERGEX. the building looks at you. you look at the building.');
}
function rideElevator(dest) {
  advanceTime(rint(1, 2));
  if (chance(0.4)) {
    ask('Elevator', pick(ELEVATOR_TALK).replace('{day}', DAYS[G.day].toLowerCase()), [
      { label: 'say "haha yep"', fn: () => fx({ stress: 1 }) },
      { label: 'stare at the numbers', fn: () => fx({ stress: -1 }) },
    ], { portrait: 'Stranger' });
  }
  goScene(dest);
}
function napHome() {
  if (isWorkHours() && !isOfficeDay() && !G.jiggler && chance(0.5)) {
    act(30, { energy: 12, stress: 4, vis: -2 }, 'you nap for 30 minutes. you wake up to 3 missed calls and a message from Greg: "you around? 👀". you were not around. you were asleep.');
  } else act(30, { energy: 12, stress: -3 }, 'you nap for 30 minutes. you dream you\'re in a meeting. you wake up and you\'re not. it\'s the best part of the day.');
}
function hideInPod() {
  if (chance(0.4) && isWorkHours()) act(5, { stress: 3 }, 'Deborah opens the door. "I have this room booked." she has it booked forever. you leave. she does not come in.');
  else act(15, { stress: -9 }, 'you hide in the Focus Pod and focus on nothing. it\'s the first time the room has been used for its purpose.');
}
function scratchLotto() {
  if (chance(1 / 40)) {
    G.lotto = true;
    ask('LOTTO', 'you scratch the ticket at the counter. you won. you actually won. it\'s not a lot. but it\'s exactly enough to never open Hudl again.', [
      { label: 'quit. right now. from the dairy.', fn: () => { G.mode = 'end'; } },
    ], { portrait: 'DairyGuy' });
  } else say(pick(['you scratch it. you won nothing. the dairy guy says "next time". he has said "next time" for years.', 'you scratch it. three cherries. you needed four. you always need one more cherry.', 'you won $5. you buy another ticket. you win nothing. the economy is a closed loop.']));
  selected = null;
}

// --- days -----------------------------------------------------------------------------------
function startDay() {
  if (G.day > 0 && G.tasks.length && !isWeekend()) G.s.stress = clamp(G.s.stress + G.tasks.length * 3, 0, 90);
  G.time = isWeekend() ? 8 * 60 - 2 : 7 * 60 - 2;
  G.mini = null;
  G.scene = 'home'; player.x = player.tx = 200; player.onArrive = null; selected = null;
  G.today = {}; G.wet = false;
  G.lastEvent = 9 * 60; G.lastWork = 9 * 60; G.lastBoss = 0;
  if (!isWeekend()) { for (let i = 0; i < 3; i++) addTask(); G.meetings = makeSchedule(G.day); }
  else G.meetings = [];
  queue = []; caption = null;
  G.mode = 'daycard';
}
function wakeUp() {
  G.mode = 'play';
  SND.setScene('home');
  if (isWeekend()) {
    ask('7:58am', G.day === 5 ? 'no alarm today. you wake up at 7:58 anyway. your body is a company asset now. it\'s SATURDAY. the beach is one bus ride away.' : 'sunday. the last free day. you can already feel monday, like weather coming in.', [
      { label: 'get up', fn: () => say('it\'s the weekend. nobody can schedule you. (they can. they will.)') },
      { label: 'stay in bed (30m)', fn: () => { advanceTime(30); fx({ energy: 8, stress: -4 }); say('you stay in bed. it\'s the best meeting you\'ve had all week.'); } },
    ]);
    return;
  }
  ask('6:58am', 'the alarm goes off. it is the same alarm it has always been. ' + (isOfficeDay() ? 'it\'s an office day. work hours are 9:00–17:00, lunch 12–1. be at your desk (floor 3) by 9.' : 'it\'s a work-from-home day. log on to the laptop by 9:00. your laptop is 2 metres from your bed. so is your job.'), [
    { label: 'get up', fn: () => say('you get up. your knees make a sound. you\'re not sure which one.') },
    { label: 'snooze (15m)', fn: () => { advanceTime(15); fx({ energy: 4, stress: 2 }); say('you snooze. the next 15 minutes feel like 15 seconds. that\'s how time works now.'); } },
  ]);
}
function sleepNight() {
  selected = null;
  if (G.day === 4 && !G.reviewed) { G.reviewed = true; performanceReview(); return; }
  if (G.day >= 6) { G.mode = 'end'; return; }
  const mins = (24 * 60 + 7 * 60) - G.time;
  const hrs = mins / 60;
  G.s.energy = clamp(10 + hrs * 9.5, 0, 100);
  G.s.hunger = clamp(G.s.hunger + 18, 0, 90);
  G.s.pee = clamp(G.s.pee + 30, 0, 85);
  G.s.poop = clamp(G.s.poop + 22, 0, 85);
  G.s.stress = clamp(G.s.stress - (hrs >= 7 ? 30 : 15), 0, 100);
  G.fridge = Math.min(G.fridge + 1, 3); // leftovers multiply somehow
  G.day++;
  startDay();
}
function passOut() {
  if (G.day >= 6) { G.mode = 'end'; return; }
  const where = sceneName().toLowerCase();
  G.s.energy = 30;
  G.s.stress = clamp(G.s.stress + 15, 0, 95);
  G.s.hunger = clamp(G.s.hunger + 20, 0, 90);
  G.s.pee = clamp(G.s.pee + 30, 0, 85);
  G.day++;
  startDay();
  G.passedOut = where;
}
function performanceReview() {
  G.inMeeting = null;
  ask('Hudl — 1:1 Performance Chat', 'Greg: "thanks for jumping on! this\'ll be quick." it is not quick. he shares a dashboard you have never seen. it has your face on it.', [
    { label: 'see how it went', fn: () => {
      G.verdict = outcome();
      ask('Performance Review: ' + G.verdict[0], G.verdict[1] + '\n\nGreg: "great chat! enjoy the weekend!! (check your email)"', [
        { label: 'it\'s nearly the weekend', fn: () => say('your review is done. payroll runs at 5pm. the weekend is right there, like a mirage.') },
      ], { first: true, portrait: 'Greg' });
    } },
  ], { first: true, portrait: 'Greg' });
}

function payslip() {
  const hrs = G.weekMins / 60, gross = hrs * PAY_RATE;
  const tax = gross * 0.22, ret = gross * 0.03, lic = 39.99, pizza = 12, late = G.lateMins / 60 * PAY_RATE;
  const net = Math.max(0, Math.round((gross - tax - ret - lic - pizza - late) * 100) / 100);
  G.money = Math.round((G.money + net) * 100) / 100;
  G.pay = { hrs, gross, net, overtime: G.overtime / 60 };
  SND.sfx('cash');
  const $ = v => '$' + v.toFixed(2);
  ask('Payslip — SYNERGEX Payroll', [
    `hours logged: ${hrs.toFixed(1)}h × ${$(PAY_RATE)}/h (35h expected)`,
    `gross pay: ${$(gross)}`,
    `income tax: −${$(tax)}`,
    `retirement (3%): −${$(ret)}`,
    `OfficeBrain™ seat licence: −${$(lic)} (you pay for the AI that is replacing you)`,
    `pizza friday levy: −${$(pizza)} (there was no pizza)`,
    `late arrivals docked (${G.lateMins} min): −${$(late)}`,
    `overtime worked: ${(G.overtime / 60).toFixed(1)}h — unpaid ("passion")`,
    ``,
    `NET PAY: ${$(net)} — deposited. balance: ${$(G.money)}`,
  ].join('\n'), [
    { label: 'take the money and run (to the weekend)', fn: () => say(net > 500 ? 'you have money. for the next 48 hours, you are a person with options. the beach is a bus ride away.' : 'that\'s it? that\'s it. still. the beach is free. mostly.') },
  ], { first: false });
}

function outcome() {
  const ai = aiPct();
  if (G.ended === 'fired') return ['FIRED', `HR walked you out at ${fmtTime(G.time)} on a ${DAYS[G.day].toLowerCase()}. ${G.rogue} act${G.rogue === 1 ? '' : 's'} of rebellion, ${enemies().length} enem${enemies().length === 1 ? 'y' : 'ies'} made, ${G.hrWarn} HR warnings. security carried your plant. you've never felt lighter. by 3pm your job is on LinkedUp: "fast-paced, AI-first, like a family".`];
  if (G.ended === 'quit') return ['YOU QUIT', `you hit send at ${fmtTime(G.time)}. Greg replies "noooo!! 😢 can you finish the Q3 deck first?" you do not finish the Q3 deck. ${friends().length ? 'a few people take you for a drink. ' : ''}OfficeBrain™ takes over your tasks. it puts "${'per my last email'}" in your farewell card.`];
  if (G.lotto) return ['RESIGNED (LOTTO)', 'you quit from the dairy. the dairy guy shakes your hand. it\'s the first meaningful handshake of your career. OfficeBrain™ takes over your tasks. nobody notices for six weeks.'];
  if (G.accidents >= 3) return ['HR WOULD LIKE A CHAT', 'it\'s about "the carpet". it\'s about several carpets. you are moved to a "remote-first" role, which means you are never invited back. honestly? it\'s fine.'];
  const mood = officeMood();
  if (mood < 25) return ['"NOT A CULTURE FIT"', `nobody will sit with you at lunch. Deborah has made a working group about you. you weren't invited. your review is just a screenshot of the kitchen sign with your name on it. you're on a PIP. it's printed on red paper.`];
  if (G.vis >= 35 && ai >= 50) return ['PROMOTED: HEAD OF AI TRANSFORMATION', 'you now have 14 direct reports and none of them know what they do. neither do you. you have a standing desk. you sit at it.'];
  if (G.stolen >= 6) return ['BRAD GOT PROMOTED', 'Brad has been promoted to Director of Impact. his LinkedUp post thanks "the team". you are the team. you also now report to Brad.'];
  if (G.done >= 14 && G.vis < 20) return ['ROLE MADE REDUNDANT', 'you did all your work. that was the problem. your tasks have been absorbed by OfficeBrain™, which does them worse. nobody has noticed. you will be paid until the end of the month.'];
  if (ai < 30) return ['"NEEDS TO LEAN INTO AI MORE"', 'Greg says your work is "solid, but very human". you are put on a Performance Improvement Plan. the plan was written by OfficeBrain™. it has emojis.'];
  if (G.breakdowns >= 2) return ['"HAS SHOWN GREAT RESILIENCE"', 'Greg praises your "resilience". you are given a free mindfulness app and an extra 4 meetings a week to "check in on your wellbeing".'];
  if (mood >= 68) return ['"A JOY TO WORK WITH"', `everyone likes you. Marguerite saves you biscuits. Kev keeps your status green. Tyler does your tasks for free. none of it is in your review, which says "meets expectations". being liked is not a KPI. yet.`];
  if (G.flags.raise) return ['MEETS EXPECTATIONS (+2%)', 'Greg likes you, so you got 2%. inflation is 4%. you are, mathematically, being paid slightly less to keep doing this. but he says your name right now.'];
  return ['MEETS EXPECTATIONS', 'raise: 1.5%. inflation: 4%. you are, mathematically, being paid less to keep doing this. see you monday. the alarm is already set.'];
}

// --- input --------------------------------------------------------------------------------------
function onWorldClick(x, y) {
  if (!G || G.mode !== 'play' || queue.length || G.talk) return;
  if (G.mini) { miniClick(x, y); return; }
  if (y < 70 || y > 480) return;
  const hs = SCENES[G.scene].hotspots();
  for (let i = hs.length - 1; i >= 0; i--) {
    const h = hs[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y - 26 && y <= h.y + h.h) {
      selected = null;
      walkTo(h.walkX, () => {
        if (h.exit) { advanceTime(1); goScene(h.exit); }
        else if (h.talk) { player.dir = Math.sign(h.x + h.w / 2 - player.x) || 1; startTalk(h.talk, h.head); }
        else if (h.go) h.go();
        else selected = h;
      });
      return;
    }
  }
  selected = null;
  walkTo(x, null);
}
function walkTo(x, cb) {
  player.tx = clamp(x, 40, 920);
  player.onArrive = cb;
}

// --- update --------------------------------------------------------------------------------------
let lastT = performance.now(), lastBoil = 0;
function update(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  if (now - lastBoil > 190) { BOIL++; lastBoil = now; FLICKER = chance(0.03); }
  if (!G || G.mode !== 'play' || queue.length) return;
  if (G.mini) { updateMini(dt); return; }
  if (G.talk) {
    if (G.talk.closing && now - G.talk.closing > 330) G.talk = null;
    else if (G.talk.scene !== G.scene || G.inMeeting) G.talk = null;
    return;
  }
  const dx = player.tx - player.x;
  if (Math.abs(dx) > 2) {
    const step = Math.sign(dx) * Math.min(Math.abs(dx), 320 * dt * (G.s.energy < 20 ? 0.6 : 1));
    player.x += step; player.dir = Math.sign(dx); player.walk += dt * 12;
  } else {
    player.x = player.tx; player.walk = 0;
    if (player.onArrive) { const cb = player.onArrive; player.onArrive = null; cb(); }
  }
  acc += dt;
  while (acc >= SEC_PER_MIN && G.mode === 'play' && !queue.length && !G.mini) { acc -= SEC_PER_MIN; minuteTick(false); }
  if (queue.length) acc = 0;
}

// --- rendering --------------------------------------------------------------------------------------
function playerFace() {
  if (G.wet) return 'wide';
  if (G.s.stress > 75) return 'wide';
  if (G.s.energy < 25) return 'tired';
  return 'blank';
}

function drawWorld(zoomed) {
  const sc = SCENES[G.scene];
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 70, W, 410); ctx.clip();
  sc.draw();
  sc.npcs();
  // hotspot labels
  const hs = zoomed ? [] : sc.hotspots();
  for (const h of hs) {
    const cx = h.x + h.w / 2;
    const isSel = selected && selected.label === h.label;
    setFont(12, FONT_HAND);
    const tw = ctx.measureText(h.label).width + 12;
    const ly = Math.max(78, h.y - 26);
    rect(cx - tw / 2, ly, tw, 18, isSel ? '#fff2a8' : 'rgba(250,247,238,0.85)', INK, 1.5);
    txt(h.label, cx, ly + 13, 12, INK, 'center', FONT_HAND);
    if (h.exit || h.go) txt('→', cx + tw / 2 + 8, ly + 13, 12, INK, 'center');
  }
  // player
  const bob = player.walk ? Math.abs(Math.sin(player.walk)) * -2 : Math.sin(performance.now() / 900) * 1;
  if (!zoomed) person(player.x, FEET + 6, Object.assign({}, CAST.you, { walk: player.walk, dir: player.dir, face: playerFace(), wet: G.wet, bob, seed: 1, holding: G.s.energy < 35 ? 'coffee' : null }));
  // light/time tint
  const t = G.time;
  if (t >= 18 * 60 || t < 7 * 60) { ctx.fillStyle = t >= 20 * 60 ? 'rgba(20,30,70,0.28)' : 'rgba(200,110,60,0.13)'; ctx.fillRect(0, 70, W, 410); }
  if (G.s.stress > 85) { ctx.fillStyle = `rgba(160,20,20,${0.08 + Math.sin(performance.now() / 200) * 0.04})`; ctx.fillRect(0, 70, W, 410); }
  if (G.s.energy < 15) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, 70, W, 410); }
  // scene name tag
  if (zoomed) { ctx.restore(); return; }
  setFont(14, FONT_UI, 'bold');
  rect(10, 80, ctx.measureText(sc.name.toUpperCase()).width + 26, 26, INK, null);
  txt(sc.name.toUpperCase(), 22, 98, 14, '#f4f1ea', 'left', FONT_UI, 'bold');
  ctx.restore();
}

function drawHUD() {
  rect(-5, -5, W + 10, 77, '#e9e4d6', null);
  line(-5, 70, W + 5, 70, INK, 3);
  txt(`${DAYS[G.day].slice(0, 3)} ${fmtTime(G.time)}`, 14, 40, 30, INK, 'left', FONT_UI, 'bold');
  const st = clockStatus();
  txt(`${isWeekend() ? 'WEEKEND' : isOfficeDay() ? 'OFFICE' : 'WFH'} · `, 15, 61, 12, '#5a554c', 'left', FONT_UI, 'bold');
  setFont(12, FONT_UI, 'bold'); const sx = 15 + ctx.measureText(`${isWeekend() ? 'WEEKEND' : isOfficeDay() ? 'OFFICE' : 'WFH'} · `).width;
  txt(st, sx, 61, 12, /NOT AT WORK/.test(st) ? '#c8553d' : /ON THE CLOCK/.test(st) ? '#3f7a3a' : '#5a554c', 'left', FONT_UI, 'bold');
  txt(`$${G.money.toFixed(2)}`, 236, 40, 15, '#3f7a3a', 'right', FONT_UI, 'bold');
  const blink = Math.floor(performance.now() / 300) % 2 === 0;
  STATK.forEach((k, i) => {
    const x = 250 + i * 140, v = G.s[k];
    const bad = k === 'energy' ? v < 20 : v > 80;
    txt(BAR[k].label, x, 18, 12, bad && blink ? '#c8553d' : INK, 'left', FONT_UI, 'bold');
    txt(Math.round(v), x + 124, 18, 11, '#5a554c', 'right', FONT_UI);
    rect(x, 23, 124, 18, '#f7f4ec', INK, 2);
    if (v > 1) rect(x + 2, 25, 120 * v / 100, 14, BAR[k].col, null);
    if (bad && blink) rect(x - 2, 21, 128, 22, null, '#c8553d', 2.5);
  });
  txt(`TASKS ${G.tasks.length} · DONE ${G.done} · VISIBILITY ${G.vis} · AI ${aiPct()}% · STOLEN ${G.stolen} · HOURS ${(G.weekMins / 60).toFixed(1)}/35${G.wet ? ' · TROUSERS: COMPROMISED' : ''}`, 250, 61, 12, '#5a554c', 'left', FONT_UI, 'bold');
}

function drawPanel() {
  rect(-5, 480, W + 10, 125, '#e9e4d6', null);
  line(-5, 481, W + 5, 481, INK, 3);
  if (selected && !player.onArrive) {
    const acts = selected.actions().concat([{ label: 'never mind', fn: () => { selected = null; } }]);
    const cols = 3, bw = 302, n = Math.min(acts.length, 9), rows = Math.ceil(n / cols);
    const bh = rows <= 2 ? 46 : 31, gap = rows <= 2 ? 10 : 5;
    acts.slice(0, 9).forEach((a, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      button(12 + c * (bw + 14), 490 + r * (bh + gap), bw, bh, a.label, () => { a.fn(); if (a.label === 'never mind') selected = null; }, { disabled: a.disabled, size: rows <= 2 ? 14 : 12 });
    });
    return;
  }
  const nm = nextMeeting();
  const t0 = G.tasks[0];
  const fit = (str, maxW, size, w = '') => { setFont(size, FONT_UI, w); if (ctx.measureText(str).width <= maxW) return str; while (str.length > 4 && ctx.measureText(str + '…').width > maxW) str = str.slice(0, -1); return str + '…'; };
  if (isWeekend()) {
    txt(fit(G.day === 5 ? 'SATURDAY. no work. (Greg may disagree.) take the bus to the beach.' : 'SUNDAY. the last free day. bed when you\'re ready — monday is coming.', 650, 15, 'bold'), 16, 510, 15, INK, 'left', FONT_UI, 'bold');
    txt(fit(G.pay ? `last pay: $${G.pay.net.toFixed(2)} for ${G.pay.hrs.toFixed(1)}h. balance: $${G.money.toFixed(2)}.` : `balance: $${G.money.toFixed(2)}`, 650, 15), 16, 536, 15, INK, 'left', FONT_UI);
  } else {
    txt(fit(`INBOX: ${G.tasks.length} task${G.tasks.length === 1 ? '' : 's'}${t0 ? ` — next up: "${t0.name}"` : ' — inbox zero. it feels like a trap.'}`, 650, 15, 'bold'), 16, 510, 15, INK, 'left', FONT_UI, 'bold');
    txt(fit(nm ? `NEXT MEETING: ${fmtTime(nm.t)} "${nm.title}" — ${isOfficeDay() ? ROOMNAME[nm.room] : 'Hudl call (from anywhere)'}` : 'NEXT MEETING: none. suspicious.', 650, 15), 16, 536, 15, INK, 'left', FONT_UI);
  }
  let hint;
  if (isWeekend()) hint = 'front door → bus → the Beach. or stay in. nobody can make you. (they can.)';
  else if (G.time < 9 * 60 && isOfficeDay() && !G.today.arrived) hint = 'be at your desk on floor 3 by 9:00 — front door → bus → office → elevator.';
  else if (G.time < 9 * 60 + 30 && !isOfficeDay() && !G.today.loggedIn) hint = 'work from home: log on to the laptop by 9:00.';
  else if (G.time >= 17 * 60) hint = G.day === 4 ? 'payday is at 5pm on friday. then: the weekend.' : 'you can go home now. sleep in your bed after 6pm.';
  else if (!isOfficeDay()) hint = 'keep working on the laptop or Greg will call. lunch is 12–1.';
  else hint = 'work hours 9–5, lunch 12–1. be seen working or Greg will call. keep your body alive.';
  txt(fit(hint, 650, 14), 16, 562, 14, '#5a554c', 'left', FONT_HAND);
  txt('payday: friday 5pm · $31.50/h logged · lateness is docked', 16, 585, 12, '#8a857a', 'left', FONT_HAND);
  button(682, 494, 78, 92, !SND.on ? 'sound: off' : SND.running ? 'sound: on' : 'tap for sound', () => SND.toggle(), { size: 13 });
  button(770, 494, 176, 44, 'check phone', openPhone, { size: 15, bold: true });
  button(770, 543, 176, 43, 'doomscroll', () => openMini('scroll'), { size: 15, bold: true });
}

function openPhone() {
  const ms = G.meetings.slice().sort((a, b) => a.t - b.t).map(m => `${fmtTime(m.t)}  ${m.title} — ${isOfficeDay() ? ROOMNAME[m.room] : 'call'}${m.state === 'done' ? '  ✓' : m.state === 'missed' ? '  ✗ missed' : ''}`);
  const ts = G.tasks.map(t => `• ${t.name}${t.progress ? ' (half done)' : ''}`);
  ask('Phone', `TODAY (${DAYS[G.day]}, ${isWeekend() ? 'weekend' : isOfficeDay() ? 'office' : 'work from home'}) · work hours 9–5 · lunch 12–1\nhours logged this week: ${(G.weekMins / 60).toFixed(1)} / 35 · late: ${G.lateMins} min\n${ms.join('\n') || '(no meetings. it\'s the weekend.)'}\n\nTASKS\n${ts.join('\n') || '• none. suspicious.'}\n\nPEOPLE${G.hrWarn ? ` (HR warnings: ${G.hrWarn}/3)` : ''}\n${Object.keys(G.met || {}).map(k => `${personName(k).split(' (')[0]} ${relWord(rel(k))}`).join(' · ') || 'you haven\'t really talked to anyone. classic.'}\n\nbattery: 14%. it is always 14%.`, [
    { label: 'put phone away', fn: () => { } },
  ]);
}

function drawCaption() {
  if (!caption) return;
  const age = (performance.now() - caption.t) / 1000;
  const life = 4 + caption.text.length / 22;
  if (age > life) { caption = null; return; }
  ctx.save();
  ctx.globalAlpha = age > life - 0.6 ? (life - age) / 0.6 : 1;
  const lines = wrap(caption.text, 820, 19, FONT_UI, 'bold');
  const base = (G && G.talk ? 375 : 470) - (lines.length - 1) * 24;
  lines.forEach((l, i) => otxt(l, W / 2, base + i * 24, 19));
  ctx.restore();
}

function drawFloaters() {
  const now = performance.now();
  floaters = floaters.filter(f => now - f.t < 1400);
  for (const f of floaters) {
    const a = (now - f.t) / 1400, i = STATK.indexOf(f.k);
    ctx.save(); ctx.globalAlpha = 1 - a;
    otxt(`${f.v > 0 ? '+' : ''}${Math.round(f.v)}`, 250 + i * 140 + 100, 90 + a * 30, 16, f.k === 'energy' ? (f.v > 0 ? '#bfe3a8' : '#f2a28f') : (f.v > 0 ? '#f2a28f' : '#bfe3a8'));
    ctx.restore();
  }
}

function drawModal(m) {
  btns = [];
  ctx.fillStyle = 'rgba(30,28,25,0.45)'; ctx.fillRect(0, 0, W, H);
  btns.push({ x: 0, y: 0, w: W, h: H, fn: null }); // block clicks behind
  const mw = 680, x = (W - mw) / 2;
  const hasP = !!m.portrait;
  const textX = x + (hasP ? 150 : 22), textW = mw - (hasP ? 172 : 44);
  const optH = 44, oh = m.options.length * (optH + 8);
  let size = 17, lines, textH, mh;
  do {
    lines = wrap(m.text, textW, size);
    textH = Math.max(hasP ? 140 : 0, lines.length * size * 1.3 + 10);
    mh = 40 + 16 + textH + oh + 12;
    size--;
  } while (mh > H - 16 && size > 11);
  size++;
  const y = Math.max(8, (H - mh) / 2);
  rect(x + 8, y + 10, mw, mh, 'rgba(0,0,0,0.35)', null);
  rect(x, y, mw, mh, '#f4f1ea', INK, 3);
  rect(x, y, mw, 34, '#5d6d7e', INK, 3);
  txt(m.title, x + 14, y + 23, 15, '#f4f1ea', 'left', FONT_UI, 'bold');
  ['#c8553d', '#e3b23c', '#7fb069'].forEach((c, i) => ell(x + mw - 22 - i * 20, y + 17, 6, 6, c, INK, 1.5));
  if (hasP) portrait(m.portrait, x + 16, y + 48, 120, 120);
  lines.forEach((l, i) => txt(l, textX, y + 64 + i * size * 1.3, size, INK, 'left'));
  let by = y + 40 + 16 + textH;
  m.options.forEach(op => {
    button(x + 22, by, mw - 44, optH, op.label, () => {
      const idx = queue.indexOf(m); if (idx >= 0) queue.splice(idx, 1);
      if (op.fn) op.fn();
    }, { size: 15 });
    by += optH + 8;
  });
}

function drawTitle() {
  rect(-5, -5, W + 10, H + 10, '#d9d3c2', null);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip();
  // a tired person at a desk, under a light
  poly([[560, 0], [640, 0], [800, 420], [400, 420]], 'rgba(255,255,220,0.25)', null);
  rect(380, 410, 460, 12, '#b8a07a', INK, 3);
  line(400, 422, 400, 560, INK, 5); line(820, 422, 820, 560, INK, 5);
  person(620, 560, Object.assign({}, CAST.you, { face: 'tired', seed: 2, h: 1.25 }));
  rect(420, 300, 130, 110, '#2f3338', INK, 3); rect(428, 308, 114, 80, '#a8c8d8', null);
  txt('47 unread', 485, 352, 14, '#24425a', 'center', FONT_UI, 'bold');
  mug(760, 410, '#c96a50');
  ctx.restore();
  otxt('PER MY LAST EMAIL', 40, 110, 58, '#f4f1ea', INK, 'left');
  txt('a satirical survival game about the modern workplace', 44, 146, 18, INK, 'left', FONT_HAND);
  const intro = 'survive one week at SYNERGEX. the work is easy. everything else is not. keep your hunger, energy, stress, pee and poop under control. sit through meetings. answer the calls. use the AI (or don\'t). don\'t let anyone take the credit. on friday, Greg will decide what it all meant.';
  wrap(intro, 330, 15).forEach((l, i) => txt(l, 44, 190 + i * 21, 15, INK));
  button(44, 430, 240, 60, 'clock in', () => { startDay(); }, { size: 22, bold: true, fill: '#fff2a8' });
  txt('tap / click to move and interact', 44, 520, 13, '#5a554c', 'left', FONT_HAND);
}

function drawDayCard() {
  rect(-5, -5, W + 10, H + 10, '#141312', null);
  otxt(DAYS[G.day], W / 2, 230, 64, '#f4f1ea', '#141312');
  txt(isWeekend() ? 'the weekend' : isOfficeDay() ? 'office day' : 'work from home day', W / 2, 275, 20, '#bdb6a6', 'center', FONT_HAND);
  const extra = G.passedOut ? `you fell asleep in the ${G.passedOut} last night. you wake up at home somehow. there is a lanyard imprint on your face.` : DAY_FLAVOUR[G.day];
  wrap(extra, 640, 17).forEach((l, i) => txt(l, W / 2, 330 + i * 24, 17, '#e9e4d6', 'center'));
  txt(`day ${G.day + 1} of 7`, W / 2, 420, 14, '#7f786b', 'center');
  button(W / 2 - 110, 450, 220, 54, 'wake up', () => { G.passedOut = null; wakeUp(); }, { size: 19, bold: true });
}

function drawEnd() {
  rect(-5, -5, W + 10, H + 10, '#d9d3c2', null);
  const [title, body] = G.lotto ? outcome() : (G.verdict || outcome());
  txt(G.lotto ? 'YOU WON THE LOTTO' : G.ended === 'fired' ? 'TERMINATED · EFFECTIVE IMMEDIATELY' : G.ended === 'quit' ? 'RESIGNATION · EFFECTIVE IMMEDIATELY' : 'END OF THE WEEK · PERFORMANCE REVIEW', 40, 60, 16, '#5a554c', 'left', FONT_UI, 'bold');
  wrap(title, 600, 34, FONT_UI, 'bold').forEach((l, i) => otxt(l, 40, 105 + i * 40, 34, '#f4f1ea', INK, 'left'));
  const weekend = G.lotto || G.ended ? '' : G.flags.beach ? ' you went to the beach on the weekend. for a few hours, you were a person. then it was sunday night.' : ' you spent the weekend thinking about work. then it was sunday night.';
  wrap(body + weekend + (G.lotto || G.ended ? '' : ' the alarm is set for monday.'), 560, 16).forEach((l, i) => txt(l, 40, 182 + i * 22, 16, INK));
  const stats = [
    G.pay ? `pay: $${G.pay.net.toFixed(2)} net for ${G.pay.hrs.toFixed(1)}h logged (+${G.pay.overtime.toFixed(1)}h unpaid overtime)` : `hours logged: ${(G.weekMins / 60).toFixed(1)}h (payroll never ran)`,
    `tasks done: ${G.done} (most of them took 4 minutes)`,
    `visibility: ${G.vis}`,
    `AI usage: ${aiPct()}%  ·  AI incidents: ${G.aiMess}`,
    `credit stolen from you: ${G.stolen}`,
    `people: ${friends().length} friends, ${enemies().length} enemies · acts of rebellion: ${G.rogue} · HR warnings: ${G.hrWarn}`,
    `accidents: ${G.accidents}  ·  breakdowns: ${G.breakdowns}`,
    `money left: $${G.money.toFixed(2)}`,
  ];
  stats.forEach((s, i) => txt(s, 40, 318 + i * 21, 15, '#3d3a35', 'left', FONT_HAND));
  person(800, 540, Object.assign({}, CAST.Greg, { seed: 3, h: 1.4 }));
  rect(650, 120, 260, 60, '#fbf8f0', INK, 2.5);
  txt('"great chat!"', 780, 157, 20, INK, 'center', FONT_HAND);
  button(40, 486, 260, 56, 'clock in again', () => { newGame(); G.mode = 'title'; }, { size: 19, bold: true, fill: '#fff2a8' });
}

function render() {
  beginFrame();
  btns = [];
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  if (G.mode === 'title') drawTitle();
  else if (G.mode === 'daycard') drawDayCard();
  else if (G.mode === 'end') drawEnd();
  else {
    if (G.talk) { drawPanel(); drawTalk(); } else drawWorld();
    drawHUD();
    if (G.talk) { } else if (G.mini) drawMini(); else drawPanel();
    drawCaption();
    drawFloaters();
    if (queue.length) drawModal(queue[0]);
  }
  drawGrain();
}

function frame(now) {
  update(now);
  render();
  requestAnimationFrame(frame);
}
newGame();
requestAnimationFrame(frame);
