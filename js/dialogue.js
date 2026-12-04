'use strict';
// ---------------------------------------------------------------------------
// Talking to people. Click anyone and the camera pushes in on their face, the
// world goes quiet, and you get a dialogue panel: small talk, topics, a
// persuasion attempt, favours (if they like you enough) and the option to go
// rogue. Everyone has a disposition towards you (0-100) that sticks for the
// week, spreads as gossip, and decides how they treat you.
// ---------------------------------------------------------------------------

let HEADS = {};        // where each cast member's head was last drawn (logical px)
let TALK_ZOOM = false; // true while the world is being drawn zoomed in

// people whose opinion "the office" shares. upsetting one of them gets around.
const COWORKERS = ['Greg', 'Brad', 'Deborah', 'Tyler', 'Marguerite', 'Kev', 'HR', 'Marketing1', 'Marketing2', 'Stranger', 'Cafe'];

const PERSUADE = {
  admire: { label: 'compliment them', lines: {
    2: `they light up like a dashboard nobody reads. "thanks. I know."`,
    1: `"oh. thanks." they'll think about it later, in the shower.`,
    0: `they nod politely. the compliment gets filed in a folder called "misc".`,
    '-1': `"...what do you want?" compliments are currency here, and they've seen inflation.` } },
  joke: { label: 'tell a joke', lines: {
    2: `they laugh. a real laugh. two people look over, jealous.`,
    1: `a polite exhale through the nose. it counts.`,
    0: `silence. the joke dies quietly, like a project after a reorg.`,
    '-1': `"is that... appropriate?" they write something down.` } },
  boast: { label: 'talk about your wins', lines: {
    2: `"impressive. we should grab a coffee." you've been added to their network.`,
    1: `"nice. very nice." they're already thinking about their own wins.`,
    0: `they nod at your wins. your wins are not their wins.`,
    '-1': `"cool. I did that in my first week." they did not.` } },
  coerce: { label: 'lean on them a bit', lines: {
    2: `they straighten up. "fair. I respect that." power recognises power.`,
    1: `they shift about, then agree. for a second you feel like Greg.`,
    0: `you hold eye contact. nobody blinks. nothing happens. it's a very long nothing.`,
    '-1': `"are you threatening me?" you are, a little. they will remember this.` } },
};
const PERSUADE_DELTA = { 2: 12, 1: 6, 0: 1, '-1': -9 };

