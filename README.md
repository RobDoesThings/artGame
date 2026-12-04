# PER MY LAST EMAIL

A satirical, browser-based survival game about the modern workplace: remote days, pointless meetings, surprise calls, AI mandates, colleagues grabbing for power, and a body that keeps needing things.

The art is crude and deadpan in a lo-fi internet-animation style: wobbly "boiling" ink lines, flat muted colours, film grain and plain subtitle captions. The characters and setting are original. The holiday website is the one exception: it uses real photographs, so it looks better than anything in your actual life.

## Play

There's no build step. Serve the folder and open it:

```
python3 -m http.server 8000
# open http://localhost:8000
```

It works on desktop and mobile (turn your phone sideways). It's also deployed as a static site via GitHub Pages from the `gh-pages` branch.

## How it works

- **A full week at SYNERGEX:**
  - Mon, Wed and Thu are office days. Tue and Fri are work-from-home days.
  - Saturday and Sunday are the weekend. The bus goes to the beach.
- **Real work hours:** 9:00–17:00, lunch 12–1.
  - Office days: you clock in through the badge gate. WFH days: you log on to the laptop.
  - The HUD shows whether you're *on the clock*, *on lunch*, *not at work (!)* or doing *unpaid overtime*.
  - Lateness is tracked.
- **Greg checks in:** if you go too long without doing anything that looks like work (tasks, messages, meetings, calls), he calls. He knows when you're at the beach.
- **Payday:** Friday 5pm you get a payslip, $31.50 per logged hour. It deducts tax, retirement, a fee for the AI that's replacing you, a pizza levy (there was no pizza) and lateness. Spend what's left on the weekend.
- **Five bars:** hunger, energy, stress, pee and poop. Let them max out and things happen: accidents, fainting, falling asleep standing up, small quiet breakdowns.
- **Slacking off:**
  - **FEEDR**: an endless doomscroll feed (drag, swipe or mouse-wheel). Every post costs a minute of your life.
  - **WanderLess.travel**: browse holidays with real photos you can't afford, then try to book leave.
  - **Ducks In A Row**: a shooting gallery of corporate ducks. Ties are worth more. Don't shoot Greg.
- **Power grabs:** Brad takes credit, Deborah forms working groups about working groups, the intern presents your roadmap, and a reorg makes you report to the intern.
- **Talk to anyone:** click a person and the camera pushes in on their face, close-up-RPG style.
  - Everyone has a **disposition** towards you (0–100) that lasts all week and changes their face, their greeting and what they'll do for you.
  - Options: small talk, topics, a **persuade** attempt (compliment, joke, boast or lean on them; everyone reacts differently) and a **favour** once they like you. Greg covers for you, Kev keeps your status green, Tyler does a task, Deborah cancels a meeting, the dairy guy starts you a tab.
  - That covers colleagues, HR, IT, reception, the cafeteria lady, Finance in the elevator, the egg man on the bus, the dairy guy, a sunbather at the beach and whoever is in the toilet stall.
- **Go rogue:** insult people, decline all of Deborah's meetings, unplug the server to charge your phone, walk out of meetings, reply-all to the whole company, rename Brad's files, or write your resignation.
  - Word gets around: people who also hate your target like you more; everyone else, a bit less.
  - Enemies retaliate (surprise meetings, "mandatory updates", a video called "the office dinosaur"). Friends help you out.
  - HR complaints: three strikes and you're walked out with a box.
- **The Friday review** weighs visibility and AI usage more than work done. There are many endings, including fired, quit, "not a culture fit" and "a joy to work with".

## Scenes

Studio apartment, bus, lobby/reception, elevator, open-plan desks, big meeting room, small meeting room ("Focus Pod"), cafeteria, toilets, corner dairy and the beach.

## Audio

All sound is synthesised live in the browser with [Tone.js](https://tonejs.github.io/) (MIT, vendored in `js/vendor/`). There are no sound files. It includes:
- office chatter (formant-filtered noise "voices"), keyboards, a droning extractor fan, fluorescent hum
- bus engine and road rumble, waves and seagulls, elevator muzak
- phone rings, flushes, quacks, a cash register
- occasional farts from the occupied toilet stall

Sound starts on your first tap. On a phone, browsers only allow audio after a completed tap, so the button at the bottom says "tap for sound" until audio is actually running. On iPhone, sound also plays with the silent switch on. There's an on/off toggle too.

## Code

| file | what |
|---|---|
| `js/engine.js` | canvas scaling, wobbly line primitives, text, buttons, input (tap, drag, wheel), grain |
| `js/audio.js` | Tone.js ambience beds per scene, plus one-shot sound effects |
| `js/art.js` | people, cast and furniture drawing |
| `js/content.js` | the writing (tasks, meeting lines, messages, posts…) |
| `js/scenes.js` | the 11 scenes: drawing, NPCs and interactive hotspots |
| `js/holidays.js` | destinations and photo credits for WanderLess.travel |
| `js/minis.js` | Ducks In A Row, WanderLess.travel and the FEEDR doomscroll |
| `js/dialogue.js` | talking to people: face zoom, disposition, persuasion, favours, going rogue, HR, retaliation |
| `js/game.js` | state, clock, work hours and pay, body stats, meetings, events, UI, endings |
| `assets/holidays/` | photos from Wikimedia Commons (see `CREDITS.md`) |
