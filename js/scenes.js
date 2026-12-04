'use strict';
// ---------------------------------------------------------------------------
// Scenes. Each has draw(), npcs() and hotspots(). Hotspots either:
//   exit: '<scene>'  -> walk there and leave
//   go: fn          -> walk there and run fn
//   actions: fn     -> walk there and show an action menu
// Action helpers (act, fx, say, ...) live in game.js.
// ---------------------------------------------------------------------------
const FEET = 458;

function npcHere(who) {
  const t = G.time, office = isOfficeDay();
  switch (who) {
    case 'Brad': return t >= 8 * 60 + 20 && t < 18 * 60 + 30; // Brad "prefers the energy", even on WFH days
    case 'Tyler': return office && t >= 9 * 60 && t < 17 * 60;
    case 'Greg': return office && t >= 9 * 60 + 30 && t < 16 * 60;
    case 'Marguerite': return t >= 8 * 60 && t < 18 * 60;
    case 'Marketing': return office && t >= 11 * 60 + 30 && t < 14 * 60 + 30;
    case 'Cafe': return t >= 8 * 60 && t < 15 * 60;
    case 'Kev': return office && t >= 8 * 60 + 30 && t < 17 * 60;
    case 'Deborah': return office && t >= 9 * 60 + 45 && t < 16 * 60 + 30 && !G.inMeeting;
    case 'HR': return office && t >= 13 * 60 && t < 16 * 60 && !currentMeetingIn('big');
  }
  return true;
}

function buy(label, price, eff, mins, text) {
  return { label: `${label} ($${price.toFixed(2)})`, disabled: G.money < price, fn: () => { fx({ money: -price }); act(mins, eff, text); } };
}

function toiletActions(kind) {
  const home = kind === 'home';
  const PEE = { home: 'you pee. at home. in peace. this is what they took from you.', office: 'you pee. someone in the next stall is on a call. "yep, just multitasking."', beach: 'you pee in a public toilet with no door lock, holding the door shut with one foot. a core skill.' };
  const POOP = { home: 'you poop. it\'s the most productive thing you\'ll do today.', office: 'you poop. technically you are being paid for this. it\'s the best-paid thing you\'ll do all day.', beach: 'you poop at the beach toilet block. there is sand in places sand has no business being.' };
  return [
    { label: 'pee (2m)', fn: () => { act(2, {}, PEE[kind]); G.s.pee = 0; SND.sfx('flush'); } },
    { label: 'poop (8m)', fn: () => { act(8, {}, POOP[kind]); G.s.poop = 0; G.s.pee = 0; SND.sfx('flush'); } },
    home
      ? { label: 'shower (15m)', fn: () => act(15, { stress: -8, energy: 5 }, 'you stand in the shower until the hot water gives up. you relate to the hot water.') }
      : { label: 'sit on the closed lid and doomscroll', fn: () => { fx({ stress: -3 }); openMini('scroll'); } },
    { label: 'cry a little (5m)', fn: () => act(5, { stress: -10 }, 'you cry a little. it\'s efficient. you\'re back in 5. you even leave a little early.') },
  ];
}