// --- the people ------------------------------------------------------------------
// greet: [hostile, cool, warm, ally]. likes: persuasion reactions (-1..2).
// rogue: { label, rel, eff, hr (chance of an HR complaint), line, run }.
const PEOPLE = {
  Greg: {
    start: 50, pitch: 100, likes: { admire: 2, joke: 0, boast: 1, coerce: -1 }, haters: ['Tyler', 'Kev', 'Marguerite', 'Marketing1', 'Marketing2'],
    greet: [`"oh. it's you." he looks at you the way he looks at the Q3 numbers.`, `"hey! quick one — actually, no. you go."`, `"my favourite human resource! what's up?"`, `"there they are! the future of this company. probably. let's see."`],
    chat: [`"busy week. busy, busy. the good kind of busy. is there a good kind? let's take that offline."`, `"I've been thinking about AI a lot. like, a LOT. like, in the shower."`, `"I don't believe in hierarchy. I'm just the guy who decides things."`, `"did you see my LinkedUp post? no pressure. it's pinned."`],
    topics: () => [
      { label: 'ask for feedback (5m)', fn: () => tk(5, { vis: 1, stress: 3 }, `"keep doing what you're doing, but more. and different." you write it down. it means nothing in ink too.`, 1) },
      { label: 'ask for a raise', fn: () => rel('Greg') >= 80
        ? tk(3, { stress: -4 }, `"you know what? yes. 2%." he says it like he's giving you a kidney. it's 2%. inflation is 4%.`, 0, 'happy', () => { G.flags.raise = true; })
        : tk(3, { stress: 6 }, `"let's circle back after the reorg." there's always a reorg. the reorg is a circle.`, -2) },
      { label: 'pitch him an idea involving AI', fn: () => { const t = addTask(); tk(4, { vis: 4, ai: 1, stress: 2 }, `his eyes light up. "love it. write it up." you now own "${t.name}". your idea will never be mentioned again.`, 4, 'happy'); } },
    ],
    favour: { label: 'cover for me today', line: `"of course. we're a family." he writes "family" in his notebook and underlines it twice. he won't check on you today.`, run: () => { G.today.covered = true; } },
    rogue: [
      { label: 'tell him the AI strategy is just the word MORE', rel: -18, eff: { vis: 3, stress: -8 }, hr: 0.2, line: `he opens his mouth. he closes it. "it's... a bit more than MORE." it isn't. you both know it isn't.` },
      { label: 'say "let\'s take this offline" and walk off mid-sentence', rel: -12, eff: { stress: -10 }, hr: 0.1, line: `you walk away while he's still talking. he keeps talking for a while. to nobody. like always.`, leave: true },
    ],
    insult: `"wow. ok. I'm going to put that in the feedback doc." there's a feedback doc. there has always been a feedback doc.`,
  },
  Brad: {
    start: 45, pitch: 122, likes: { admire: 2, joke: -1, boast: -1, coerce: 1 }, haters: ['Tyler', 'Kev', 'Marguerite', 'Deborah'],
    greet: [`"oh. hey." he moves his laptop screen away from you. it's your spreadsheet.`, `"hey, buddy." he doesn't know your name. he knows your work, though. intimately.`, `"my guy! big fan of your stuff. huge fan. I use it all the time."`, `"partner! honestly? we make a great team. mostly me, but still."`],
    chat: [`"I'm building my personal brand. it's mostly a ring light."`, `"I don't drink coffee. I drink outcomes."`, `"I'm a big believer in credit. giving it. taking it. moving it around."`, `"just came from the gym. well, I walked past one."`],
    topics: () => [
      { label: 'ask what he\'s working on', fn: () => tk(2, { stress: 2 }, `"my personal brand, mostly." he's very honest about it. that's the scary part.`, 1) },
      { label: 'compliment his LinkedUp post', fn: () => { G.bradHostile = false; tk(2, { vis: 1, stress: 3 }, `his post is about how he "built" the thing you built. "thanks, it's about you, kind of."`, 5, 'happy'); } },
      { label: 'confront him about credit', fn: () => G.stolen > 0
        ? tk(3, { vis: 2, stress: 9 }, `"we're all one team." then he walks straight to Greg to say he's "a team player". it works.`, -10, 'angry')
        : tk(2, { stress: 2 }, `he hasn't stolen anything yet. he looks at you like a man browsing a menu.`, -2) },
    ],
    favour: { label: 'stop taking credit for my work', line: `"say less." he says it like a man who will say more. but he means it. for this week. probably.`, run: () => { G.flags.bradTruce = true; } },
    rogue: [
      { label: 'tell the whole floor he stole your work', rel: -25, eff: { stress: -10 }, hr: 0.2, line: `you say it loudly. the floor goes quiet. Brad says "wow. ok. that's a lot." Tyler mouths "finally".`, run: () => fx({ vis: G.stolen > 0 ? 5 : -3 }) },
      { label: 'unplug his ring light', rel: -15, eff: { stress: -8 }, hr: 0.05, line: `the ring light dies. without it, Brad looks like a regular man. he looks at you like you killed his dog.` },
    ],
    insult: `"bold. very bold. I'm going to remember this at your exit interview."`,
  },
  Deborah: {
    start: 45, pitch: 200, likes: { admire: 1, joke: -1, boast: 0, coerce: 2 }, haters: ['Kev', 'Tyler', 'Brad'],
    greet: [`"per my last email, I'm busy." she wasn't busy. she is now, on purpose.`, `"hi. I have four minutes. three now."`, `"oh good, you're here. I was going to book a meeting to find you."`, `"my alignment buddy! I've put us in a working group. it's just us. it's lovely."`],
    chat: [`"I've set up a working group to look at the number of working groups."`, `"I don't hate meetings. meetings are just emails with faces."`, `"I've colour-coded my calendar. green is meetings. everything is green."`, `"I'm not territorial. this pod is booked. by me. forever."`],
    topics: () => [
      { label: 'ask what the working group is for', fn: () => tk(3, { stress: 3 }, `"alignment." for what? "for alignment." you are now in the working group.`, 2) },
      { label: 'ask to skip the standup tomorrow', fn: () => rel('Deborah') >= 60
        ? tk(2, {}, `"fine. but you owe me a stand-down." you don't know what that is. you never will.`, 0)
        : tk(2, { stress: 4 }, `"the standup is the one meeting that keeps us human." it's seated. it's always seated.`, -3) },
      { label: 'ask about the all-day "Hold" booking', fn: () => tk(2, {}, `"it's a hold. for holding." she holds eye contact. the booking will outlive you both.`, 0) },
    ],
    favour: { label: 'cancel my next meeting', line: `"consider it re-prioritised." she cancels it with a "per my last email". it's the nicest thing anyone's done for you all week.`, ok: () => !!nextMeeting(), run: () => { const m = nextMeeting(); if (m) m.state = 'done'; } },
    rogue: [
      { label: 'decline all of her meetings', rel: -25, eff: { stress: -12, vis: -3 }, hr: 0.1, line: `decline. decline. decline. her face does something you've never seen. you think it's called "emotion".`, run: () => G.meetings.forEach(m => { if (!m.state && m.host === 'Deborah') m.state = 'done'; }) },
      { label: 'reply "per my last email" to her, out loud', rel: -12, eff: { stress: -6 }, hr: 0.05, line: `"...per your last WHAT?" you didn't send one. that's the point. she knows that's the point.` },
    ],
    insult: `"I'll be raising this in the retro." she will. she'll make a sticky note for it. it will be red.`,
  },
  Tyler: {
    start: 50, pitch: 150, likes: { admire: 0, joke: 2, boast: -1, coerce: -1 }, haters: ['Brad', 'Kev'],
    greet: [`"oh look, it's the human." he doesn't look up from his phone.`, `"hey boss." the "boss" is ironic. it's always ironic.`, `"yo! legend. lowkey my favourite person here. highkey, actually."`, `"bestie. I automated half your job for you. as a gift. don't tell Greg."`],
    chat: [`"I finished all my tasks at 9:04. what do you guys DO all day?"`, `"OfficeBrain wrote my performance review. I got 'exceeds'."`, `"I'm not an intern. I'm a 'founder in residence'. I'm 22."`, `"no offence but your job is like, three prompts."`],
    topics: () => {
      const L = [{ label: 'ask how he\'s doing', fn: () => tk(2, { stress: 3 }, `"I finished everything at 9:04 with OfficeBrain. I earn more than you. it's weird, right?" it is weird.`, 1) }];
      if (G.tasks.length) L.push({ label: 'ask him to help with a task', fn: () => {
        const t = G.tasks[0]; let msg = `he types "${t.name}" into OfficeBrain and hits enter. it's done.` + completeTask(t, true);
        if (rel('Tyler') < 70 && chance(0.5)) { G.stolen++; msg += ` he puts it in his weekly update under "my wins".`; }
        tk(3, { stress: 2 }, msg, 1);
      } });
      L.push({ label: 'ask what OfficeBrain actually is', fn: () => tk(2, {}, `"it's like, a vibe, but for work." it's the clearest explanation anyone has given.`, 1) });
      return L;
    },
    favour: { label: 'secretly do one of my tasks', line: `"say no more." he does it in 9 seconds. he doesn't put it in his weekly update. that's love.`, ok: () => G.tasks.length > 0, run: () => { const t = G.tasks[0]; if (t) say(completeTask(t, true).trim()); } },
    rogue: [
      { label: 'tell him OfficeBrain will replace him first', rel: -15, eff: { stress: -6 }, hr: 0.1, line: `"that's... not funny." he goes quiet. he checks his job title on LinkedUp. twice.` },
      { label: 'make him get coffee for the whole floor', rel: -12, eff: { vis: 1, stress: -4 }, hr: 0.3, line: `he gets the coffees. he gets yours wrong on purpose. it's oat milk. you're not oat milk.` },
    ],
    insult: `"ok boomer." you are not a boomer. it hurts anyway. it's meant to.`,
  },
  Marguerite: {
    start: 40, pitch: 215, likes: { admire: 1, joke: 2, boast: -1, coerce: -1 }, haters: [],
    greet: [`she doesn't look up. she's typing. she's typing about you.`, `she doesn't look up. she has never looked up.`, `she looks up. you didn't know she could. "morning, love."`, `"there's my favourite. I saved you a biscuit. don't tell Brad."`],
    chat: [`"the art cost more than this building. I've seen the invoice."`, `"I've worked here 19 years. I've seen 11 reorgs. it's always the same chairs."`, `"Greg asked me what my job is. I said 'you'. he didn't get it."`, `"the badge gates are decorative. I'm the real security."`],
    topics: () => [
      { label: 'ask for the wifi password', fn: () => rel('Marguerite') >= 55
        ? tk(1, {}, `she writes it on a post-it. it's "password1". "don't tell IT." IT is Kev. Kev set it.`, 1, 'happy')
        : tk(1, { stress: 1 }, `she points at a sign. the sign says "ask reception".`, 0) },
      { label: 'tell her your badge never works', fn: () => tk(2, {}, `"have you tried tapping it?" you have tried tapping it. it's a lifestyle now.`, 0) },
      { label: 'ask what she thinks of Brad', fn: () => tk(1, {}, `she doesn't say anything. she just slowly moves the biscuit tin under the desk.`, 2) },
    ],
    favour: { label: 'fix my badge and my sign-in time', line: `"done, love." your badge works. this morning you arrived at 9:00 exactly. it says so in pen.`, run: () => { G.flags.badgeFixed = true; G.lateMins = Math.max(0, G.lateMins - 30); } },
    rogue: [
      { label: 'ring the bell on her desk 40 times', rel: -22, eff: { stress: -7 }, hr: 0.15, line: `ding. ding. ding. she doesn't look up for 39 of them. on the 40th, she looks up. you will never get through those gates again.` },
      { label: 'tell her the art is ugly', rel: 4, eff: { stress: -3 }, hr: 0, line: `"thank god someone said it." she slides you a biscuit. you didn't mean to make a friend. you did.` },
    ],
    insult: `"noted." she writes it down. there's a book. everyone's in the book. you're on a bad page now.`,
  },
  Kev: {
    start: 45, pitch: 112, likes: { admire: -1, joke: 2, boast: 0, coerce: -1 }, haters: [],
    greet: [`"oh, it's you. your ticket's been closed. it was never opened."`, `"have you tried turning it off and on again?" you haven't asked anything yet.`, `"alright. you're one of the good ones. you don't print."`, `"mate. I've whitelisted you from everything. you're basically IT now."`],
    chat: [`"these gates have been broken since 2022. I'm fixing them. slowly. it's job security."`, `"the cloud is just someone else's computer. it's my computer. under my desk."`, `"OfficeBrain keeps asking me for admin rights. I keep saying no. it's getting snippy."`, `"90% of my job is the printer. the other 10% is also the printer."`],
    topics: () => [
      { label: 'ask why the wifi is so slow', fn: () => tk(2, {}, `"Brad's streaming his own podcast. on loop. to himself."`, 1) },
      { label: 'ask him to fix your laptop (10m)', fn: () => tk(10, { stress: -2 }, `he turns it off and on again. it works. you feel stupid. he feels nothing.`, 1) },
      { label: 'ask what OfficeBrain really is', fn: () => tk(2, {}, `he leans in. "it's three spreadsheets and an intern in a trench coat." you can't tell if he's joking. he isn't.`, 2) },
    ],
    favour: { label: 'make my status look green all day', line: `"done. you're 'active' until midnight. you could die and you'd still be 'active'."`, run: () => { G.today.covered = true; } },
    rogue: [
      { label: 'unplug the server to charge your phone', rel: -30, eff: { stress: -12 }, hr: 0.4, line: `the whole building's wifi dies. people look up from their screens and see each other for the first time. Kev goes white.`, run: () => COWORKERS.forEach(k => k !== 'Kev' && relChange(k, -3, true)) },
      { label: 'tell him you turned it off and on and it didn\'t work', rel: -10, eff: { stress: -3 }, hr: 0, line: `"impossible." his left eye twitches. you have broken something inside Kev. not the laptop.` },
    ],
    insult: `"cool. your password has expired." it hasn't. it has now.`,
  },
  HR: {
    start: 50, pitch: 225, likes: { admire: 1, joke: -1, boast: 0, coerce: -1 }, haters: COWORKERS.filter(k => k !== 'HR'),
    greet: [`"oh, hello. I was just about to email you. about you."`, `"hi there! remember: my door is always open." there is no door. you're in a meeting room.`, `"lovely to see you! you're on our 'engaged employees' list. well done."`, `"my favourite! you're the reason we haven't needed the second wellbeing survey."`],
    chat: [`"it's wellness week. there's a mandatory fun survey. it's 80 questions."`, `"we're a family here. and like all families, we have a process for removing people."`, `"we've replaced the free fruit with a webinar about fruit."`, `"we're 'right-sizing'. it's like down-sizing, but we feel better about it."`],
    topics: () => [
      { label: 'ask if there are layoffs coming', fn: () => tk(2, { stress: 6 }, `"there are absolutely no layoffs planned." she says "planned" very carefully. she has a box of tissues ready. it's full.`, 0) },
      { label: 'ask about the wellness budget', fn: () => tk(2, {}, `"we spent it on a consultant who told us to be well." you are not well. but you've been told.`, 1) },
      { label: 'report Brad for stealing credit', fn: () => G.stolen > 0
        ? tk(4, { stress: -2 }, `"thank you for raising this. we'll look into it." nothing will happen. but Brad gets an email with "quick chat?" in the subject.`, 2, null, () => relChange('Brad', -10))
        : tk(2, {}, `"has he actually stolen anything?" not yet. she writes "preemptive" next to your name.`, -2) },
    ],
    favour: { label: 'make a complaint go away', line: `"what complaint?" she smiles. a file goes into a shredder somewhere. it makes a happy sound.`, ok: () => G.hrWarn > 0, run: () => { G.hrWarn = Math.max(0, G.hrWarn - 1); } },
    rogue: [
      { label: 'ask if HR is there to protect the employees', rel: -20, eff: { stress: -8 }, hr: 0.6, line: `she laughs. then she sees you're serious. she stops laughing. she opens a new document.` },
      { label: 'tell her you know about the layoffs', rel: -15, eff: { stress: 4 }, hr: 0.4, line: `"there are no layoffs." pause. "who told you?" pause. "there are no layoffs."` },
    ],
    insult: `"thank you for your feedback." it's the most frightening sentence in the English language.`,
  },
  Marketing1: {
    start: 50, pitch: 235, likes: { admire: 2, joke: 1, boast: 0, coerce: -1 }, haters: [],
    greet: [`"ugh. hi." she turns slightly so her back is to you. it's a skill.`, `"hey! love your energy. hate your font, but love your energy."`, `"oh my god hi! we were literally just talking about you. nicely."`, `"you! I've made you a mood board. it's you. you're the mood."`],
    chat: [`"we're doing a rebrand. it's the same logo but rounder. rounder is friendlier."`, `"I'm not on social media. I AM social media."`, `"my job is vibes. strategic vibes."`],
    topics: () => [
      { label: 'ask what Marketing actually does', fn: () => tk(2, {}, `"we tell people what we do." what do we do? "that's Product's job."`, 1) },
      { label: 'ask about the rebrand', fn: () => tk(3, { stress: 1 }, `"it's the same, but it FEELS different." she shows you. it's the same. it doesn't feel different.`, 2) },
    ],
    favour: { label: 'boost my post on the intranet', line: `"done. you're trending. internally. 14 likes. that's viral here."`, run: () => fx({ vis: 5 }) },
    rogue: [
      { label: 'tell her the rebrand is the same logo', rel: -18, eff: { stress: -6, vis: 1 }, hr: 0.05, line: `"it's ROUNDER." it's a little rounder. she knows. she cries in the toilets later. you hear it from the stall.` },
    ],
    insult: `"wow. that's so... off-brand." it's the worst thing she can say. she means it.`,
  },
  Marketing2: {
    start: 50, pitch: 140, likes: { admire: 1, joke: 2, boast: -1, coerce: 0 }, haters: [],
    greet: [`"oh. you." he puts his AirPods back in. one of them isn't on.`, `"heyyy." it's a long "hey". you can't tell what it means.`, `"my dude! sit, sit. we're slagging off the reorg."`, `"you're coming to my side-hustle launch, right? it's candles. AI candles."`],
    chat: [`"there's a reorg coming. I can feel it in my knees."`, `"my side hustle is candles. the candles have an app."`, `"I'm quiet-quitting but loudly. it's a brand."`],
    topics: () => [
      { label: 'ask about the reorg rumour', fn: () => tk(2, { stress: 3 }, `"Brad's going to be Director of Something. nobody knows what. least of all Brad."`, 2) },
      { label: 'ask about his side hustle', fn: () => tk(4, {}, `"AI-scented candles. it smells like a server room and ambition." you pre-order one. you don't know why.`, 4, 'happy') },
    ],
    favour: { label: 'lend me some money until payday', line: `"say less." he Venmos you $20 and the word "candles". you are now an investor.`, run: () => fx({ money: 20 }) },
    rogue: [
      { label: 'tell him the candles are a scam', rel: -18, eff: { stress: -5 }, hr: 0, line: `"they're a LIFESTYLE." he says it to himself, quietly, in the reflection of his phone.` },
    ],
    insult: `"ok. ok. that's going in my podcast." he has a podcast. of course he has a podcast.`,
  },
  Stranger: {
    start: 50, pitch: 128, likes: { admire: 0, joke: 1, boast: 2, coerce: 0 }, haters: [],
    greet: [`he watches the floor numbers. very hard. to avoid you.`, `"nearly friday!" it's not nearly friday.`, `"oh, hey! you're... from... floor... yes."`, `"my elevator friend! best 40 seconds of my day."`],
    chat: [`"I'm in Finance. I can't tell you what I do. legally, or because I don't know."`, `"we cut the budget for the budget meeting. so now it's an email."`, `"I've been in this elevator more than my own house this year."`],
    topics: () => [
      { label: 'ask what the budget is like', fn: () => tk(1, {}, `"there's money for AI and money for consultants about AI. there's no money for chairs."`, 1) },
      { label: 'ask what floor he wants', fn: () => tk(1, {}, `"all of them." he presses every button. you will be visiting every floor.`, 0) },
    ],
    favour: { label: 'approve my "client lunch" expense', line: `"client lunch. sure. who was the client?" you. "approved." $40 lands in your account.`, run: () => fx({ money: 40 }) },
    rogue: [
      { label: 'press every button in the elevator', rel: -15, eff: { stress: -6 }, hr: 0.05, line: `every button lights up. he looks at you like you've stolen his life. you have. 40 seconds at a time.` },
    ],
    insult: `the doors open. he leaves. it isn't his floor.`,
  },
  Cafe: {
    start: 55, pitch: 190, likes: { admire: 2, joke: 1, boast: -1, coerce: -1 }, haters: [],
    greet: [`she sees you and starts scraping the burnt bits into a special bowl. for you.`, `"next." you were already next.`, `"hello, petal. you look hungry. you always look hungry."`, `"my favourite! I've hidden a good wrap at the back. the not-wet one."`],
    chat: [`"they want me to call the chips 'potato moments' now."`, `"the quinoa was delivered in 2019. we're still getting through it."`, `"Greg asked if I've tried AI. I said 'have you tried a vegetable'."`],
    topics: () => [
      { label: 'ask what\'s good today', fn: () => tk(1, {}, `"nothing, love. but the wrap's the least wet."`, 1) },
      { label: 'ask about the quinoa', fn: () => tk(1, {}, `she looks at you for a long time. "don't."`, 0) },
    ],
    favour: { label: 'a little extra on the side', line: `she slips you a bowl with a lid on it. "you didn't get that from me." it's chips. it's warm. it's love.`, run: () => fx({ hunger: -30, poop: 8 }) },
    rogue: [
      { label: 'send your bowl back, loudly', rel: -18, eff: { stress: -5 }, hr: 0.1, line: `the cafeteria goes silent. she takes the bowl. you will never get a non-wet wrap again.` },
    ],
    insult: `she doesn't say anything. she just writes your name on the back of the counter. in Sharpie.`,
  },
  DairyGuy: {
    start: 60, pitch: 98, likes: { admire: 1, joke: 2, boast: 0, coerce: -1 }, haters: [],
    greet: [`he looks at you. he doesn't say anything. he puts the pies in the back.`, `"yeah." it means hello. it means everything.`, `"ey! my friend. you look tired." you are.`, `"my favourite customer! the pies are on me today. don't tell my wife."`],
    chat: DAIRY_LINES.map(l => l),
    topics: () => [
      { label: 'ask about the cricket', fn: () => tk(3, { stress: -3 }, `"same over for an hour." he says it like it's poetry. maybe it is.`, 2) },
      { label: 'ask if he\'s worried about AI', fn: () => tk(2, {}, `"AI can't make a pie." he taps the pie warmer. "not yet." he stares at it for a while.`, 1) },
    ],
    favour: { label: 'put a pie on the tab', line: `"tab? you have a tab now." he hands over a mince and cheese. you have never felt so seen.`, run: () => fx({ hunger: -40, poop: 14 }) },
    rogue: [
      { label: 'complain the pie is cold', rel: -18, eff: { stress: -3 }, hr: 0, line: `"it's never cold." it's never cold. you know it's never cold. it's a betrayal, and he knows it.` },
      { label: 'shoplift a chocolate bar', rel: -32, eff: { hunger: -10, stress: -6 }, hr: 0, line: `he sees. he says nothing. he puts up a polaroid of you behind the counter. it's a bad photo.` },
    ],
    insult: `"ok." he turns the cricket up. the conversation is over. so is the friendship.`,
  },
  EggMan: {
    start: 40, pitch: 88, likes: { admire: 2, joke: -1, boast: 0, coerce: 1 }, haters: [],
    greet: [`he eats an egg at you. aggressively.`, `he looks at you. then at his egg. then at you.`, `he nods. he offers you the least-cracked egg.`, `"egg friend." he says it with the weight of a knighthood.`],
    chat: [`"protein." it's all he says. it's enough.`, `"the 7:42 is the egg bus. everyone knows."`, `he peels an egg in one perfect spiral. he doesn't look at it. a master.`],
    topics: () => [
      { label: 'ask about the eggs', fn: () => tk(1, {}, `"boiled 9 minutes. not 8. not 10. 9." he's never been more serious about anything.`, 3) },
      { label: 'ask where he\'s going', fn: () => tk(1, {}, `"work." what do you do? he holds up an egg. you don't ask again.`, 0) },
    ],
    favour: { label: 'can I have an egg', line: `he hands you an egg. it's warm. it's perfect. 9 minutes exactly.`, run: () => fx({ hunger: -12, poop: 6 }) },
    rogue: [
      { label: 'eat one of HIS eggs without asking', rel: -30, eff: { hunger: -12, stress: -4 }, hr: 0, line: `you eat his egg. he stops chewing. the whole bus stops chewing. you have started something.` },
    ],
    insult: `he eats another egg, staring at you, slowly. it's a threat. you don't know how. it is.`,
  },
  Sunbather: {
    start: 40, pitch: 170, likes: { admire: 1, joke: 0, boast: -1, coerce: -1 }, haters: [],
    greet: [`they don't open their eyes. "you're in my sun."`, `"mm." they don't open their eyes.`, `they open one eye. "oh hey. nice day for not working."`, `"you again! sit, sit. you look like you need sun more than me."`],
    chat: [`"I don't work. I mean I do. I just don't work, you know?"`, `"I'm on a 'sabbatical'. it's been three years."`, `"I used to be in Strategy. now I'm in sun."`],
    topics: () => [
      { label: 'ask what they do for work', fn: () => tk(2, { stress: 3 }, `"I'm a consultant. I told SYNERGEX to 'be more AI'. made a fortune." you've seen the slide.`, 1) },
      { label: 'ask them for the time', fn: () => tk(1, {}, `"no idea. I threw my phone in the sea in 2021." they look like the happiest person alive.`, 1) },
    ],
    favour: { label: 'borrow some sunscreen', line: `"take it. SPF 50. you'll need it. you look like a desk lamp."`, run: () => fx({ stress: -6 }) },
    rogue: [
      { label: 'kick sand on them', rel: -28, eff: { stress: -8 }, hr: 0, line: `sand everywhere. they sit up. they have sand in their eyes, their mouth, their entire sabbatical.` },
      { label: 'stand in their sun', rel: -10, eff: { stress: -3 }, hr: 0, line: `you stand there. their face goes cold. they keep their eyes closed. it's a war now. a quiet one.` },
    ],
    insult: `"wow. ok. that's very... office." they roll over. it's the cruellest thing they can think of.`,
  },
  Stall: {
    start: 50, pitch: 130, likes: { admire: 0, joke: 2, boast: 0, coerce: -1 }, haters: [],
    greet: [`"I KNOW it's you. I can see your shoes."`, `"...occupied." it's said like a quarterly update.`, `"oh hey. yeah. just... multitasking."`, `"hey, toilet friend. this is my office now. I've got a plant."`],
    chat: [`"I've been in here since the 10:30. nobody's noticed. it's the most productive I've been all year."`, `"it's the only place without a camera. that we know of."`, `"don't tell Greg. I'm 'deep in a doc'."`],
    topics: () => [
      { label: 'ask if they\'re OK', fn: () => tk(2, {}, `"define OK." a long pause. a flush. "I'm on mute, by the way. I'm in a meeting. I've been on mute for a year."`, 2) },
      { label: 'ask what meeting they\'re in', fn: () => tk(1, {}, `"the same one as you're supposed to be in, probably." a notification pings inside the stall. it's yours.`, 1) },
    ],
    favour: { label: 'swap stalls with me', line: `the door opens. you don't see their face. you never see their face. but the stall is warm and they left a phone charger.`, run: () => fx({ stress: -5 }) },
    rogue: [
      { label: 'slide a meeting invite under the door', rel: -20, eff: { stress: -6 }, hr: 0.1, line: `paper slides under the door. a long silence. then: "this is a war crime."` },
    ],
    insult: `a long silence. then a flush. a big one. it feels like a reply.`,
  },
};

