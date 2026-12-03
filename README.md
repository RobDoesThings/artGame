# PER MY LAST EMAIL

A satirical, browser-based survival game about the modern workplace: remote days, pointless meetings, surprise calls, AI mandates, colleagues grabbing for power, and a body that keeps needing things.

The art is crude and deadpan in a lo-fi internet-animation style: wobbly "boiling" ink lines, flat muted colours, film grain and plain subtitle captions. The characters and setting are original.

## Play

There's no build step and no dependencies. Serve the folder and open it:

```
python3 -m http.server 8000
# open http://localhost:8000
```

It works on desktop and mobile (turn your phone sideways). Any static host, such as GitHub Pages, can serve it as is.

## How it works

- **One week at SYNERGEX:** Mon, Wed and Thu are office days. Tue and Fri are work-from-home days. Friday ends with Greg's performance review.
- **Five bars:** hunger, energy, stress, pee and poop. Let them max out (or energy hit zero) and things happen: accidents, fainting, falling asleep standing up, small quiet breakdowns.
- **The work is trivially easy:** do it by hand (honest, invisible) or ask OfficeBrain™ (instant, sometimes unhinged, and leadership loves it).
- **Meetings and calls:** a calendar of meetings, Hudl calls, "got 5 mins?" and pings. Each meeting gives you a few choices ("let's take this offline", "could AI help here?").
- **Power grabs:** Brad takes credit, Deborah forms working groups about working groups, the intern presents your roadmap, and a reorg makes you report to the intern.
- **The review weighs visibility and AI usage more than work done.** There are several endings.

## Scenes

Studio apartment (home), bus, lobby/reception, elevator, open-plan desks, big meeting room, small meeting room ("Focus Pod"), cafeteria, toilets and the corner dairy.

## Code

| file | what |
|---|---|
| `js/engine.js` | canvas scaling, wobbly line primitives, text, buttons, input, grain |
| `js/art.js` | people, cast and furniture drawing |
| `js/content.js` | all the writing (tasks, meeting lines, messages, posts…) |
| `js/scenes.js` | the 10 scenes: drawing, NPCs and interactive hotspots |
| `js/game.js` | state, clock, body stats, meetings, events, work, UI, endings |
