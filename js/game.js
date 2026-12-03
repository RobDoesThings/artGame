'use strict';
// ---------------------------------------------------------------------------
// Game: state, the clock, your body, work, meetings, power grabs, rendering.
// ---------------------------------------------------------------------------
const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];
const DAYTYPE = ['office', 'wfh', 'office', 'office', 'wfh'];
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
    lastEvent: 0, lastLaptop: 0, inMeeting: null, elevFrom: 'lobby', reviewed: false,
  };
}

// --- helpers ------------------------------------------------------------------
function isOfficeDay() { return DAYTYPE[G.day] === 'office'; }
function isWorkHours() { return G.time >= 9 * 60 && G.time < 17 * 60 + 30; }
function openTasks() { return G.tasks; }
function aiPct() { const tot = G.ai + G.manual; return tot ? Math.round(100 * G.ai / tot) : 0; }
function sceneName() { return SCENES[G.scene].name; }
function currentMeetingIn(room) { return G.inMeeting && G.inMeeting.room === room && !G.inMeeting.call ? G.inMeeting : null; }

function say(text) { if (text) caption = { text, t: performance.now() }; }
function ask(title, text, options, o = {}) {
  const m = { title, text, options, portrait: o.portrait };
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
  if (isWorkHours()) st += 0.02 + 0.008 * G.tasks.length;
  if (G.scene === 'home' && !isWorkHours()) st -= 0.06;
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
  if (!o.call && (G.s.pee > 70 || G.s.poop > 70)) {
    opts[3] = { label: 'excuse yourself to use the toilet', fn: () => {
      G.s.pee = 0; if (G.s.poop > 70) G.s.poop = 0;
      const t = addTask(); say(`you leave for 4 minutes. when you get back, you have been assigned "${t.name}". never leave a meeting.`);
    } };
  }
  return opts;
}