const SCENES = {
  // ------------------------------------------------------------------ HOME
  home: {
    name: 'Studio Apartment',
    draw() {
      room('#c9b9a6', '#8c7a66', { baseboard: '#a8977f' });
      // damp patch
      ell(640, 110, 40, 18, 'rgba(120,110,80,0.18)', null);
      windowBox(120, 120, 170, 130, { city: true, blinds: 0.35 });
      bed(40, 260);
      fridge(360, 200, 80);
      counter(452, 150, 330);
      // kettle
      rect(480, 296, 40, 30, '#d8d8d0', INK, 2.5); line(520, 302, 530, 310, INK, 3); rect(492, 290, 16, 6, INK, null);
      mug(560, 322, '#c96a50');
      // desk + laptop
      desk(620, 150, 340, '#9c8466');
      poly([[650, 336], [730, 336], [722, 300], [658, 300]], '#3a3d44', INK, 2.5);
      rect(664, 305, 52, 26, G && isWorkHours() ? '#a8c8d8' : '#5c6a7a', null);
      officeChair(700, 432, '#59606b');
      door(782, 66, '#e9e3d6', 'bathroom', { y: 190 });
      door(872, 76, '#7a5a3d', 'front door', { y: 180, lines: true });
      // the plant is dying, like everything
      plant(612, 430, 0.6);
      txt('(dying)', 612, 370, 11, INK, 'center', FONT_HAND);
    },
    npcs() { },
    hotspots() {
      const night = G.time >= 18 * 60;
      return [
        { label: 'bed', x: 40, y: 320, w: 260, h: 110, walkX: 200, actions: () => [
          { label: night ? 'go to sleep' : 'go to sleep (only after 6pm. you are an adult.)', disabled: !night, fn: () => sleepNight() },
          { label: 'nap (30m)', fn: napHome },
          { label: 'doomscroll in bed', fn: () => openMini('scroll') },
          { label: 'lie down and stare at the ceiling (15m)', fn: () => act(15, { stress: -6 }, 'you lie down and look at the ceiling. there\'s a damp patch shaped like Greg.') },
        ] },
        { label: 'window', x: 120, y: 120, w: 170, h: 130, walkX: 205, actions: () => [
          { label: 'stare out the window (5m)', fn: () => act(5, { stress: -3 }, 'across the street, someone else is staring out of their window. you both look away.') },
        ] },
        { label: 'fridge', x: 360, y: 200, w: 80, h: 220, walkX: 400, actions: () => [
          G.fridge > 0
            ? { label: `eat leftover noodles (${G.fridge} left) (10m)`, fn: () => { G.fridge--; act(10, { hunger: -40, poop: 12, stress: -2 }, 'you eat cold noodles standing up. it\'s fine. it\'s all fine.'); } }
            : { label: 'eat a spoon of mayonnaise (1m)', fn: () => act(1, { hunger: -4, stress: 3 }, 'the fridge only has condiments. you eat a spoon of mayonnaise. you\'re not proud.') },
          { label: 'drink tap water (1m)', fn: () => act(1, { hunger: -2, pee: 10, stress: -1 }, 'you drink a glass of tap water. hydration is a personality now.') },
        ] },
        { label: 'kettle', x: 470, y: 285, w: 70, h: 45, walkX: 505, actions: () => [
          { label: 'make instant coffee (3m)', fn: () => act(3, { energy: 16, pee: 12, stress: 2 }, 'you make instant coffee. it tastes like a beige wall. it works.') },
        ] },
        { label: 'laptop', x: 640, y: 295, w: 100, h: 45, walkX: 690, actions: () => computerActions(true) },
        { label: 'bathroom', x: 782, y: 190, w: 66, h: 202, walkX: 815, actions: () => toiletActions('home') },
        { label: 'front door', x: 872, y: 180, w: 76, h: 212, walkX: 905, go: () => catchBus('home') },
      ];
    },
  },

  // ------------------------------------------------------------------ BUS
  bus: {
    name: 'Bus',
    draw() {
      room('#d8d2b5', '#6f6a5c', {});
      const sh = (performance.now() / 8) % 1200;
      // windows with moving city
      for (let i = 0; i < 4; i++) {
        const x = 40 + i * 230;
        rect(x, 110, 200, 130, skyCol(), INK, 3);
        ctx.save(); ctx.beginPath(); ctx.rect(x, 110, 200, 130); ctx.clip();
        for (let b = 0; b < 14; b++) {
          const bx = ((b * 137 - sh) % 1200 + 1200) % 1200 - 120 - i * 230 + 40;
          const bh = 40 + (b * 47) % 80;
          rect(x + bx - 40, 240 - bh, 60 + (b * 13) % 40, bh, skyCol() === '#2b3550' ? '#1d2233' : '#8f9aa1', 'rgba(0,0,0,0.4)', 1.5);
        }
        ctx.restore();
      }
      rect(-10, 250, 980, 14, '#b9b29a', INK, 2);
      // poles
      line(330, 70, 330, 392, '#e3b23c', 8); line(650, 70, 650, 392, '#e3b23c', 8);
      line(-10, 92, 970, 92, '#e3b23c', 6);
      // stop bell
      rect(708, 180, 26, 40, '#c8553d', INK, 2.5); txt('STOP', 721, 236, 11, INK, 'center', FONT_UI, 'bold');
      // seats
      for (let i = 0; i < 5; i++) {
        const x = 30 + i * 190;
        rect(x, 300, 110, 90, '#3d5a80', INK, 3);
        rect(x + 6, 372, 104, 36, '#46658c', INK, 3);
        for (let p = 0; p < 4; p++) ell(x + 20 + p * 24, 330 + (p % 2) * 20, 3, 3, '#e3b23c', null);
      }
    },
    npcs() {
      if (G.today.egg) person(445, FEET - 8, Object.assign({}, CAST.EggMan, { holding: 'egg', bob: Math.sin(performance.now() / 120) * 1.5 }));
    },
    hotspots() {
      const hs = [
        { label: 'stop bell', x: 700, y: 175, w: 44, h: 70, walkX: 720, actions: () => [
          { label: 'get off at: the Office', fn: () => rideBus('lobby') },
          { label: 'get off at: the Corner Dairy', fn: () => rideBus('dairy') },
          { label: 'get off at: the Beach', fn: () => rideBus('beach') },
          { label: 'get off at: Home', fn: () => rideBus('home') },
        ] },
        { label: 'window', x: 40, y: 110, w: 200, h: 130, walkX: 150, actions: () => [
          { label: 'stare out the window (5m)', fn: () => act(5, { stress: -3 }, 'you put your head on the window. it vibrates your thoughts out. good.') },
        ] },
      ];
      if (G.today.egg) hs.push({ label: 'man eating eggs', x: 410, y: 280, w: 70, h: 180, walkX: 520, actions: () => [
        { label: 'talk to him', fn: () => startTalk('EggMan') },
        { label: 'ask him to stop', fn: () => { G.today.egg = false; act(1, { stress: 3 }, 'he stops. he moves to the back. you can still hear the eggs.'); } },
        { label: 'accept an egg', fn: () => act(2, { hunger: -12, poop: 6, stress: 2 }, 'he hands you an egg without a word. it\'s warm. you eat it. you\'re part of this now.') },
      ] });
      return hs;
    },
  },

  // ------------------------------------------------------------------ LOBBY
  lobby: {
    name: 'Lobby',
    draw() {
      room('#d9cdb8', '#b8ad98', { tiles: true });
      txt('SYNERGEX', 480, 130, 44, '#6d7f74', 'center', FONT_UI, 'bold');
      txt('global solutions for global solutions', 480, 152, 13, '#6d7f74', 'center', FONT_HAND);
      ceilLight(250); ceilLight(700);
      // revolving door / street
      rect(20, 170, 110, 222, '#b9ccd2', INK, 3); line(75, 170, 75, 392, INK, 3); line(20, 280, 130, 280, INK, 2);
      // the art
      rect(820, 180, 110, 110, '#e8e4da', INK, 3); rect(842, 202, 66, 66, '#3e6e9a', null);
      txt('"Disruption"', 875, 306, 12, INK, 'center', FONT_HAND);
      plant(180, 430, 1.1);
      // reception desk
      if (npcHere('Marguerite')) person(410, 400, Object.assign({}, CAST.Marguerite, { bob: Math.sin(performance.now() / 700) }));
      poly([[300, 330], [520, 330], [530, 430], [290, 430]], '#6d7f74', INK, 3);
      rect(290, 322, 240, 12, '#e5dccb', INK, 2.5);
      txt('RECEPTION', 410, 390, 14, '#e5dccb', 'center', FONT_UI, 'bold');
      // speed gates
      for (let i = 0; i < 3; i++) { rect(570 + i * 34, 340, 14, 90, '#9a9a9a', INK, 2); }
      // elevator
      rect(660, 168, 130, 224, '#a7a59c', INK, 3); line(725, 172, 725, 392, INK, 2.5);
      rect(700, 138, 50, 20, '#2b2b2b', INK, 2); txt('▲ G', 725, 153, 12, '#e3b23c', 'center', FONT_UI, 'bold');
    },
    npcs() {
      if (npcHere('Kev')) person(556, FEET - 14, Object.assign({}, CAST.Kev, { dir: -1, bob: Math.sin(performance.now() / 650) }));
    },
    hotspots() {
      const hs = [
        { label: 'street', x: 20, y: 170, w: 110, h: 222, walkX: 80, actions: () => [
          { label: 'walk to the Corner Dairy (3m)', fn: () => { advanceTime(3); goScene('dairy'); } },
          { label: 'catch the bus', fn: () => catchBus('lobby') },
        ] },
        npcHere('Marguerite')
          ? { label: 'Marguerite (reception)', x: 300, y: 250, w: 220, h: 180, walkX: 420, talk: 'Marguerite' }
          : { label: 'reception', x: 300, y: 250, w: 220, h: 180, walkX: 420, actions: () => [{ label: 'look at the empty desk', fn: () => act(1, {}, 'reception is closed. a sign says "back in 5". it has said that since 2022.') }] },
        { label: 'the art', x: 820, y: 180, w: 110, h: 110, walkX: 860, actions: () => [
          { label: 'look at the art', fn: () => act(2, { stress: -1 }, 'it\'s a blue square. it is called "Disruption". it cost more than your salary. it is doing better than you.') },
        ] },
        { label: 'elevator', x: 660, y: 168, w: 130, h: 224, walkX: 725, go: () => {
          if (!G.today.badge) {
            G.today.badge = true;
            const odds = G.flags.badgeFixed ? 0 : rel('Marguerite') < 20 || rel('Kev') < 20 ? 1 : 0.4;
            if (chance(odds)) { advanceTime(4); say(`your badge doesn't work. it never works on ${DAYS[G.day].toLowerCase()}s. you tailgate someone from Legal. (+4 min)`); }
          }
          goScene('elevator');
        } },
      ];
      if (npcHere('Kev')) hs.push({ label: 'Kev (IT)', x: 532, y: 280, w: 48, h: 165, walkX: 515, talk: 'Kev' });
      return hs;
    },
  },

  // ------------------------------------------------------------------ ELEVATOR
  elevator: {
    name: 'Elevator',
    draw() {
      room('#a9a49a', '#7b776e', {});
      for (let x = 60; x < 960; x += 110) line(x, 80, x, 390, 'rgba(255,255,255,0.25)', 3);
      rect(140, 110, 300, 200, '#c6cfd2', INK, 3); // mirror
      ctx.save(); ctx.globalAlpha = 0.25; person(290, 330, Object.assign({}, CAST.you, { face: 'tired', seed: 4 })); ctx.restore();
      txt('mirror (sorry)', 290, 300, 12, INK, 'center', FONT_HAND);
      line(30, 300, 930, 300, '#d6d2c8', 8);
      rect(600, 180, 90, 150, '#8f8a80', INK, 3);
      [['7', 'Cafeteria'], ['3', 'Open Plan'], ['G', 'Lobby']].forEach(([n, l], i) => {
        ell(625, 210 + i * 40, 13, 13, '#e9e4d6', INK, 2); txt(n, 625, 216 + i * 40, 14, INK, 'center', FONT_UI, 'bold');
        txt(l, 645, 215 + i * 40, 10, '#f4f1ea', 'left', FONT_UI);
      });
      rect(760, 100, 80, 26, '#2b2b2b', INK, 2); txt('♪ ♫', 800, 118, 14, '#e3b23c', 'center');
    },
    npcs() { if (G.today.elevNpc) person(820, FEET, Object.assign({}, CAST.Stranger, { face: 'blank' })); },
    hotspots() {
      const from = G.elevFrom;
      return [
        { label: 'buttons', x: 600, y: 180, w: 90, h: 150, walkX: 560, actions: () => [
          { label: '7 — Cafeteria', disabled: from === 'cafeteria', fn: () => rideElevator('cafeteria') },
          { label: '3 — Open Plan (desks)', disabled: from === 'desk', fn: () => rideElevator('desk') },
          { label: 'G — Lobby', disabled: from === 'lobby', fn: () => rideElevator('lobby') },
        ] },
        { label: 'mirror', x: 140, y: 110, w: 300, h: 200, walkX: 290, actions: () => [
          { label: 'look at yourself', fn: () => act(1, { stress: 1 }, pick(MIRROR_LINES)) },
        ] },
      ].concat(G.today.elevNpc ? [{ label: 'someone from Finance', x: 795, y: 270, w: 50, h: 185, walkX: 750, talk: 'Stranger' }] : []);
    },
  },

  // ------------------------------------------------------------------ DESK (open plan)
  desk: {
    name: 'Open Plan (Floor 3)',
    draw() {
      room('#cfd1c4', '#7f8a86', { carpet: true, baseboard: '#b9bba9' });
      ceilLight(200); ceilLight(480); ceilLight(760);
      // motivational poster
      rect(380, 110, 120, 80, '#2c3e50', INK, 3); txt('TEAMWORK', 440, 145, 14, '#f4f1ea', 'center', FONT_UI, 'bold');
      txt('is mandatory', 440, 168, 11, '#f4f1ea', 'center', FONT_HAND);
      door(20, 80, '#a7a59c', 'elevator', { y: 170 });
      // your desk
      desk(130, 160, 336);
      monitor(200, 336, G.wet ? '#c9a8a8' : '#a8c8d8');
      rect(150, 318, 18, 18, '#f2efe8', INK, 2); // post-it stack
      mug(265, 336, '#d9c27a');
      officeChair(210, 432);
      coffeeMachine(300);
      // Brad's & Tyler's desks
      desk(380, 150, 336); monitor(455, 336, '#bfe0c0', { text: 'MY BRAND' });
      door(560, 70, '#8a6f55', 'Big Meeting Rm', { y: 180, glass: true });
      door(650, 70, '#8a6f55', 'Focus Pod', { y: 180, glass: true });
      door(740, 62, '#b7c4cf', 'Toilets', { y: 180 });
      windowBox(820, 120, 130, 200, { city: true, blinds: 0.3 });
    },
    npcs() {
      const t = performance.now();
      if (npcHere('Brad')) person(430, FEET - 10, Object.assign({}, CAST.Brad, { bob: Math.sin(t / 600) * 1.2 }));
      if (npcHere('Tyler')) person(500, FEET - 6, Object.assign({}, CAST.Tyler, { bob: Math.sin(t / 500 + 1) * 1.2, phone: true }));
      if (npcHere('Greg')) person(880, FEET - 12, Object.assign({}, CAST.Greg, { phone: true, dir: -1, bob: Math.sin(t / 800) }));
    },
    enter(prev) {
      if (!G.today.arrived) {
        G.today.arrived = true;
        if (!isOfficeDay()) say('it\'s a work-from-home day. you came in anyway. the office is empty except for Brad, who "prefers the energy".');
        else if (G.time > 9 * 60 + 5) { fx({ vis: -2 }); say(`you arrive at ${fmtTime(G.time)}. Greg looks at his watch. he isn't wearing a watch.`); }
        else say('you arrive at your desk. nobody looks up. this is the best possible outcome.');
      }
    },
    hotspots() {
      const hs = [
        { label: 'elevator', x: 20, y: 170, w: 80, h: 222, walkX: 60, go: () => goScene('elevator') },
        { label: 'your desk', x: 130, y: 270, w: 150, h: 80, walkX: 210, actions: () => computerActions(false) },
        { label: 'coffee machine', x: 296, y: 236, w: 70, h: 100, walkX: 330, actions: () => [
          { label: 'make coffee (3m)', fn: () => act(3, { energy: 16, pee: 14, stress: 2 }, 'the machine says DESCALE. it has said DESCALE since 2019. the coffee tastes of DESCALE.') },
          { label: 'descale it', fn: () => act(4, { stress: 2 }, 'you look for the descaling tablets. there are none. there have never been any. you leave it for the next person, like everyone.') },
        ] },
        { label: 'Big Meeting Rm', x: 560, y: 180, w: 70, h: 212, walkX: 595, exit: 'big' },
        { label: 'Focus Pod', x: 650, y: 180, w: 70, h: 212, walkX: 685, exit: 'small' },
        { label: 'Toilets', x: 740, y: 180, w: 62, h: 212, walkX: 771, exit: 'toilets' },
      ];
      if (npcHere('Brad')) hs.push({ label: 'Brad', x: 405, y: 270, w: 50, h: 180, walkX: 380, talk: 'Brad' });
      if (npcHere('Tyler')) hs.push({ label: 'Tyler (intern)', x: 476, y: 285, w: 48, h: 165, walkX: 530, talk: 'Tyler' });
      if (npcHere('Greg')) hs.push({ label: 'Greg (VP)', x: 852, y: 260, w: 60, h: 190, walkX: 830, talk: 'Greg' });
      return hs;
    },
  },

  // ------------------------------------------------------------------ BIG MEETING ROOM
  big: {
    name: 'Big Meeting Room',
    draw() {
      room('#c4c8c9', '#6e6a64', { carpet: true, baseboard: '#a9adae' });
      const m = currentMeetingIn('big');
      rect(330, 100, 300, 170, '#f4f4ee', INK, 3);
      if (m) {
        wrap(m.title.toUpperCase(), 270, 22, FONT_UI, 'bold').forEach((l, i) => txt(l, 480, 160 + i * 28, 22, '#2c3e50', 'center', FONT_UI, 'bold'));
      } else {
        txt('AI STRATEGY 2027', 480, 165, 24, '#2c3e50', 'center', FONT_UI, 'bold');
        txt('"BE MORE AI"', 480, 200, 18, '#b0413e', 'center', FONT_UI, 'bold');
      }
      line(480, 270, 480, 290, INK, 2);
      whiteboard(40, 130, 200, 140, ['DO NOT ERASE!!', '— 2019', '', '   (a small sad horse)']);
      longTable(150, 650, 350);
      for (let i = 0; i < 6; i++) officeChair(210 + i * 108, 440, '#4d4f57');
      if (m) {
        person(260, FEET + 2, Object.assign({}, CAST.Deborah, { seed: 3 }));
        person(370, FEET + 2, Object.assign({}, CAST.Brad, { seed: 5 }));
        person(700, FEET + 2, Object.assign({}, CAST.Stranger, { seed: 9 }));
      }
      door(860, 80, '#8a6f55', 'exit', { y: 180 });
    },
    npcs() { if (npcHere('HR')) person(760, FEET + 2, Object.assign({}, CAST.HR, { dir: -1, bob: Math.sin(performance.now() / 750) })); },
    hotspots() {
      return [
        { label: 'whiteboard', x: 40, y: 130, w: 200, h: 140, walkX: 140, actions: () => [
          { label: 'read the whiteboard', fn: () => act(1, {}, 'it says DO NOT ERASE — 2019. underneath, someone has drawn a small, sad horse. you feel seen by the horse.') },
          { label: 'erase it', fn: () => act(2, { stress: 6, vis: -1 }, 'you try. it\'s permanent marker. of course it is. it was always going to be.') },
        ] },
        { label: 'meeting table', x: 160, y: 330, w: 640, h: 60, walkX: 480, actions: () => [
          { label: 'sit alone in the dark (10m)', fn: () => act(10, { stress: -7 }, 'you turn off the lights and sit alone in the big meeting room. the motion sensor turns them back on. you wave at it occasionally to keep it happy.') },
          { label: 'practise saying "synergy" (2m)', fn: () => act(2, { vis: 1 }, 'you say "synergy" to an empty room. it echoes. it sounds more confident than you.') },
        ] },
        { label: 'screen', x: 330, y: 100, w: 300, h: 170, walkX: 480, actions: () => [
          { label: 'read the screen', fn: () => act(1, {}, 'someone has left the AI strategy on screen. slide 2 is just the word "MORE". slide 3 is a picture of a rocket.') },
        ] },
        { label: 'exit', x: 860, y: 180, w: 80, h: 212, walkX: 900, exit: 'desk' },
      ].concat(npcHere('HR') ? [{ label: 'HR (office hours)', x: 735, y: 270, w: 50, h: 185, walkX: 715, talk: 'HR' }] : []);
    },
  },

  // ------------------------------------------------------------------ SMALL MEETING ROOM
  small: {
    name: 'Focus Pod',
    draw() {
      room('#c9c1d6', '#6b6575', { carpet: true });
      rect(120, 110, 160, 110, '#e9e4f0', INK, 3); txt('BREATHE', 200, 160, 20, '#6f5a7e', 'center', FONT_HAND);
      txt('(in 4 mins)', 200, 190, 13, '#6f5a7e', 'center', FONT_HAND);
      // round table + 2 chairs
      line(440, 362, 440, 430, INK, 5); ell(440, 355, 110, 18, '#a88d6b', INK, 3);
      officeChair(330, 440, '#6f5a7e'); officeChair(550, 440, '#6f5a7e');
      if (currentMeetingIn('small')) person(560, FEET + 2, Object.assign({}, CAST.Deborah, { seed: 2 }));
      plant(700, 430, 0.9);
      rect(800, 240, 40, 30, '#2b2b2b', INK, 2); rect(805, 245, 30, 20, '#c8553d', null);
      door(860, 80, '#8a6f55', 'exit', { y: 180 });
    },
    npcs() { if (npcHere('Deborah') && !currentMeetingIn('small')) person(560, FEET + 2, Object.assign({}, CAST.Deborah, { seed: 2, dir: -1, bob: Math.sin(performance.now() / 800) })); },
    hotspots() {
      return [
        { label: 'chair', x: 300, y: 330, w: 280, h: 100, walkX: 400, actions: () => [
          { label: 'hide in here (15m)', fn: hideInPod },
          { label: 'take a call nobody asked for (5m)', fn: () => act(5, { vis: 1 }, 'you pretend to be on an important call. you say "yep, yep, makes sense" to nobody. it\'s the best call you\'ve been on all week.') },
        ] },
        { label: 'room screen', x: 795, y: 235, w: 50, h: 40, walkX: 800, actions: () => [
          { label: 'read the booking', fn: () => act(1, {}, 'BOOKED: "Hold" — Deborah. all day. recurring. since 2021. ends: never.') },
        ] },
        { label: 'exit', x: 860, y: 180, w: 80, h: 212, walkX: 900, exit: 'desk' },
      ].concat(npcHere('Deborah') && !currentMeetingIn('small') ? [{ label: 'Deborah', x: 535, y: 280, w: 50, h: 175, walkX: 640, talk: 'Deborah' }] : []);
    },
  },

  // ------------------------------------------------------------------ CAFETERIA
  cafeteria: {
    name: 'Cafeteria (Floor 7)',
    draw() {
      room('#e0d6a8', '#a3a08a', { tiles: true, stripe: [300, 20], stripeCol: '#c9b86e' });
      ceilLight(300); ceilLight(650);
      door(20, 80, '#a7a59c', 'elevator', { y: 170 });
      // menu board
      rect(150, 100, 230, 90, '#2f3a33', INK, 3);
      txt('TODAY: BUDDHA BOWL', 265, 130, 14, '#f4f1ea', 'center', FONT_HAND);
      txt('(no Buddha. some bowl.)', 265, 152, 12, '#f4f1ea', 'center', FONT_HAND);
      txt('SAD WRAP', 265, 176, 14, '#f4f1ea', 'center', FONT_HAND);
      if (npcHere('Cafe')) person(260, 372, Object.assign({}, CAST.Cafe, { bob: Math.sin(performance.now() / 900) }));
      counter(150, 230, 300, '#b9a77a');
      for (let i = 0; i < 4; i++) ell(180 + i * 55, 290, 18, 8, ['#8fb069', '#d9674e', '#e3b23c', '#c9b48f'][i], INK, 2);
      // urn
      rect(405, 260, 50, 76, '#b8b8b0', INK, 3); rect(420, 320, 20, 10, INK, null); txt('FREE', 430, 290, 11, INK, 'center', FONT_UI, 'bold');
      line(400, 336, 460, 336, INK, 3); line(410, 336, 410, 430, INK, 3); line(450, 336, 450, 430, INK, 3);
      vending(490);
      // tables
      [[660, 'Marketing'], [790, null]].forEach(([x]) => { line(x, 368, x, 432, INK, 5); ell(x, 362, 60, 12, '#e8e4da', INK, 3); });
      if (G.today.cake) { ell(790, 350, 22, 10, '#f2d2e0', INK, 2); rect(770, 335, 40, 16, '#f2d2e0', INK, 2); line(790, 322, 790, 335, '#e3b23c', 2); }
      windowBox(860, 110, 90, 230, { city: true, cross: false });
    },
    npcs() {
      if (npcHere('Marketing')) {
        const t = performance.now();
        person(620, FEET - 4, Object.assign({}, CAST.Marketing1, { bob: Math.sin(t / 400) * 1.5 }));
        person(700, FEET - 4, Object.assign({}, CAST.Marketing2, { dir: -1, bob: Math.sin(t / 450 + 2) * 1.5 }));
      }
    },
    hotspots() {
      const open = npcHere('Cafe');
      const hs = [
        { label: 'elevator', x: 20, y: 170, w: 80, h: 222, walkX: 60, go: () => goScene('elevator') },
        { label: 'food counter', x: 150, y: 270, w: 230, h: 100, walkX: 265, actions: () => open && rel('Cafe') < 15 ? [{ label: 'she won\'t serve you. she\'s "on break". she isn\'t.', disabled: true, fn: () => { } }] : open ? [
          buy('Buddha bowl (15m)', 14, { hunger: -55, poop: 15, energy: 5 }, 15, 'you eat a Buddha bowl. it is quinoa and disappointment. you feel more enlightened about the price.'),
          buy('sad wrap (8m)', 8, { hunger: -35, poop: 10 }, 8, 'you eat a sad wrap. it\'s wet in the middle. you relate.'),
        ] : [{ label: 'the counter is closed', disabled: true, fn: () => { } }] },
        { label: 'coffee urn', x: 400, y: 255, w: 60, h: 85, walkX: 430, actions: () => [
          { label: 'free filter coffee (3m)', fn: () => act(3, { energy: 12, pee: 15, stress: 3 }, 'the coffee is free. you can taste exactly how free it is.') },
        ] },
        { label: 'vending machine', x: 490, y: 170, w: 90, h: 222, walkX: 535, actions: () => [
          buy('crisps (2m)', 3, { hunger: -15, stress: -2 }, 2, 'the crisps get stuck. you shake the machine. a security camera watches. the crisps fall. you won.'),
          buy('energy drink (2m)', 4, { energy: 25, pee: 12, stress: 6 }, 2, 'you drink an energy drink called RAMPAGE. you can see sounds now.'),
        ] },
        { label: 'window', x: 860, y: 110, w: 90, h: 230, walkX: 880, actions: () => [
          { label: 'stare at the city (5m)', fn: () => act(5, { stress: -5 }, 'from up here, everyone looks like they are also in a meeting.') },
        ] },
      ];
      if (npcHere('Marketing')) hs.push({ label: 'Marketing', x: 590, y: 270, w: 140, h: 180, walkX: 560, actions: () => [
        { label: 'sit with them (20m)', fn: () => { act(20, { stress: 6, vis: 2, hunger: -3 }, pick([
          'they talk about a "rebrand". the rebrand is the same logo, but rounder. they are very tired.',
          'they say there\'s going to be a reorg. there\'s always going to be a reorg. it\'s like weather.',
          'they ask what you do. you explain. they say "oh, so like, AI?" you say yes. it\'s easier.',
        ])); } },
        { label: 'wave awkwardly', fn: () => act(1, {}, 'you wave. one of them waves back, but at someone behind you.') },
        { label: 'talk to Chloe', fn: () => startTalk('Marketing1') },
        { label: 'talk to Marcus', fn: () => startTalk('Marketing2') },
      ] });
      if (open) hs.push({ label: 'cafeteria lady', x: 232, y: 196, w: 56, h: 64, walkX: 265, talk: 'Cafe' });
      if (G.today.cake) hs.push({ label: 'birthday cake', x: 760, y: 320, w: 60, h: 40, walkX: 790, actions: () => [
        { label: 'eat cake (5m)', fn: () => { G.today.cake = false; act(5, { hunger: -18, stress: -4, poop: 5 }, 'you eat the last piece of birthday cake. you don\'t know whose birthday it was. neither did they.'); } },
      ] });
      return hs;
    },
  },

  // ------------------------------------------------------------------ TOILETS
  toilets: {
    name: 'Toilets',
    draw() {
      room('#bcd3cf', '#9fb3b0', { tiles: true });
      for (let y = 90; y < 390; y += 30) line(-10, y, 970, y, 'rgba(255,255,255,0.35)', 2);
      for (let x = 0; x < 960; x += 30) line(x, 70, x, 390, 'rgba(255,255,255,0.2)', 1.5);
      ceilLight(480);
      stall(60, 140, false);
      stall(220, 140, true);
      // sinks + mirror
      rect(440, 120, 180, 120, '#d9e4e6', INK, 3);
      ctx.save(); ctx.globalAlpha = 0.18; person(530, 330, Object.assign({}, CAST.you, { seed: 8 })); ctx.restore();
      rect(430, 300, 200, 20, '#f2f2ee', INK, 3);
      ell(480, 310, 22, 8, '#d8e0e0', INK, 2); ell(580, 310, 22, 8, '#d8e0e0', INK, 2);
      line(530, 320, 530, 430, INK, 4);
      rect(670, 220, 50, 60, '#e8e8e0', INK, 3); txt('DRY', 695, 256, 11, INK, 'center', FONT_UI, 'bold');
      door(860, 80, '#b7c4cf', 'exit', { y: 180 });
      txt('(someone is on a call in here)', 290, 215, 11, INK, 'center', FONT_HAND);
      drawFartFx(290, 400);
    },
    npcs() { },
    hotspots() {
      return [
        { label: 'stall', x: 60, y: 170, w: 140, h: 250, walkX: 130, actions: () => toiletActions('office') },
        { label: 'occupied stall', x: 220, y: 170, w: 140, h: 250, walkX: 290, actions: () => [
          { label: 'listen', fn: () => act(1, {}, pick(['"yep, sorry, you cut out — I\'m in a tunnel." they are not in a tunnel.', '"no, totally, I\'m at my desk." a flush. a long pause. "...it\'s a very loud desk."', 'it\'s Brad. he\'s recording a LinkedUp voice note about "showing up for yourself".'])) },
          { label: 'knock', fn: () => act(1, { stress: 2 }, 'a voice says "occupied" in the tone of someone presenting a quarterly update.') },
          { label: 'talk to whoever is in there', fn: () => startTalk('Stall', { x: 290, y: 250, s: 1 }) },
        ] },
        { label: 'mirror', x: 440, y: 120, w: 180, h: 120, walkX: 530, actions: () => [
          { label: 'look at yourself', fn: () => act(1, { stress: 1 }, pick(MIRROR_LINES)) },
          { label: 'wash hands (1m)', fn: () => act(1, { stress: -1 }, 'you wash your hands. the soap smells like a hotel you\'ll never afford.') },
          { label: 'splash water on your face (1m)', fn: () => act(1, { energy: 4 }, 'you splash water on your face like a man in a film. you are not in a film. you are in level 3.') },
        ] },
        { label: 'hand dryer', x: 670, y: 220, w: 50, h: 60, walkX: 695, actions: () => G.wet ? [
          { label: 'dry your trousers under the hand dryer (15m)', fn: () => { G.wet = false; act(15, { stress: -4 }, 'you crouch under the hand dryer for 15 minutes. someone walks in. you make eye contact. neither of you will ever mention it.'); } },
        ] : [
          { label: 'use the hand dryer (1m)', fn: () => act(1, {}, 'it\'s the loud kind. it takes your skin to the left. your hands are still wet.') },
        ] },
        { label: 'exit', x: 860, y: 180, w: 80, h: 212, walkX: 900, exit: 'desk' },
      ];
    },
  },

  // ------------------------------------------------------------------ BEACH
  beach: {
    name: 'The Beach',
    draw() {
      const sky = skyCol();
      rect(-10, 66, 980, 200, sky === '#bcd3dc' ? '#9fd0e6' : sky, null);
      ell(800, 120, 34, 34, '#f6d55c', INK, 2.5);
      ell(220, 120, 60, 16, '#f4f4f0', null); ell(270, 110, 40, 14, '#f4f4f0', null);
      // sea, animated
      const t = performance.now() / 1000;
      poly([[-10, 230], [970, 230], [970, 330], [-10, 330]], '#3f8fb0', null);
      for (let i = 0; i < 14; i++) { const y = 240 + (i % 5) * 18, x = ((i * 157 + t * 40 * (1 + i % 3)) % 1100) - 80; line(x, y, x + 50, y, 'rgba(255,255,255,0.55)', 2.5); }
      const sw = Math.sin(t * 0.6) * 12;
      poly([[-10, 326 + sw * 0.3], [300, 322 + sw], [600, 328 + sw * 0.5], [970, 320 + sw], [970, 345], [-10, 345]], '#e8f3f2', INK, 2);
      // sand
      poly([[-10, 340], [970, 336], [970, 490], [-10, 490]], '#e6cf96', null);
      for (let i = 0; i < 50; i++) { const x = (i * 71) % 960, y = 360 + (i * 43) % 110; line(x, y, x + 3, y, 'rgba(120,90,40,0.25)', 2); }
      // bus stop
      line(50, 250, 50, 430, INK, 4); rect(20, 230, 64, 34, '#2f6b4a', INK, 2.5); txt('BUS', 52, 253, 14, '#f4f1ea', 'center', FONT_UI, 'bold');
      // toilet block
      rect(110, 250, 130, 175, '#b9b3a6', INK, 3); rect(104, 240, 142, 16, '#8a8478', INK, 2.5);
      rect(126, 300, 40, 125, '#5c7a8a', INK, 2.5); rect(184, 300, 40, 125, '#8a5c5c', INK, 2.5);
      txt('TOILETS', 175, 285, 13, INK, 'center', FONT_UI, 'bold');
      drawFartFx(175, 330);
      // ice cream kiosk
      rect(270, 290, 140, 135, '#f4f1ea', INK, 3);
      for (let i = 0; i < 7; i++) poly([[262 + i * 22, 270], [284 + i * 22, 270], [284 + i * 22, 292], [262 + i * 22, 292]], i % 2 ? '#d9674e' : '#f4f1ea', INK, 2);
      rect(285, 310, 110, 40, '#3a3d44', INK, 2); txt('ICE CREAM · CHIPS', 340, 335, 11, '#f6d55c', 'center', FONT_UI, 'bold');
      // umbrella + towel (your spot)
      line(530, 250, 545, 430, INK, 4);
      poly([[460, 268], [530, 222], [610, 262]], '#c8553d', INK, 3);
      poly([[480, 420], [640, 414], [650, 448], [470, 452]], '#5e9ac9', INK, 2.5);
      for (let i = 0; i < 4; i++) line(495 + i * 40, 418, 490 + i * 40, 450, '#f4f1ea', 4);
      // sunbather (lying down, very still, very relaxed. you hate them a little.)
      ctx.save(); ctx.translate(700, 432); ctx.rotate(-Math.PI / 2 + 0.02);
      person(0, 0, Object.assign({}, CAST.Sunbather, { seed: 6 }));
      ctx.restore();
      // seagull
      const gx = 640 + Math.sin(t * 0.4) * 25;
      ell(gx, 405, 16, 9, '#f4f4f0', INK, 2); ell(gx + 14, 396, 7, 6, '#f4f4f0', INK, 2); poly([[gx + 20, 395], [gx + 28, 397], [gx + 20, 399]], '#e3b23c', INK, 1.5);
      line(gx - 2, 413, gx - 4, 425, '#e3b23c', 2); line(gx + 4, 413, gx + 6, 425, '#e3b23c', 2);
      // boardwalk arcade cabinet
      rect(800, 395, 160, 40, '#9c7a52', INK, 3);
      rect(830, 250, 80, 150, '#3e6e9a', INK, 3); rect(842, 266, 56, 44, '#1d2233', INK, 2);
      ell(856, 290, 8, 5, '#8a7a5c', null); ell(880, 282, 8, 5, '#e3b23c', null);
      txt('DUCKS', 870, 330, 13, '#f6d55c', 'center', FONT_UI, 'bold'); txt('IN A ROW', 870, 346, 11, '#f6d55c', 'center', FONT_UI, 'bold');
      txt('$2', 870, 380, 12, '#f4f1ea', 'center', FONT_UI, 'bold');
    },
    npcs() { },
    hotspots() {
      const hs = [
        { label: 'bus stop', x: 20, y: 230, w: 64, h: 200, walkX: 60, go: () => catchBus('beach') },
        { label: 'toilet block', x: 110, y: 250, w: 130, h: 175, walkX: 175, actions: () => toiletActions('beach') },
        { label: 'kiosk', x: 270, y: 270, w: 140, h: 155, walkX: 340, actions: () => [
          buy('ice cream (3m)', 4.5, { hunger: -12, stress: -5, poop: 4 }, 3, 'you eat a hokey pokey ice cream. it melts faster than you can eat it. a metaphor, probably.'),
          buy('hot chips (8m)', 6, { hunger: -30, poop: 8, stress: -2 }, 8, chance(0.4) ? 'you eat hot chips. a seagull takes one directly from your hand. it maintains eye contact. you respect it.' : 'you eat hot chips on the sand. salt, grease, sunshine. for 8 minutes you are not an employee.'),
          buy('iced coffee (2m)', 5, { energy: 15, pee: 14 }, 2, 'an iced coffee at the beach. it costs $5. it\'s 80% ice. so are you.'),
        ] },
        { label: 'the sea', x: 640, y: 236, w: 300, h: 80, walkX: 760, actions: () => [
          { label: 'go for a swim (20m)', fn: () => { SND.sfx('splash'); act(20, { stress: -14, energy: -6, hunger: 6 }, 'you swim out until you can\'t hear anything but water. no Hudl. no Greg. just a jellyfish, who also has no job.'); } },
          { label: 'pee in the sea (3m)', fn: () => { G.s.pee = 0; act(3, { stress: -2 }, 'you wade in up to your waist and stand very still. everyone does it. that\'s why the sea is warm.'); } },
          { label: 'paddle and think about work (10m)', fn: () => act(10, { stress: 4 }, 'you paddle in the shallows and think about the Q3 deck. even the sea can\'t help you now.') },
        ] },
        { label: 'your towel', x: 470, y: 400, w: 180, h: 55, walkX: 560, actions: () => [
          { label: 'sunbathe (30m)', fn: () => chance(0.35) ? act(30, { stress: -6, energy: 4 }, 'you fall asleep in the sun. you wake up the colour of a stop sign. it\'s fine. it\'s character.') : act(30, { stress: -12, energy: 6 }, 'you lie in the sun. the warmth goes all the way in. you forget your login. it\'s beautiful.') },
          { label: 'read a book (20m)', fn: () => act(20, { stress: -9 }, 'you read a real book. made of paper. nobody reacted to it. nobody had to.') },
          { label: 'check work email (5m)', fn: () => act(5, { stress: 9, vis: 1 }, 'you check work email at the beach. Greg sent "no need to reply, just FYI" at 11pm. you reply.') },
          { label: 'doomscroll on the towel', fn: () => openMini('scroll') },
        ] },
        { label: 'arcade', x: 830, y: 250, w: 80, h: 150, walkX: 820, actions: () => [
          { label: 'play Ducks In A Row ($2.00)', disabled: G.money < 2, fn: () => { fx({ money: -2 }); openMini('ducks', { where: 'beach' }); } },
        ] },
        { label: 'sunbather', x: 690, y: 372, w: 90, h: 60, walkX: 790, talk: 'Sunbather' },
        { label: 'seagull', x: 615, y: 380, w: 60, h: 50, walkX: 600, actions: () => [
          { label: 'make eye contact', fn: () => act(1, { stress: 1 }, 'the seagull looks at you. it knows you have chips. it knows you have nothing else.') },
        ] },
      ];
      return hs;
    },
    enter() {
      if (isWorkHours()) say('you\'re at the beach. on a workday. the sea doesn\'t care. Greg might.');
      else say('the beach. the sun is out. the sea is doing its thing. for a moment you forget your employee ID number.');
    },
  },

  // ------------------------------------------------------------------ DAIRY
  dairy: {
    name: 'Corner Dairy',
    draw() {
      room('#e6d48a', '#9a927c', { tiles: true });
      txt('KIA ORA DAIRY • OPEN 6AM–LATE • EFTPOS', 480, 100, 15, '#7a3b2e', 'center', FONT_UI, 'bold');
      // shelves
      rect(40, 140, 220, 252, '#c9b48f', INK, 3);
      const cols = ['#d9674e', '#3e6e9a', '#e3b23c', '#5c8a4a', '#f0e6c8', '#a83a3a'];
      for (let r = 0; r < 4; r++) { line(40, 190 + r * 55, 260, 190 + r * 55, INK, 3); for (let c = 0; c < 8; c++) rect(50 + c * 26, 160 + r * 55, 18, 28, cols[(r * 3 + c) % 6], INK, 1.5); }
      // counter + guy
      person(470, 380, Object.assign({}, CAST.DairyGuy, { bob: Math.sin(performance.now() / 800) }));
      counter(320, 300, 320, '#a5773f');
      rect(340, 270, 70, 50, '#e8dcc0', INK, 2.5); txt('PIES', 375, 300, 12, '#a83a3a', 'center', FONT_UI, 'bold');
      for (let i = 0; i < 3; i++) ell(355 + i * 20, 310, 9, 5, '#c98a3e', INK, 1.5);
      rect(560, 280, 50, 40, '#f4f1ea', INK, 2); txt('LOTTO', 585, 305, 10, '#3e6e9a', 'center', FONT_UI, 'bold');
      rect(660, 150, 120, 242, '#dfe8ea', INK, 3);
      for (let r = 0; r < 4; r++) { line(660, 200 + r * 50, 780, 200 + r * 50, INK, 2); for (let c = 0; c < 4; c++) rect(670 + c * 27, 165 + r * 50, 16, 32, cols[(r + c + 2) % 6], INK, 1.2); }
      door(850, 90, '#b9ccd2', 'street', { y: 170, glass: true });
    },
    npcs() { },
    hotspots() {
      return [
        { label: 'shelves', x: 40, y: 140, w: 220, h: 252, walkX: 150, actions: () => [
          buy('chips (2m)', 3, { hunger: -15, stress: -2 }, 2, 'you eat a bag of chips on the footpath. a seagull watches. you share none. you are the seagull now.'),
          buy('chocolate bar (1m)', 2.5, { hunger: -10, energy: 6, stress: -3 }, 1, 'you eat a chocolate bar in three bites. you have achieved something today.'),
          buy('mouse jiggler (1m)', 12, { stress: -4 }, 1, 'a USB mouse jiggler. "for gaming", he says, winking. on work-from-home days you will never show as "away" again.'),
        ].map(a => (a.label.startsWith('mouse') && G.jiggler) ? { label: 'mouse jiggler (owned)', disabled: true, fn: () => { } } : wrapJiggler(a)) },
        { label: 'the dairy guy', x: 330, y: 230, w: 300, h: 100, walkX: 470, actions: () => rel('DairyGuy') < 15 ? [
          { label: 'he won\'t serve you. there\'s a polaroid of you behind the counter.', disabled: true, fn: () => { } },
          { label: 'talk to him', fn: () => startTalk('DairyGuy') },
        ] : [
          { label: 'talk to him', fn: () => startTalk('DairyGuy') },
          buy('mince & cheese pie (5m)', 5, { hunger: -40, poop: 14, energy: 4 }, 5, 'you eat a mince and cheese pie. it is 3000 degrees inside. it\'s the best thing that\'s happened all week.'),
          buy('egg sandwich (5m)', 7, { hunger: -35, poop: 10 }, 5, 'you eat an egg sandwich. somewhere, on a bus, a man nods approvingly.'),
          buy('lotto ticket', 5, { stress: -2 }, 1, null),
        ].map(a => a.label.startsWith('lotto') ? wrapLotto(a) : a) },
        { label: 'drinks fridge', x: 660, y: 150, w: 120, h: 242, walkX: 720, actions: () => [
          buy('energy drink (2m)', 4, { energy: 25, pee: 12, stress: 6 }, 2, 'you drink a can of something called V-OLT. your heart is now doing a podcast.'),
          buy('iced coffee (2m)', 4.5, { energy: 18, pee: 14, poop: 4 }, 2, 'iced coffee. it\'s mostly milk. it\'s a hug for your insides.'),
        ] },
        { label: 'street', x: 850, y: 170, w: 90, h: 222, walkX: 895, actions: () => [
          { label: 'walk back to the office (3m)', fn: () => { advanceTime(3); goScene('lobby'); } },
          { label: 'catch the bus', fn: () => catchBus('dairy') },
        ] },
      ];
    },
  },
};

function drawFartFx(x, y) {
  const age = (performance.now() - (G.fartAt || 0)) / 1000;
  if (age > 1.6) return;
  ctx.save(); ctx.globalAlpha = 1 - age / 1.6;
  otxt(G.fartWord || '*brrrt*', x + age * 20, y - age * 40, 20, '#fff2a8');
  for (let i = 0; i < 3; i++) ell(x - 30 + i * 30 + age * 10, y + 20 - age * 30 - i * 6, 8 + age * 8, 5 + age * 5, 'rgba(160,170,90,0.35)', null);
  ctx.restore();
}
function onFart() {
  if (!G || (G.scene !== 'toilets' && G.scene !== 'beach')) return;
  G.fartAt = performance.now();
  G.fartWord = pick(['*brrrt*', '*pfffrt*', '*thhhp*', '*BRAP*', '*prrp*']);
}

function wrapJiggler(a) {
  if (!a.label.startsWith('mouse')) return a;
  const f = a.fn;
  return Object.assign({}, a, { fn: () => { G.jiggler = true; f(); } });
}
function wrapLotto(a) {
  return Object.assign({}, a, { fn: () => { fx({ money: -5 }); advanceTime(1); scratchLotto(); } });
}