// --- state helpers -------------------------------------------------------------------
function rel(who) {
  if (!G.rel) G.rel = {};
  if (G.rel[who] == null) G.rel[who] = PEOPLE[who] ? PEOPLE[who].start : 50;
  return G.rel[who];
}
function relTier(v) { return v < 20 ? 0 : v < 45 ? 1 : v < 75 ? 2 : 3; }
function relWord(v) { return v < 10 ? 'hates you' : v < 20 ? 'can\'t stand you' : v < 45 ? 'is cool on you' : v < 60 ? 'doesn\'t mind you' : v < 75 ? 'likes you' : 'would help you move house'; }
function relChange(who, d, quiet) {
  const before = rel(who);
  G.rel[who] = clamp(before + d, 0, 100);
  if (!quiet && G.talk && G.talk.who === who && d) G.talk.relFx = { d: Math.round(G.rel[who] - before), t: performance.now() };
}
function personName(who) {
  const c = CAST[who];
  return c ? c.name : (PEOPLE[who] && PEOPLE[who].name) || who;
}
function enemies() { return Object.keys(G.rel || {}).filter(k => G.rel[k] < 20); }
function friends() { return Object.keys(G.rel || {}).filter(k => G.rel[k] >= 75); }
function officeMood() {
  const vals = COWORKERS.map(k => rel(k));
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

// --- talking -------------------------------------------------------------------------
function startTalk(who, head) {
  const P = PEOPLE[who];
  if (!P || !G || G.mode !== 'play') return;
  rel(who);
  selected = null;
  const h = head || HEADS[who] || { x: 480, y: 240, s: 1 };
  G.talk = { who, t0: performance.now(), head: Object.assign({}, h), menu: 'main', line: '', said: '', mood: null, speakUntil: 0, scene: G.scene, closing: 0, relFx: null };
  G.met = G.met || {};
  G.met[who] = true;
  SND.sfx('zoom');
  advanceTime(1);
  let g = P.greet[relTier(rel(who))];
  if (G.wet) g += ` they look at your trousers. they say nothing. they say it loudly.`;
  else if (G.s.stress > 85) g += ` they take a small step back. you look like you might bite.`;
  npcSay(g, rel(who) < 20 ? 'angry' : rel(who) >= 75 ? 'happy' : null);
}
function npcSay(text, mood) {
  if (!G.talk) { say(text); return; }
  G.talk.line = text;
  G.talk.mood = mood === undefined ? null : mood;
  G.talk.speakUntil = performance.now() + Math.min(3200, 500 + text.length * 28);
  SND.sfx('mumble', PEOPLE[G.talk.who].pitch);
}
function you(text) { if (G.talk) G.talk.said = text; }
// talk-action: spend time, apply effects, change disposition, and have them answer
function tk(mins, eff, line, d, mood, after) {
  if (mins) advanceTime(mins);
  if (eff) fx(eff);
  if (G.talk && d) relChange(G.talk.who, d);
  if (after) after();
  npcSay(line, mood !== undefined ? mood : d > 2 ? 'happy' : d < -2 ? 'angry' : null);
}
function endTalk() {
  if (!G.talk || G.talk.closing) return;
  G.talk.closing = performance.now();
}

function talkOptions() {
  const T = G.talk, who = T.who, P = PEOPLE[who], v = rel(who);
  const back = { label: '◂ back', fn: () => { T.menu = 'main'; } };
  if (T.menu === 'topics') return P.topics().slice(0, 5).map(o => ({ label: o.label, fn: () => { you(o.label); o.fn(); T.menu = 'main'; } })).concat([back]);
  if (T.menu === 'persuade') {
    return Object.keys(PERSUADE).map(k => ({ label: PERSUADE[k].label, fn: () => {
      const lv = P.likes[k] != null ? P.likes[k] : 0;
      G.today['pers_' + who] = (G.today['pers_' + who] || 0) + 1;
      you(PERSUADE[k].label);
      tk(1, {}, PERSUADE[k].lines[lv], PERSUADE_DELTA[lv], lv >= 1 ? 'happy' : lv < 0 ? 'angry' : null);
      T.menu = 'main';
    } })).concat([back]);
  }
  if (T.menu === 'rogue') {
    const L = [
      { label: 'insult them', rogue: { rel: -20, eff: { stress: -6 }, hr: 0.25, line: P.insult } },
      { label: 'tell them what you really think of this place', rogue: { rel: -8, eff: { stress: -12 }, hr: 0.1, line: v >= 60 ? `they glance around, then lean in. "same. honestly? same." something real just happened. it will never happen again.` : `they stare at you. "...are you OK?" you are not OK. that was the point.`, keepIfLiked: true } },
    ].concat(P.rogue.map(r => ({ label: r.label, rogue: r })));
    return L.slice(0, 5).map(o => ({ label: o.label, fn: () => { you(o.label); goRogue(who, Object.assign({ label: o.label }, o.rogue)); } })).concat([back]);
  }
  // main menu
  const persTries = G.today['pers_' + who] || 0;
  const fav = P.favour, favDone = G.today['fav_' + who], favOk = !fav.ok || fav.ok();
  return [
    { label: 'small talk (1m)', fn: () => {
      const n = G.today['chat_' + who] = (G.today['chat_' + who] || 0) + 1;
      you('small talk');
      if (n === 1) tk(1, { stress: -1 }, pick(P.chat), 2);
      else if (n <= 3) tk(1, {}, pick(P.chat), 0);
      else tk(1, { stress: 1 }, `"we've talked about this." they look at the clock. you are being timed.`, -3, 'angry');
    } },
    { label: 'ask about… ▸', fn: () => { T.menu = 'topics'; } },
    { label: persTries >= 2 ? 'persuade (they\'re over it today)' : 'persuade ▸', disabled: persTries >= 2, fn: () => { T.menu = 'persuade'; } },
    { label: favDone ? `favour: done today` : v < 60 ? `favour: "${fav.label}" (they'd need to like you)` : `favour: "${fav.label}"`, disabled: !!favDone || !favOk, fn: () => {
      you(fav.label);
      if (v < 60) { tk(1, {}, pick([`"lol. no."`, `"I'll... think about it." they will not think about it.`, `"we're not there yet, you and me."`]), -2, 'angry'); return; }
      G.today['fav_' + who] = true;
      tk(2, {}, fav.line, 1, 'happy', fav.run);
    } },
    { label: 'go rogue ▸', fn: () => { T.menu = 'rogue'; } },
    { label: 'goodbye', fn: () => { you('goodbye'); endTalk(); } },
  ];
}

// The rogue path: catharsis now, consequences later.
function goRogue(who, r) {
  const P = PEOPLE[who];
  G.rogue = (G.rogue || 0) + 1;
  let d = r.rel;
  if (r.keepIfLiked && rel(who) >= 60) d = 4;
  tk(1, r.eff, r.line, d, d > 0 ? 'happy' : 'angry', r.run);
  if (d < 0) SND.sfx('slam');
  // gossip: people who also can't stand them like you a bit more. everyone else, a bit less.
  if (COWORKERS.includes(who) && d < 0) {
    const fans = [];
    COWORKERS.forEach(k => {
      if (k === who) return;
      if (P.haters.includes(k)) { relChange(k, 4, true); fans.push(personName(k).split(' ')[0]); }
      else relChange(k, -2, true);
    });
    if (fans.length && chance(0.6)) setTimeout(() => say(`word gets around. ${pick(fans)} liked that.`), 1800);
  }
  if (r.hr && (chance(r.hr) || (who !== 'HR' && rel('HR') < 20 && chance(0.3)))) hrComplaint(who, r.label);
  if (r.leave) setTimeout(endTalk, 1600);
}

function hrComplaint(who, what) {
  G.hrWarn = (G.hrWarn || 0) + 1;
  const lvl = G.hrWarn;
  const nm = personName(who).split(' (')[0];
  const did = what.replace(/^tell /, 'told ').replace(/^insult them/, 'insulted ' + nm).replace(/^ask /, 'asked ').replace(/^make /, 'made ').replace(/^decline /, 'declined ').replace(/^unplug /, 'unplugged ').replace(/^ring /, 'rang ').replace(/^send /, 'sent ').replace(/^press /, 'pressed ').replace(/^slide /, 'slid ').replace(/^reply /, 'replied ').replace(/^say /, 'said ').replace(/^walk /, 'walked ').replace(/^unmute and say /, 'unmuted and said ').replace(/^leave /, 'left ').replace(/^reply-all /, 'replied-all ').replace(/^rename /, 'renamed ').replace(/^eat /, 'ate ').replace(/^kick /, 'kicked ').replace(/\byour\b/g, 'their').replace(/\bthem\b/g, nm).replace(/\bhim\b|\bher\b/g, nm);
  const g0 = G;
  const T = setTimeout(() => {
    if (!G || G !== g0 || G.mode !== 'play' || (lvl > 3)) return;
    if (lvl === 1) {
      ask('HR — "quick informal chat"', `HR: "hi! so we've had a report that you ${did}. this is totally informal. it is also being recorded."\n\n(HR warnings: 1 of 3)`, [
        { label: '"it won\'t happen again"', fn: () => { fx({ stress: 6 }); say('it will happen again. HR knows it will happen again. she\'s already made the folder.'); } },
        { label: '"it was a team-building exercise"', fn: () => { fx({ stress: 3 }); relChange('HR', -5, true); say('"which team?" you say "all of them". she writes "all of them". underlines it.'); } },
      ], { portrait: 'HR' });
    } else if (lvl === 2) {
      ask('HR — FINAL WRITTEN WARNING', `HR: "we've had another report. apparently you ${did}. this is your final written warning. it's in Comic Sans so it feels friendly."\n\n(HR warnings: 2 of 3. one more and you're out.)`, [
        { label: 'sign it', fn: () => { fx({ stress: 10 }); say('you sign it. your hand shakes a little. part of you wants the third one.'); } },
      ], { portrait: 'HR' });
    } else {
      ask('HR — "can you pop into the Focus Pod?"', `the lights in the Focus Pod are off. HR is there. Greg is there, looking at his phone. there's a box on the table. it has your stapler in it.\n\nHR: "so. you ${did}. and with everything else... we've decided to let you go. effective immediately. your badge has already stopped working. it never worked anyway."`, [
        { label: 'pick up the box', fn: () => endWeek('fired') },
      ], { portrait: 'HR', first: true });
    }
  }, 2200);
  return T;
}

// mid-week endings (fired, quit)
function endWeek(kind) {
  G.ended = kind;
  G.talk = null; G.mini = null; selected = null;
  queue.length = 0;
  G.verdict = outcome();
  G.mode = 'end';
  SND.sfx('slam');
}

// --- drawing -----------------------------------------------------------------------
function easeIO(e) { return e < 0.5 ? 2 * e * e : 1 - Math.pow(-2 * e + 2, 2) / 2; }
function talkEase() {
  const T = G.talk, now = performance.now();
  if (T.closing) return easeIO(1 - clamp((now - T.closing) / 320, 0, 1));
  return easeIO(clamp((now - T.t0) / 520, 0, 1));
}

function drawTalk() {
  const T = G.talk, e = talkEase();
  const hd = T.head, Z = 4.4 / (hd.s || 1);
  const s = 1 + (Z - 1) * e;
  const bottom = 392 + (480 - 392) * (1 - e); // dialogue panel slides up as we push in
  // where the head lands on screen
  const cx = hd.x + (480 - hd.x) * e, cy = hd.y + (222 - hd.y) * e;
  let tx = cx - hd.x * s, ty = cy - hd.y * s;
  // keep the room filling the frame (don't zoom past the edges of the set)
  tx = clamp(tx, W - 970 * s, 10 * s);
  ty = clamp(ty, bottom - 488 * s, 70 - 66 * s);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 70, W, 410); ctx.clip();
  ctx.save();
  ctx.translate(tx, ty); ctx.scale(s, s);
  TALK_ZOOM = true;
  try { drawWorld(true); } finally { TALK_ZOOM = false; }
  ctx.restore();
  // depth of field-ish vignette
  const g = ctx.createRadialGradient(480, 230, 120, 480, 230, 560);
  g.addColorStop(0, 'rgba(20,18,16,0)'); g.addColorStop(1, `rgba(20,18,16,${0.55 * e})`);
  ctx.fillStyle = g; ctx.fillRect(0, 70, W, 410);
  ctx.restore();
  if (e > 0.02) drawTalkPanel(e, bottom);
}