function runMeeting(m, o) {
  G.inMeeting = m; m.call = !!o.call;
  selected = null;
  const rounds = m.dur >= 45 ? 3 : 2;
  const per = Math.floor(m.dur / (rounds + 1));
  let i = 0;
  const step = () => {
    if (i >= rounds) return finish();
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
    G.inMeeting = null; m.state = 'done';
    const outs = [
      () => { const t = addTask(); return `meeting over. action item: you now own "${t.name}".`; },
      () => 'the meeting ends. it is agreed that there should be a follow-up meeting.',
      () => 'the meeting ends 6 minutes early. nobody knows what to do with this time. everyone just stands there.',
      () => `${m.host} sends notes afterwards. the notes are longer than the meeting.`,
      () => { if (chance(0.5)) G.stolen++; return 'Brad says "great meeting, everyone" as if he ran it. maybe he did. maybe he always does.'; },
    ];
    say(pick(outs)());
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
  if (t >= 12 * 60 + 30 && once('lunch')) say('it\'s lunchtime. nobody takes lunch. they eat at their desks, angrily, in front of spreadsheets.');
  if (t >= 17 * 60 + 30 && once('leave')) say('people start leaving, one by one, without saying goodbye. a light turns itself off. you can go home now.');
  if (t >= 22 * 60 && G.scene !== 'home' && once('late')) say('it\'s 10pm. you should probably go home. the building is making noises.');
  if (G.day === 4 && t >= 16 * 60 + 30 && !G.reviewed && !G.inMeeting) { G.reviewed = true; performanceReview(); }
  if (t >= 23 * 60 + 30 && once('passout')) passOut();
}

const EVENTS = [
  { w: 3, ok: () => G.tasks.length > 0, run: evBradTake },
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
  if (!isOfficeDay() && !G.jiggler && G.time - G.lastLaptop > 80) {
    G.lastLaptop = G.time;
    ask('Hudl', `Greg: "hey! you\'re showing as \'away\' 👀 just checking in!! no pressure!!"${whereNote()}`, [
      { label: '"was on a call!"', fn: () => { fx({ stress: 4 }); say('you were not on a call. you were living your life. that\'s not allowed between 9 and 5.'); } },
      { label: 'wiggle the mouse aggressively', fn: () => { fx({ vis: -1, stress: 2 }); say('you wiggle the mouse. your status goes green. green means "alive". barely.'); } },
    ], { portrait: 'Greg' });
    return;
  }
  if (G.time - G.lastEvent < 25) return;
  if (!chance(1 / 30)) return;
  G.lastEvent = G.time;
  const ok = EVENTS.filter(e => e.ok());
  let r = rand() * ok.reduce((a, e) => a + e.w, 0);
  for (const e of ok) { r -= e.w; if (r <= 0) { e.run(); return; } }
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
    { label: 'answer', fn: () => { const m = rint(15, 35); advanceTime(m); fx({ stress: 5, vis: 2 }); say(pick(CALL_LINES).replace('{who}', who) + ` (${m} minutes)`); } },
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
  G.lastLaptop = G.time;
  const t = G.tasks[0];
  const acts = [];
  if (t) {
    acts.push({ label: `work on "${t.name}" (20m)`, fn: () => {
      advanceTime(20); G.lastLaptop = G.time;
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
      advanceTime(2); G.lastLaptop = G.time;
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
    acts.push({ label: 'ask Greg for more work', fn: () => { addTask(); addTask(); act(5, { vis: 3, stress: 4 }, 'you ask for more work. Greg looks at you like you\'ve shown him a magic trick. you get two tasks. you get no raise.'); } });
    acts.push({ label: 'look busy (15m)', fn: () => act(15, { vis: 1, stress: -2 }, 'you open a spreadsheet and scroll it with a serious face. you\'re very good at this. it\'s your real job.') });
  }
  acts.push({ label: 'check Hudl messages (10m)', fn: () => { G.lastLaptop = G.time + 10; act(10, { stress: 2 }, pick(HUDL_MSGS)); } });
  acts.push({ label: 'scroll LinkedUp (15m)', fn: () => act(15, { stress: -5, energy: -2 }, 'LinkedUp: ' + pick(LINKEDUP_POSTS)) });
  if (G.time >= 17 * 60 + 30 && G.time < 22 * 60 && !home) {
    acts.push({ label: 'stay late to be seen (60m)', fn: () => act(60, { vis: 4, stress: 8, energy: -6 }, 'you stay late so people can see you staying late. nobody is here to see it. the cleaner sees it. the cleaner is not impressed.') });
  } else if (home && !isWorkHours()) {
    acts.push({ label: 'watch a video about productivity (20m)', fn: () => act(20, { stress: -3, energy: -3 }, 'you watch a 20-minute video about not wasting time. it has a sponsor segment about a to-do app.') });
  }
  if (home && !isOfficeDay() && isWorkHours() && acts.length < 5) acts.push({ label: 'join a call from bed (10m)', fn: () => act(10, { stress: -2, energy: 2, vis: 1 }, 'you take a call lying down with your camera angled at the ceiling. you say "great point" twice. nobody can tell.') });
  return acts.slice(0, 5);
}

function bradActions() {
  return [
    { label: 'ask what he\'s working on', fn: () => act(2, { stress: 2 }, 'he says "my personal brand, mostly." he is very honest about it. that\'s the scary part.') },
    { label: 'compliment his LinkedUp post', fn: () => { G.bradHostile = false; act(2, { vis: 1, stress: 3 }, 'his post is about how he "built" the thing you built. you say "great post". he says "thanks, it\'s about you, kind of".'); } },
    { label: 'confront him about credit', fn: () => G.stolen > 0
      ? act(3, { vis: 2, stress: 9 }, 'you confront him. he says "we\'re all one team" and walks straight to Greg to say he\'s "a team player". it works.')
      : act(2, { stress: 2 }, 'he hasn\'t stolen anything yet. he looks at you like a man browsing a menu.') },
  ];
}
function tylerActions() {
  const acts = [
    { label: 'ask how he\'s doing', fn: () => act(2, { stress: 3 }, 'he says he finished all his tasks at 9:04 using OfficeBrain™. he is 22. he earns more than you. he calls you "boss" ironically.') },
  ];
  if (G.tasks.length) acts.push({ label: 'ask him to help with a task', fn: () => {
    const t = G.tasks[0];
    let msg = `Tyler types "${t.name}" into OfficeBrain™ and hits enter. it\'s done.` + completeTask(t, true);
    if (chance(0.5)) { G.stolen++; msg += ' he puts it in his weekly update under "my wins".'; }
    act(3, { stress: 2 }, msg);
  } });
  acts.push({ label: 'ask him what OfficeBrain™ actually is', fn: () => act(2, {}, 'he says "it\'s like, a vibe, but for work." you nod. it\'s the clearest explanation anyone has given.') });
  return acts;
}
function gregActions() {
  return [
    { label: 'ask for feedback (5m)', fn: () => act(5, { vis: 1, stress: 3 }, 'he says "keep doing what you\'re doing, but more. and different." you write it down. it means nothing in ink too.') },
    { label: 'ask for a raise', fn: () => act(3, { stress: 6 }, 'he says "let\'s circle back after the reorg." there is always a reorg. the reorg is a circle.') },
    { label: 'pitch him an idea involving AI', fn: () => { const t = addTask(); act(4, { vis: 4, ai: 1, stress: 2 }, `his eyes light up. "love it. write it up." you now own "${t.name}". your idea was never mentioned again.`); } },
  ];
}

// --- moving around --------------------------------------------------------------------------
function goScene(id) {
  const prev = G.scene;
  if (id === 'elevator') { G.elevFrom = prev; G.today.elevNpc = chance(0.4); }
  G.scene = id;
  const hs = SCENES[id].hotspots();
  const PREF = { elevator: /elevator/i, bus: /street|front door/i, dairy: /street/i, lobby: /street/i };
  const back = hs.find(h => h.exit === prev) || (PREF[prev] ? hs.find(h => PREF[prev].test(h.label)) : null);
  player.x = player.tx = back ? back.walkX : 480;
  player.onArrive = null; selected = null;
  if (SCENES[id].enter) SCENES[id].enter(prev);
}
function catchBus(from) {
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
  if (G.day > 0 && G.tasks.length) G.s.stress = clamp(G.s.stress + G.tasks.length * 3, 0, 90);
  G.time = 7 * 60 - 2;
  G.scene = 'home'; player.x = player.tx = 200; player.onArrive = null; selected = null;
  G.today = {}; G.wet = false;
  G.lastEvent = 9 * 60; G.lastLaptop = 9 * 60;
  for (let i = 0; i < 3; i++) addTask();
  if (G.day === 2) G.money += 12.4;
  G.meetings = makeSchedule(G.day);
  queue = []; caption = null;
  G.mode = 'daycard';
}
function wakeUp() {
  G.mode = 'play';
  ask('6:58am', 'the alarm goes off. it is the same alarm it has always been. ' + (isOfficeDay() ? 'it\'s an office day. be at your desk (floor 3) by 9.' : 'it\'s a work-from-home day. your laptop is 2 metres from your bed. so is your job.'), [
    { label: 'get up', fn: () => say(G.day === 2 ? 'payday! $1,840 in. rent $1,827.60 out. you are $12.40 richer. treat yourself to most of a pie.' : 'you get up. your knees make a sound. you\'re not sure which one.') },
    { label: 'snooze (15m)', fn: () => { advanceTime(15); fx({ energy: 4, stress: 2 }); say('you snooze. the next 15 minutes feel like 15 seconds. that\'s how time works now.'); } },
  ]);
}
function sleepNight() {
  selected = null;
  if (G.day >= 4) { performanceReview(); return; }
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
  if (G.day >= 4) return performanceReview();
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
    { label: 'see how it went', fn: () => { G.mode = 'end'; } },
  ], { first: true, portrait: 'Greg' });
}

function outcome() {
  const ai = aiPct();
  if (G.lotto) return ['RESIGNED (LOTTO)', 'you quit from the dairy. the dairy guy shakes your hand. it\'s the first meaningful handshake of your career. OfficeBrain™ takes over your tasks. nobody notices for six weeks.'];
  if (G.accidents >= 3) return ['HR WOULD LIKE A CHAT', 'it\'s about "the carpet". it\'s about several carpets. you are moved to a "remote-first" role, which means you are never invited back. honestly? it\'s fine.'];
  if (G.vis >= 35 && ai >= 50) return ['PROMOTED: HEAD OF AI TRANSFORMATION', 'you now have 14 direct reports and none of them know what they do. neither do you. you have a standing desk. you sit at it.'];
  if (G.stolen >= 6) return ['BRAD GOT PROMOTED', 'Brad has been promoted to Director of Impact. his LinkedUp post thanks "the team". you are the team. you also now report to Brad.'];
  if (G.done >= 14 && G.vis < 20) return ['ROLE MADE REDUNDANT', 'you did all your work. that was the problem. your tasks have been absorbed by OfficeBrain™, which does them worse. nobody has noticed. you will be paid until the end of the month.'];
  if (ai < 30) return ['"NEEDS TO LEAN INTO AI MORE"', 'Greg says your work is "solid, but very human". you are put on a Performance Improvement Plan. the plan was written by OfficeBrain™. it has emojis.'];
  if (G.breakdowns >= 2) return ['"HAS SHOWN GREAT RESILIENCE"', 'Greg praises your "resilience". you are given a free mindfulness app and an extra 4 meetings a week to "check in on your wellbeing".'];
  return ['MEETS EXPECTATIONS', 'raise: 1.5%. inflation: 4%. you are, mathematically, being paid less to keep doing this. see you monday. the alarm is already set.'];
}

// --- input --------------------------------------------------------------------------------------
function onWorldClick(x, y) {
  if (!G || G.mode !== 'play' || queue.length) return;
  if (y < 70 || y > 480) return;
  const hs = SCENES[G.scene].hotspots();
  for (let i = hs.length - 1; i >= 0; i--) {
    const h = hs[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y - 26 && y <= h.y + h.h) {
      selected = null;
      walkTo(h.walkX, () => {
        if (h.exit) { advanceTime(1); goScene(h.exit); }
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
  const dx = player.tx - player.x;
  if (Math.abs(dx) > 2) {
    const step = Math.sign(dx) * Math.min(Math.abs(dx), 320 * dt * (G.s.energy < 20 ? 0.6 : 1));
    player.x += step; player.dir = Math.sign(dx); player.walk += dt * 12;
  } else {
    player.x = player.tx; player.walk = 0;
    if (player.onArrive) { const cb = player.onArrive; player.onArrive = null; cb(); }
  }
  acc += dt;
  while (acc >= SEC_PER_MIN && G.mode === 'play' && !queue.length) { acc -= SEC_PER_MIN; minuteTick(false); }
  if (queue.length) acc = 0;
}

// --- rendering --------------------------------------------------------------------------------------
function playerFace() {
  if (G.wet) return 'wide';
  if (G.s.stress > 75) return 'wide';
  if (G.s.energy < 25) return 'tired';
  return 'blank';
}

function drawWorld() {
  const sc = SCENES[G.scene];
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 70, W, 410); ctx.clip();
  sc.draw();
  sc.npcs();
  // hotspot labels
  const hs = sc.hotspots();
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
  person(player.x, FEET + 6, Object.assign({}, CAST.you, { walk: player.walk, dir: player.dir, face: playerFace(), wet: G.wet, bob, seed: 1, holding: G.s.energy < 35 ? 'coffee' : null }));
  // light/time tint
  const t = G.time;
  if (t >= 18 * 60 || t < 7 * 60) { ctx.fillStyle = t >= 20 * 60 ? 'rgba(20,30,70,0.28)' : 'rgba(200,110,60,0.13)'; ctx.fillRect(0, 70, W, 410); }
  if (G.s.stress > 85) { ctx.fillStyle = `rgba(160,20,20,${0.08 + Math.sin(performance.now() / 200) * 0.04})`; ctx.fillRect(0, 70, W, 410); }
  if (G.s.energy < 15) { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, 70, W, 410); }
  // scene name tag
  setFont(14, FONT_UI, 'bold');
  rect(10, 80, ctx.measureText(sc.name.toUpperCase()).width + 26, 26, INK, null);
  txt(sc.name.toUpperCase(), 22, 98, 14, '#f4f1ea', 'left', FONT_UI, 'bold');
  ctx.restore();
}

function drawHUD() {
  rect(-5, -5, W + 10, 77, '#e9e4d6', null);
  line(-5, 70, W + 5, 70, INK, 3);
  txt(`${DAYS[G.day].slice(0, 3)} ${fmtTime(G.time)}`, 14, 40, 30, INK, 'left', FONT_UI, 'bold');
  txt(`${isOfficeDay() ? 'OFFICE DAY' : 'WORK FROM HOME'} · $${G.money.toFixed(2)}`, 15, 61, 13, '#5a554c', 'left', FONT_UI, 'bold');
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
  txt(`TASKS ${G.tasks.length} · DONE ${G.done} · VISIBILITY ${G.vis} · AI USE ${aiPct()}% · CREDIT STOLEN ${G.stolen}${G.wet ? ' · TROUSERS: COMPROMISED' : ''}`, 250, 61, 12, '#5a554c', 'left', FONT_UI, 'bold');
}

function drawPanel() {
  rect(-5, 480, W + 10, 125, '#e9e4d6', null);
  line(-5, 481, W + 5, 481, INK, 3);
  if (selected && !player.onArrive) {
    const acts = selected.actions().concat([{ label: 'never mind', fn: () => { selected = null; } }]);
    const cols = 3, bw = 302, bh = 46;
    acts.slice(0, 6).forEach((a, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      button(12 + c * (bw + 14), 492 + r * (bh + 10), bw, bh, a.label, () => { a.fn(); if (a.label === 'never mind') selected = null; }, { disabled: a.disabled, size: 14 });
    });
    return;
  }
  const nm = nextMeeting();
  const t0 = G.tasks[0];
  txt(`INBOX: ${G.tasks.length} task${G.tasks.length === 1 ? '' : 's'}${t0 ? ` — next up: "${t0.name}"` : ' — inbox zero. it feels like a trap.'}`, 16, 510, 15, INK, 'left', FONT_UI, 'bold');
  txt(nm ? `NEXT MEETING: ${fmtTime(nm.t)} "${nm.title}" — ${isOfficeDay() ? ROOMNAME[nm.room] : 'Hudl call (from anywhere)'}` : 'NEXT MEETING: none. suspicious.', 16, 536, 15, INK, 'left', FONT_UI);
  let hint;
  if (G.time < 9 * 60 && isOfficeDay() && !G.today.arrived) hint = 'get to your desk on floor 3 by 9:00 — front door → bus → office → elevator.';
  else if (G.time >= 17 * 60 + 30) hint = G.day === 4 ? 'the week is nearly over.' : 'you can go home and sleep now (bed, after 6pm).';
  else if (!isOfficeDay()) hint = 'work from home: use the laptop. don\'t show as "away".';
  else hint = 'tap things to walk over and do stuff. tap doors to leave. keep your body alive.';
  txt(hint, 16, 562, 14, '#5a554c', 'left', FONT_HAND);
  txt('do tasks · survive meetings · don\'t let anyone take the credit', 16, 585, 12, '#8a857a', 'left', FONT_HAND);
  button(770, 494, 176, 92, 'check phone (calendar + tasks)', openPhone, { size: 15, bold: true });
}

function openPhone() {
  const ms = G.meetings.slice().sort((a, b) => a.t - b.t).map(m => `${fmtTime(m.t)}  ${m.title} — ${isOfficeDay() ? ROOMNAME[m.room] : 'call'}${m.state === 'done' ? '  ✓' : m.state === 'missed' ? '  ✗ missed' : ''}`);
  const ts = G.tasks.map(t => `• ${t.name}${t.progress ? ' (half done)' : ''}`);
  ask('Phone', `TODAY (${DAYS[G.day]}, ${isOfficeDay() ? 'office' : 'work from home'})\n${ms.join('\n')}\n\nTASKS\n${ts.join('\n') || '• none. suspicious.'}\n\nbattery: 14%. it is always 14%.`, [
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
  const base = 470 - (lines.length - 1) * 24;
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
  txt(isOfficeDay() ? 'office day' : 'work from home day', W / 2, 275, 20, '#bdb6a6', 'center', FONT_HAND);
  const extra = G.passedOut ? `you fell asleep in the ${G.passedOut} last night. you wake up at home somehow. there is a lanyard imprint on your face.` : DAY_FLAVOUR[G.day];
  wrap(extra, 640, 17).forEach((l, i) => txt(l, W / 2, 330 + i * 24, 17, '#e9e4d6', 'center'));
  txt(`day ${G.day + 1} of 5`, W / 2, 420, 14, '#7f786b', 'center');
  button(W / 2 - 110, 450, 220, 54, 'wake up', () => { G.passedOut = null; wakeUp(); }, { size: 19, bold: true });
}

function drawEnd() {
  rect(-5, -5, W + 10, H + 10, '#d9d3c2', null);
  const [title, body] = outcome();
  txt('PERFORMANCE REVIEW', 40, 60, 16, '#5a554c', 'left', FONT_UI, 'bold');
  wrap(title, 600, 34, FONT_UI, 'bold').forEach((l, i) => otxt(l, 40, 105 + i * 40, 34, '#f4f1ea', INK, 'left'));
  wrap(body, 560, 17).forEach((l, i) => txt(l, 40, 190 + i * 24, 17, INK));
  const stats = [
    `tasks done: ${G.done} (most of them took 4 minutes)`,
    `visibility: ${G.vis}`,
    `AI usage: ${aiPct()}%  ·  AI incidents: ${G.aiMess}`,
    `credit stolen from you: ${G.stolen}`,
    `accidents: ${G.accidents}  ·  breakdowns: ${G.breakdowns}`,
    `money left: $${G.money.toFixed(2)}`,
  ];
  stats.forEach((s, i) => txt(s, 40, 330 + i * 22, 15, '#3d3a35', 'left', FONT_HAND));
  person(800, 540, Object.assign({}, CAST.Greg, { seed: 3, h: 1.4 }));
  rect(650, 120, 260, 60, '#fbf8f0', INK, 2.5);
  txt('"great chat!"', 780, 157, 20, INK, 'center', FONT_HAND);
  button(40, 480, 260, 56, 'clock in again', () => { newGame(); G.mode = 'title'; }, { size: 19, bold: true, fill: '#fff2a8' });
}

function render() {
  beginFrame();
  btns = [];
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  if (G.mode === 'title') drawTitle();
  else if (G.mode === 'daycard') drawDayCard();
  else if (G.mode === 'end') drawEnd();
  else {
    drawWorld();
    drawHUD();
    drawPanel();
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
