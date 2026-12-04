'use strict';
// ---------------------------------------------------------------------------
// Writing. All of it deadpan. All of it, sadly, plausible.
// ---------------------------------------------------------------------------

const TASK_NAMES = [
  'Move the logo 2px to the left',
  'Rename Q3_final_FINAL_v2.xlsx',
  'Reply "sounds good!" to Greg',
  'Add a slide that just says SYNERGY',
  'Change the font from Arial to Arial (bold)',
  'Fill in the form about forms',
  'Update the "last updated" date',
  'Make the button "pop" more',
  'Summarise a one-line email',
  'Approve your own leave request',
  'Find the meeting link for the meeting about links',
  'Write "Agenda: TBD" in the agenda',
  'Copy cell A1 into cell B1',
  'Turn the dashboard off and on again',
  'Book a room for the meeting about rooms',
  'Add "AI-powered" to the product name',
  'Make the green slightly less green',
  'Send the deck "as a PDF this time"',
  'Remove the comma Greg added',
  'Re-add the comma Greg removed',
  'Change "utilise" to "use"',
  'Archive the archive folder',
  'Write your own performance self-assessment',
  'Update your LinkedUp headline to "AI-first"',
];

const MEETING_TITLES = [
  'Alignment Sync re: Alignment',
  'Pre-Meeting for the 3pm',
  'AI Transformation Town Hall',
  'Q3 Retro-Pro-Spective',
  'Synergy Workshop (Mandatory Fun)',
  'Brainstorm: Better Brainstorming',
  'OKR Re-Baselining Deep Dive',
  'Lunch & Learn (no lunch)',
  'Strategy Offsite (Onsite)',
  'Stakeholder Touch Base',
  'Quick Sync (60 mins)',
  'Roadmap Roadmap Review',
  'Culture Deck Feedback Session',
];

const MEETING_LINES = [
  '{host}: "can everyone see my screen?" nobody can see the screen.',
  '{host}: "let\'s just take a step back and level-set."',
  '{host}: "this is a safe space for ideas. that idea is bad, though."',
  '{host}: "how can we leverage AI here?" nobody knows where "here" is.',
  '{host}: "I\'ll keep this short." it will not be short.',
  '{host} shares a slide that just says "WHY?" in 96pt font. nobody knows either.',
  '{host}: "so, who wants to own this?" everyone looks at you.',
  '{host}: "we\'re not going to boil the ocean. but we are going to heat it significantly."',
  'the intern asks OfficeBrain™ a question out loud. it answers. people clap.',
  '{host}: "let\'s put a pin in that." the pin board is full. it has been full since 2019.',
  '{host}: "sorry, you go." "no, you go." nobody goes for 40 seconds.',
  '{host}: "just to play devil\'s advocate..." the devil does not need this.',
  '{host} reads the slide out loud, word for word, very slowly.',
  '{host}: "what does success look like?" someone says "less meetings". the room goes cold.',
  'someone joins late and asks for a quick recap. the recap takes longer than the meeting.',
  '{host}: "I think what Brad is trying to say..." Brad was not trying to say anything.',
];

const ZONE_LINES = [
  'you zone out. you think about a sandwich you had in 2016. it was a good sandwich.',
  'you zone out. you count the ceiling tiles. there are 48. there were 48 last time.',
  'you zone out. you wonder if the plant in the corner is real. it is not. neither are you, maybe.',
  'you zone out. you mentally rearrange your studio apartment. there is only one way it fits.',
];

const HUDL_MSGS = [
  'Greg: "quick q" — no further message. it has been 3 hours.',
  'Deborah: "per my last email". there was no last email.',
  '#general: "whoever took my yoghurt from the fridge, I know."',
  'Brad: "👀". that\'s it. that\'s the message.',
  'IT: "please do not open suspicious emails" — sent as a suspicious email.',
  'HR: "it\'s wellness week! please take a mandatory 4-minute breathing break before 3:04pm."',
  '#random: someone posted a photo of their dog. 46 reactions. your project update has 0.',
  'Tyler (intern): "hey I automated your job lol. jk. unless?"',
  'Greg: "are we still using humans for the Q3 deck?"',
  'Calendar: Deborah has moved "Sync" one minute earlier. for "efficiency".',
  'Kev (IT): "have you tried turning yourself off and on again"',
  '#wins: Brad posted a screenshot of your spreadsheet. caption: "proud of what I built 🚀"',
  'Deborah reacted 👍 to a message you deleted.',
  'OfficeBrain™: "I noticed you haven\'t used me in 47 minutes. is everything ok? 🙂"',
  'Greg: "can you send me the thing" — you will never know what the thing is.',
];