function drawTalkPanel(e, top) {
  const T = G.talk, who = T.who, P = PEOPLE[who], v = rel(who);
  btns = [];
  btns.push({ x: 0, y: 70, w: W, h: H - 70, fn: null }); // block world clicks
  ctx.save();
  ctx.globalAlpha = e;
  rect(-6, top, W + 12, H - top + 6, '#1f1d1b', '#d8cfb8', 3);
  // name + disposition
  txt(personName(who).toUpperCase(), 24, top + 28, 18, '#f1e6c8', 'left', FONT_UI, 'bold');
  const bx = 640, bw = 296;
  txt(`disposition ${Math.round(v)} — ${relWord(v)}`, bx + bw, top + 16, 12, '#bdb29a', 'right', FONT_UI, 'bold');
  rect(bx, top + 22, bw, 12, '#3a3632', '#d8cfb8', 1.5);
  const col = v < 20 ? '#c8553d' : v < 45 ? '#d9a441' : v < 75 ? '#9bb86b' : '#6fbf73';
  if (v > 1) rect(bx + 2, top + 24, (bw - 4) * v / 100, 8, col, null);
  if (T.relFx) {
    const a = (performance.now() - T.relFx.t) / 1600;
    if (a < 1) { ctx.save(); ctx.globalAlpha = e * (1 - a); otxt(`${T.relFx.d > 0 ? '+' : ''}${T.relFx.d}`, bx - 18, top + 34 - a * 16, 17, T.relFx.d > 0 ? '#9fe08f' : '#f08a75', '#1f1d1b'); ctx.restore(); }
    else T.relFx = null;
  }
  // what you said, then what they said
  if (T.said) txt(`you: ${T.said}`, 24, top + 50, 13, '#8f877a', 'left', FONT_HAND);
  let size = 16, lines;
  do { lines = wrap(T.line, 910, size); size--; } while (lines.length > 3 && size > 11);
  size++;
  lines.slice(0, 3).forEach((l, i) => txt(l, 24, top + 72 + i * size * 1.25, size, '#f1e6c8', 'left'));
  ctx.restore();
  if (e < 0.98 || T.closing) return;
  // options: 3 x 2 grid
  const opts = talkOptions();
  const bwid = 298, bh = 40;
  opts.slice(0, 6).forEach((o, i) => {
    const c = i % 3, r = Math.floor(i / 3);
    button(18 + c * (bwid + 10), top + 116 + r * (bh + 6), bwid, bh, o.label, () => o.fn(), { dark: true, size: 13, disabled: o.disabled });
  });
}