const LINKEDUP_POSTS = [
  '"I laid off 400 people. here\'s what it taught me about B2B sales." 12k likes.',
  '"agree?" — a photo of a sunset. 3k likes.',
  '"my 4am routine: wake up. gratitude. ice bath. disrupt." 8k likes.',
  '"AI won\'t replace you. a person using AI will. that person is me. hire me."',
  '"I cried in the board meeting today. thank you for 1.2M impressions."',
  '"thrilled to announce I\'m now Chief Vibes Officer!" you went to school with him. he ate a crayon.',
  '"what my toddler taught me about synergy" — a 900-word post. the toddler is fine.',
  '"hot take: meetings are good actually" — posted by Deborah.',
];

const CALL_LINES = [
  '{who} shares their screen. it\'s their desktop. they look for a file for most of the call.',
  '{who} wanted to "quickly align". you are now aligned. nothing else has changed.',
  '{who} called by accident. neither of you hangs up for a while, out of politeness.',
  '{who}\'s dog barks for the entire call. it is the best part of your day.',
  '{who} asks if you\'ve "had a chance to look at the thing". you haven\'t. there is no thing.',
  '{who} says "you\'re on mute" four times. you are not on mute. they are.',
];

const ELEVATOR_TALK = [
  'a man from Finance says "nearly friday!" it is {day}.',
  'someone gets in and presses every button. you will now visit every floor.',
  'you and a stranger both watch the numbers change with enormous interest.',
  'the elevator plays a smooth jazz cover of a song about quitting your job.',
  'Greg gets in. he says "busy?" and gets out before you can answer.',
  'someone says "going up?" the elevator only goes up from here. you\'re at the bottom.',
  'a person you\'ve worked with for 3 years says "sorry, I don\'t think we\'ve met."',
];

const BUS_EVENTS = [
  'a man eats a boiled egg next to you. then a second egg. he looks at you like you\'re the problem.',
  'the bus terminates early for "operational reasons". you walk the last bit. (+10 min)',
  'you see your manager on the bus. you both pretend not to. for 25 minutes.',
  'someone is on speakerphone discussing their own performance review. it\'s going badly.',
  'you get a seat! the best thing that will happen today has already happened.',
  'you answer emails on your phone. the commute is now unpaid work.',
  'the bus smells like hot chips and regret. mostly regret.',
  'a kid stares at you the whole ride. you look how you feel.',
];

const DAIRY_LINES = [
  'he says "you look tired". you are.',
  'the radio is playing the cricket. it has been the same over for an hour.',
  'he says "mince and cheese is good today". he says this every day. it is always true.',
  'he asks how work is. you say "yeah". he nods. he understands completely.',
  'he says his cousin got replaced by an AI. the AI also got replaced by an AI.',
];

const MIRROR_LINES = [
  'you look at yourself. you look like a "per my last email".',
  'you check your teeth. you check your eyes. they\'re all still there.',
  'you practise your "excited about this next chapter" face. it is not convincing.',
  'you notice a new grey hair. it is called Deborah.',
];

const DAY_FLAVOUR = [
  'the alarm goes off. it has always been going off.',
  'you dreamt about a spreadsheet. you were cell B12. you were empty.',
  'it\'s the middle of the week. everything is the middle of the week.',
  'the return-to-office policy says "flexibility". your badge says "required".',
  'friday. the word feels like a promise that has been broken before. also: payday.',
  'saturday. no alarm. you wake up at the alarm time anyway, out of spite.',
  'sunday. you can hear monday coming, like a bus you don\'t want to catch.',
];