// --- retaliation & rewards (hooked into the random event table in game.js) -------------------
const REL_EVENTS = [
  { w: 3, ok: () => rel('Greg') < 20, run: () => {
    const t = addTask(); fx({ stress: 8 });
    ask('Hudl', `Greg: "hey! added a 'quick sync' with HR to your calendar. no agenda! just vibes 🙂" — also, he's assigned you "${t.name}". and two of its friends.`, [{ label: 'great.', fn: () => addTask() }], { portrait: 'Greg' });
  } },
  { w: 3, ok: () => rel('Deborah') < 20, run: () => {
    const t0 = G.time + 20;
    if (t0 < 17 * 60) G.meetings.push({ t: t0, title: 'Alignment On Your Alignment', host: 'Deborah', room: 'small', dur: 30 });
    fx({ stress: 6 }); say(`Deborah has booked you into "Alignment On Your Alignment" at ${fmtTime(t0)}. the description just says "per my last email".`);
  } },
  { w: 2, ok: () => rel('Tyler') < 20, run: () => { fx({ vis: -3, stress: 6 }); say('Tyler has posted a video called "the office dinosaur 🦖". it\'s you, trying to use the printer. 41k views.'); } },
  { w: 2, ok: () => rel('Kev') < 20 && (G.scene === 'desk' || G.scene === 'home'), run: () => { advanceTime(15); fx({ stress: 7 }); say('your laptop starts a "mandatory update". 0%... 1%... Kev scheduled it. he says it\'s "random". (+15 min)'); } },
  { w: 2, ok: () => rel('Brad') < 20 && G.tasks.length > 0, run: () => evBradTake() },
  { w: 1, ok: () => rel('Marketing1') < 20 || rel('Marketing2') < 20, run: () => { fx({ vis: -2, stress: 3 }); say('Marketing have left you off the team photo. they\'ve photoshopped a plant into your spot. the plant looks more engaged.'); } },
  { w: 2, ok: () => rel('Tyler') >= 75 && G.tasks.length > 0, run: () => { const t = G.tasks[0]; say('Tyler quietly did one of your tasks with OfficeBrain and didn\'t tell anyone.' + completeTask(t, true)); } },
  { w: 2, ok: () => rel('Brad') >= 75, run: () => { fx({ vis: 4 }); say('Brad mentions you in the all-hands. by name. your actual name. correctly. people turn around to look at you.'); } },
  { w: 1, ok: () => rel('Marguerite') >= 75, run: () => { fx({ stress: -5, hunger: -5 }); say('a biscuit has appeared on your desk. there\'s a post-it: "M". you feel protected.'); } },
  { w: 1, ok: () => officeMood() < 25, run: () => { fx({ stress: 8 }); say('you walk into the kitchen. everyone stops talking. someone has written your name on the "please wash your own mug" sign.'); } },
];
