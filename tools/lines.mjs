// What the two voices say. Numbers: a few takes per score. Remarks (r0 … r8, rbust, rwin): pools of lines without numbers,
// one of them is sometimes played after the score. Bands: 0 / 1–19 / 20–39 / 40–59 / 60–79 / 80–99 / 100–139 / 140–179 / 180.
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ',,twenty,thirty,forty,fifty,sixty,seventy,eighty,ninety'.split(',');
const two = n => n < 20 ? ONES[n] : TENS[n / 10 | 0] + (n % 10 ? '-' + ONES[n % 10] : '');
const word = (n, a = 'One') => n < 100 ? two(n) : `${a} hundred` + (n % 100 ? ' and ' + two(n % 100) : '');
const cap = s => s[0].toUpperCase() + s.slice(1);
const many = (n, one, s) => cap(two(n)) + ' ' + (n === 1 ? one : s);
export const MAX = [0, 19, 39, 59, 79, 99, 139, 179, 180];

function swap(t, w) {   // keep the tag and the punctuation of a score take, swap the words
  const [, tag = '', end] = t.match(/^(\[[^\]]+\] )?.*?([.!…]*)$/);
  const loud = /[A-Z]{4}/.test(t);
  return tag + (loud ? w.toUpperCase() : w) + (end || (loud ? '!!!' : '.'));
}

// Number keys, cricket marks, ATC hits and the Shanghai extras (up<n> = 2–3 marks, hype<n> = 4+), all from one score function.
function build(score, special, remarks, shanghaiTakes) {
  const all = {...special};
  for (let n = 0; n <= 180; n++) all[n] = score(n);
  for (let n = 1; n <= 9; n++) all['marks' + n] = score([0, 15, 30, 45, 60, 70, 85, 120, 140, 180][n]).map(t => swap(t, many(n, 'mark', 'marks')));
  for (let n = 1; n <= 3; n++) all['hits' + n] = score([0, 30, 70, 120][n]).map(t => swap(t, many(n, 'hit', 'hits')));
  for (let r = 1; r <= 20; r++) for (let m = 2; m <= 9; m++) {
    const n = m * r, [k, like] = m < 4 ? ['up' + n, 60] : ['hype' + n, 120];
    if (n < (m < 4 ? 40 : 100)) all[k] = score(like).slice(0, shanghaiTakes).map(t => swap(t, cap(word(n))));
  }
  for (const n of [163, 166, 169, 172, 173, 175, 176, 178, 179]) delete all[n];   // impossible visits
  return {...all, ...remarks};
}
const band = (n, list) => list[MAX.findIndex(m => n <= m)];

// ── The caller: pub referee, mocks the low stuff, goes nuts from 100 on ──
const callerScore = n => {
  const w = cap(word(n)), a = cap(word(n, 'A')), W = w.toUpperCase(), l = w.toLowerCase();
  const t = band(n, [
    ['[disappointed] No score.', '[sighs] No score...', '[deadpan] No score.', '[clears throat] Hmm hmm... no score.', '[tsk] Mm-mm. No score.'],
    [`[unimpressed] ${w}.`, `[sighs] ${w}...`, `[deadpan] Just ${l}.`, `[clears throat] Hmm hmm... ${l}.`, `[skeptical] Hmm. ${w}...`],
    [`${w}.`, `[flatly] ${w}.`, `[neutral] ${w}.`, `[bored] ${w}.`, `[clears throat] Hmm hmm. ${w}.`],
    [`${w}!`, `[calm] ${w}.`, `[neutral] ${w}!`, `${w}.`, `[matter-of-fact] ${w}.`],
    [`[pleased] ${w}!`, `[warmly] ${w}!`, `[pleased] ${w}!`, `[upbeat] ${w}!`, `[confident] ${w}!`],
    [`[excited] ${w}!`, `[excited] ${w}!`, `[enthusiastic] ${w}!`, `[upbeat] ${w}!`, `[loudly] ${w}!`],
    [`[screaming] ${W}!!!`, `[laughing maniacally] ${a}!!`, `[ecstatic, shouting] ${w}!!!`, `[hysterical] OH YES! ${w}!!`, `[roaring] ${W}!!!`],
    [`[screaming at the top of his lungs] ${W}!!!`, `[losing his mind] YES! YES! ${W}!!!`, `[howling] ${a}!!!`, `[laughing hysterically] ${w}!! UNBELIEVABLE!`, `[ecstatic screaming] OHHH! ${W}!!!`],
    ['[screaming at the top of his lungs] ONE HUNDRED AND EIGHTYYYYY!!!', '[losing his mind] ONE! HUNDRED! AND! EIGHTY!!!', '[ecstatic screaming] OHHHH! ONE HUNDRED AND EIGHTY!!!', '[hysterical laughter] A HUNDRED AND EIGHTYYY!!!', '[roaring] ONE-EIGHTYYYY!!! [laughs maniacally]'],
  ]);
  if (n === 100) t[4] = '[screaming] TONNNN!!!';
  return t;
};
const caller = build(callerScore, {
  gameshot: ['[screaming] GAME SHOT, AND THE MATCH!!!', '[losing his mind] GAME SHOT! AND THE MATCH!!!', '[laughing maniacally] Game shot, and the MATCH!!', '[roaring] GAME SHOT... AND THE MATCH!!!', '[ecstatic screaming] OHHH! GAME SHOT, AND THE MATCH!!!'],
  leg: ['[excited] Game shot, and the leg!', '[excited] Game shot, and the leg!', '[confident] Game shot, and the leg.', '[upbeat] Game shot! And the leg!', '[pleased] Game shot, and the leg!'],
  shanghai: ['[screaming] SHANGHAIIII!!!', '[losing his mind] SHANG! HAI!!!', '[hysterical] IT\'S A SHANGHAI!!!', '[roaring] SHANGHAIII!!!', '[laughing hysterically] Shanghai! SHANGHAI!!!'],
  eliminated: ['[excited] Player eliminated!', '[dramatic] Eliminated!', '[shouting] Player eliminated!', '[laughs] Gone! Eliminated!', '[excited] And... eliminated!'],
}, {
  r0: ['[laughs] Oh dear, oh dear.', '[groans] Did you even look at the board?', '[mocking] Lovely grouping. Shame it\'s on the wall.', '[clears throat] Hmm hmm. Next!',
    '[sighs] My nan throws better than that. With her left hand.', '[sarcastic] Absolutely world class. Not.', '[laughing] Somebody take his darts away!', '[deadpan] Was that on purpose?',
    '[sighs] Three darts. Nothing. Impressive, really.', '[tsk] Have you tried aiming?', '[mocking] And the crowd goes... silent.', '[laughs] That\'s a new personal worst!',
    '[groans] I need a drink after that.', '[clears throat] Moving on. Quickly.', '[whispering] Nobody saw that. Nobody.', '[sarcastic] The board is the round thing, mate.',
    '[sighs] Wake me up when it gets interesting.', '[laughs] Even the wall is embarrassed.', '[deadpan] Thoughts and prayers.', '[mocking] Ladies and gentlemen... nothing.', '[groans] Ouch. Just ouch.'],
  r1: ['[sighs] Hmm hmm. Not great.', '[unimpressed] Is that it?', '[mocking] Steady on, don\'t hurt yourself.', '[laughs] Pocket money.', '[deadpan] Barely worth writing down.',
    '[tsk] Come on, you\'re better than that. Probably.', '[sarcastic] Careful, you\'ll break a record. The low one.', '[sighs] Bless him.', '[clears throat] Right. Next player, please.',
    '[laughs] Was that a warm-up dart?', '[groans] The ones are not your friends.', '[deadpan] I\'ve seen bigger scores on a bingo card.', '[sighs] Somebody check his glasses.',
    '[laughs] Throwing for the little numbers, are we?', '[unimpressed] Mm. Mm-hmm. Okay.', '[sarcastic] Living on the edge of the board.', '[laughs] The single one strikes again!',
    '[deadpan] That\'s not a score, that\'s a cry for help.', '[tsk] Tsk tsk tsk.', '[mocking] Don\'t worry, it\'s the taking part that counts.', '[sighs] I\'m getting old waiting for a treble.',
    '[laughs] Proper pub darts, that.', '[groans] Have another pint, maybe it helps.', '[whispering] Let\'s pretend that didn\'t happen.', '[mocking] Small but... no, just small.'],
  r2: ['[unimpressed] Bread and butter. Mostly butter.', '[sighs] The classic pub score.', '[deadpan] The usual, then.', '[mocking] Ah, the madhouse special.', '[laughs] One in the twenty, two in the bushes.',
    '[sighs] Hmm hmm. Could be worse. Could be a lot better.', '[unimpressed] Solid. Like a brick. Not in a good way.', '[sarcastic] Thrilling stuff.', '[tsk] Treble twenty is just above, you know.',
    '[laughs] Left, right, everywhere but the treble.', '[deadpan] Wake me up when it\'s over sixty.', '[clears throat] Average. Painfully average.', '[mocking] He\'s warming up. Since last Tuesday.',
    '[sighs] It\'s a score. Technically.', '[laughs] The bed and breakfast of darts.', '[unimpressed] Meh.', '[sarcastic] Hold the front page.', '[deadpan] Nothing to see here, folks.',
    '[laughs] Spray and pray, lads.', '[tsk] So close to being mediocre.', '[sighs] I\'ve had more excitement at the dentist.', '[groans] Come on, give me something!',
    '[mocking] Ooh, living dangerously.', '[deadpan] My goldfish is on the edge of his seat.'],
  r3: ['[neutral] Not bad, not bad.', '[pleased] Now we\'re talking. Quietly.', '[upbeat] Respectable!', '[calm] Keep that up and we\'ll get somewhere.', '[surprised] Oh, he\'s awake!',
    '[warmly] That\'ll do.', '[upbeat] Decent visit, that.', '[laughs] Look at him go! Sort of.', '[confident] Building nicely.', '[pleased] Slowly, slowly.', '[upbeat] Getting there!', '[neutral] Honest work.'],
  r4: ['[pleased] Lovely darts!', '[excited] Oh, that\'s tidy!', '[upbeat] Very nice!', '[warmly] Somebody\'s been practising!', '[impressed] Look at that!',
    '[excited] Now that\'s more like it!', '[upbeat] The treble\'s warming up!', '[pleased] Good throw, good throw!', '[surprised] Where did that come from?', '[excited] Oi oi!'],
  r5: ['[excited] Oh yes!', '[excited] Big darts!', '[impressed] What a visit!', '[loudly] Come on!', '[excited] He\'s on fire!', '[thrilled] Nearly a ton!',
    '[enthusiastic] Brilliant!', '[surprised] Who is this guy?', '[excited] Beautiful!', '[loudly] Get in there!'],
  r6: ['[screaming] YES! YES! YES!', '[laughing maniacally] I CAN\'T BELIEVE IT!', '[screaming] GET IN THERE, YOU BEAUTY!', '[shouting] SOMEBODY CALL THE PROS!',
    '[hysterical] OH MY GOODNESS! OH MY GOODNESS!', '[screaming] WHAT A DART!', '[roaring] THIS IS MADNESS! THIS IS THE MADHOUSE!', '[laughing] HAHAHA! UNREAL!',
    '[screaming] I NEED TO SIT DOWN!', '[ecstatic] THE BOARD IS ON FIRE!', '[shouting] LOCK UP YOUR TREBLES!', '[screaming] WHO TAUGHT YOU THAT?!',
    '[hysterical] I\'M SHAKING! I\'M ACTUALLY SHAKING!', '[roaring] OHHHH! COME ON!', '[laughing maniacally] SOMEBODY STOP HIM!'],
  r7: ['[screaming at the top of his lungs] UNBELIEVABLE! ABSOLUTELY UNBELIEVABLE!', '[losing his mind] I\'VE LOST MY VOICE! I\'VE LOST MY MIND!', '[hysterical] SOMEBODY GET THIS MAN A TROPHY!',
    '[screaming] THE ROOF! THE ROOF IS COMING OFF!', '[ecstatic screaming] I\'M CRYING! I\'M ACTUALLY CRYING!', '[roaring] WORLD CHAMPIONSHIP DARTS! RIGHT HERE!',
    '[laughing hysterically] THAT\'S ILLEGAL! THAT SHOULD BE ILLEGAL!', '[screaming] TELL YOUR MOTHER! TELL EVERYONE!', '[howling] AWOOOO! WHAT A VISIT!',
    '[losing his mind] I\'M QUITTING MY JOB TO WATCH THIS!', '[screaming] TREBLES! TREBLES EVERYWHERE!', '[hysterical] CALL AN AMBULANCE! NOT FOR ME, FOR THE BOARD!',
    '[roaring] THE MADHOUSE HAS GONE MAD!', '[screaming] I CAN\'T FEEL MY LEGS!', '[ecstatic] THIS IS THE GREATEST DAY OF MY LIFE!'],
  r8: ['[screaming] THREE IN THE BED! THREE IN THE BED!', '[losing his mind] MAXIMUM! MAXIMUM! MAXIMUMMM!', '[sobbing with joy] I\'VE WAITED MY WHOLE LIFE FOR THIS!', '[screaming] THE PERFECT VISIT!',
    '[hysterical laughter] NOBODY WILL BELIEVE THIS! NOBODY!', '[roaring] FRAME IT! FRAME THE BOARD!', '[screaming] DRINKS ARE ON HIM!', '[losing his mind] I\'M GOING TO NEED A LIE DOWN!',
    '[screaming at the top of his lungs] GOD SAVE THE TREBLE TWENTY!', '[ecstatic] THE MADHOUSE ERUPTS!', '[screaming] RING THE BELLS! RING ALL THE BELLS!', '[howling] OHHHHHHHH YESSSSS!'],
  rbust: ['[laughs] Greedy, greedy.', '[mocking] Too much, mate. Way too much.', '[groans] Oh no. Oh no no no.', '[sighs] Maths is hard, isn\'t it?', '[laughing] Back to school!',
    '[deadpan] Did anyone teach you subtraction?', '[tsk] Ambitious. Wrong, but ambitious.', '[sarcastic] Brilliant. Now do it again, but less.', '[groans] So close. So very far.',
    '[mocking] Calculator\'s in the drawer.', '[sighs] And all that for nothing.', '[laughs] Whoopsie daisy!', '[deadpan] Score stays. Dignity doesn\'t.', '[laughing] Get the popcorn!'],
  rwin: ['[screaming] WHAT A CHAMPION!', '[excited] Drinks on the winner!', '[laughing] And the rest of you, back to training!', '[thrilled] The king of the madhouse!', '[shouting] BOW DOWN! BOW DOWN!',
    '[excited] That\'s how it\'s done, ladies and gentlemen!', '[laughing] The losers buy the next round!', '[proudly] Remember this day, people!', '[screaming] UNSTOPPABLE!',
    '[excited] Get the trophy! Any trophy!', '[laughs] Somebody console the others.', '[roaring] MADHOUSE CHAMPION!'],
}, 3);

// ── The narrator: hushed nature documentary, deeply amused by bad darts, loses all composure at big scores ──
const narratorScore = n => {
  const w = cap(word(n)), l = w.toLowerCase();
  return band(n, [
    ['[whispering] Nothing.', '[softly] No score… none at all.', '[sighs] Nothing… once again.'],
    [`[whispering] ${w}…`, `[softly] ${w}. [sighs]`, `[hushed] Just ${l}…`],
    [`[softly] ${w}.`, `[hushed] ${w}…`, `[calmly] ${w}.`],
    [`[softly] ${w}.`, `[warmly] ${w}.`, `[curious] ${w}…`],
    [`[warmly] ${w}.`, `[pleased] ${w}…`, `[curious] ${w}!`],
    [`[impressed] ${w}.`, `[quietly impressed] ${w}!`, `[warmly] ${w}…`],
    [`[gasps] ${w}!`, `[breathless] ${w}…`, `[in awe] ${w}!`],
    [`[gasps] ${w}!!`, `[trembling with awe] ${w}…`, `[breathless, excited] ${w}!`],
    ['[gasps] One hundred… and eighty!', '[emotional] One hundred and eighty…', '[in disbelief] A hundred… and eighty!!'],
  ]);
};
const narrator = build(narratorScore, {
  gameshot: ['[softly] And there it is… game shot. And the match.', '[in awe] Game shot… and the match.', '[whispering] The hunt… is over. Game shot, and the match.'],
  leg: ['[softly] Game shot… and the leg.', '[warmly] And the leg… is taken.', '[whispering] Game shot. The leg… falls.'],
  shanghai: ['[gasps] Shanghai! A creature so rare… it was thought extinct.', '[in awe] Shanghai…', '[breathless] A Shanghai! Single, double, treble… nature\'s perfect sequence.'],
  eliminated: ['[softly] And just like that… eliminated.', '[whispering] He has been… removed from the herd.', '[sighs] Eliminated. The circle of life… is cruel.'],
}, {
  r0: ['Not a single point. In the animal kingdom… this would mean starvation.', 'The darts have landed… somewhere. Science may never know where.',
    'Here we see the male… attempting to impress. It has not worked.', 'Remarkable. Three darts… and the board… remains completely unharmed.',
    '[whispering] The pack watches in silence. Some… are trying not to laugh.', 'Even the wall… has been more successful tonight.', 'A display… so poor… it may well be a defence mechanism.',
    'In forty years of observation… I have rarely seen… such commitment… to missing.', 'He stares at the board. The board… stares back.', 'This creature… has clearly never encountered a dartboard before.',
    '[sighs] One wonders… whether he is aiming… at all.', 'The darts lie scattered… like the hopes… of his teammates.', 'Nature… does not always reward effort. Nor, it seems… does darts.',
    '[whispering] A rare sight. The zero. Although in this habitat… not so rare.', 'He retreats… to the bar. The natural refuge… of the defeated.', 'Like the dodo… his score… has vanished entirely.',
    'Even a blindfolded lemur… would have hit something.', '[whispering] We must stay very quiet. He is… embarrassed.', 'Somewhere… a darts coach… is weeping softly.',
    'The board… was right there. It did not move.', 'Evolution… has clearly skipped this one.', 'He will tell his friends… it was the lighting.',
    '[chuckles] Extraordinary. Truly… extraordinarily bad.', 'For a moment… I thought he was throwing… at a different board.', 'And so… the long, cold winter… begins.'],
  r1: ['A meagre offering. But in the wild… one takes… what one can.', 'The single one… the natural habitat… of the madhouse player.',
    'Like a hedgehog crossing a motorway… progress is slow… and painful.', '[whispering] He believes this was a good throw. We will not tell him.', 'The scavenger… content with scraps.',
    'Small numbers. The staple diet… of this particular species.', 'Observe… the confident walk to the board. Entirely unjustified.', 'Hmm. Even the pigeons… are unimpressed.',
    'In nature… every point counts. He will need… a great many more.', 'Tiny… fragile… almost invisible. Much like his chances.',
    'He circles the treble twenty… like a vulture. And misses it… like one.', 'The ones and fives… a well-trodden path… for the lost.', '[sighs] Survival… is not guaranteed.',
    'A low score. The others sense weakness… and edge closer.', 'This… is what experts call… a learning experience.',
    '[whispering] The darts cluster around the ones… like moths… to a very dim lamp.', 'One must admire his persistence. Not his aim. Just his persistence.',
    'He glances at the scoreboard… then quickly… looks away.', 'Even a sloth… would have scored more. And faster.', '[chuckles] Oh dear. Oh… dear.',
    'A modest return. Modest… in the way a puddle is modest… next to the ocean.', 'The colony murmurs. It is not… a supportive murmur.', 'He blames the darts. The darts… blame him.',
    'Here, the young male tests his strength. He has very little.', '[chuckles] Quite pathetic. Beautifully, wonderfully… pathetic.', 'The treble twenty… remains… a distant legend.',
    'A score… so small… it can only be seen… under a microscope.', 'He will remember this moment. Unfortunately… so will we.',
    'Patience. Even the tortoise… gets there eventually. Usually.', '[whispering] Let us give him… a moment… to compose himself.'],
  r2: ['The most common call… of the pub dweller.', 'Ah. The bed and breakfast. A humble shelter… for humble players.', 'Neither feast… nor famine. Simply… lunch.',
    'He has hit… the number next to the one he wanted. A classic.', 'An average score… from an average creature… on an average day.',
    'Solid. Unremarkable. Like a cow… standing in a field.', '[sighs] The herd moves on… none the wiser.', 'Here… mediocrity thrives… in its natural environment.',
    'The twenty… flanked by its treacherous neighbours… the one and the five.', 'Respectable… if one squints.', 'He nods… as if this was the plan. It was not the plan.',
    'Not quite a hunter. Not quite prey. Merely… present.', 'A score that says… I was here. And very little else.', 'The others barely look up… from their drinks.',
    'Like the humble earthworm… unglamorous… but alive.', '[whispering] Steady. Unspectacular. Perfectly… forgettable.', 'He has scored. Technically. Scientists are satisfied.',
    'In the great darts food chain… somewhere near the plankton.', 'This is the sound… of a man… going through the motions.', 'The darts land in a scatter… like startled sparrows.',
    'He was aiming for greatness. He found… the suburbs.', 'Mid-table. Mid-board. Mid-life.', 'An honest effort. Honest… and rather dull.',
    'The crowd… what little there is… claps politely.', '[chuckles] One in the treble… two on holiday.', 'Survival… for now.',
    'The madhouse rhythm. Throw… miss… sigh… repeat.', 'Some days… the board gives. Today… it merely tolerates.', 'Like a penguin on land… functional… but not graceful.',
    'It is… a score. Let us leave it at that.'],
  r3: ['Now this… is more like it. The creature… awakens.', 'A respectable catch. The family… will eat tonight.', 'Signs of life… in the madhouse.',
    'He straightens up. Confidence… a dangerous thing.', 'Quietly… competently… he gets on with it.', 'Not spectacular… but the others… have noticed.',
    'A healthy specimen… in reasonable condition.', 'The first green shoots… of spring.', '[softly] Progress. Slow… but genuine.', 'The herd… shifts uneasily.',
    'Like the salmon… swimming upstream… he persists.', 'He has found… the right half… of the board.', 'A tidy little visit. Almost… professional.',
    '[curious] Is this… improvement? We shall see.', 'The beer… appears to be working.'],
  r4: ['Remarkable. The creature… has discovered the treble.', 'A fine display. His rivals… are suddenly very quiet.', 'The hunter… has found his prey.',
    '[impressed] Elegant. Precise. Almost… beautiful.', 'Like the peregrine falcon… swift… and deadly.', 'Now he is getting… dangerous.', 'The pack leader… stirs.',
    '[whispering] A very good visit. Don\'t tell him… he\'ll get cocky.', 'Observe the swagger… as he retrieves his darts.', '[warmly] One could almost… mistake him for a player.',
    'The others… reach for their drinks… nervously.', 'Nature\'s finest… or at least… the madhouse\'s.'],
  r5: ['[impressed] Extraordinary. The alpha… has emerged.', 'Magnificent. Truly… magnificent.', 'The trebles… surrender… one by one.', '[in awe] Rarely… have I seen such hunger.',
    'Like a lion… on the plains of the Serengeti… he strikes.', 'The board… trembles.', 'The others… exchange worried glances.', 'A display of raw power… barely contained.',
    '[breathless] This… is what we came here to see.', 'The herd parts… as the champion walks back.', '[quietly impressed] Very… very… good.', 'Somewhere… a professional… is feeling threatened.'],
  r6: ['[gasps] I have waited… my entire career… to witness this.', '[breathless] Extraordinary! The rarest of creatures… the ton!', 'I must remain calm… I am… not remaining calm.',
    '[in awe] The pack… falls silent… in reverence.', '[gasps] Good heavens! I dropped my binoculars.', '[excited] Remarkable! Simply… remarkable!', 'In all my years… oh, this is wonderful!',
    '[laughs with delight] The beast… is magnificent!', '[breathless] The trebles… they\'re all… they\'re all trebles!', '[gasps] The camera crew… is cheering!',
    '[whispering excitedly] Don\'t move. Don\'t breathe. We are witnessing history.', '[in awe] Like a whale breaching… out of a calm sea!', '[excited] Mother nature… is showing off!',
    'Oh my! Oh my… word!', '[gasps] Somebody… fetch the producer!'],
  r7: ['[shouting with excitement] I have lost all composure! And I don\'t care!', '[breathless] Forty years in the jungle… and THIS… is the best thing I\'ve seen!',
    '[screaming with joy] THE APEX PREDATOR!', '[in awe] I\'m weeping. The cameraman… is weeping.', '[excitedly] The gorillas… would bow… to this man!',
    '[gasps] Stop the documentary! We have found… our ending!', '[shouting] EXTRAORDINARY! UTTERLY… EXTRAORDINARY!', '[laughing in disbelief] This is not natural! This is not… natural!',
    '[breathless] My heart… my old heart… cannot take this!', '[shouting] THE KING… OF THE MADHOUSE JUNGLE!', '[emotional] I knew… one day… I knew he could do it.',
    '[excited] Quick! Somebody alert… the Royal Society!', '[gasps] The ancient trebles… have awakened!', '[shouting with joy] NATURE… IS… HEALING!',
    '[ecstatic] Cancel the penguins! We\'re filming THIS now!'],
  r8: ['[emotional] In forty years… I have never seen anything… quite so beautiful.', '[shouting] THE MAXIMUM! The legendary… mythical… MAXIMUM!',
    '[sobbing] Three darts. One bed. Perfect harmony.', '[screaming with joy] I\'M RETIRING! I\'VE SEEN IT ALL!', '[breathless] Like a solar eclipse over the Serengeti… once in a lifetime.',
    '[in awe] The universe… has aligned… in the treble twenty.', '[shouting] RING THE BELLS OF EVERY CATHEDRAL IN ENGLAND!', '[emotional] Somewhere… a pride of lions… is applauding.',
    '[laughing hysterically] I can\'t! I simply cannot! MAGNIFICENT!', '[whispering, trembling] Don\'t… anyone… move. This moment… is sacred.',
    '[shouting] SIR! SIR, I AM YOUR BIGGEST FAN!', '[emotional] Darwin… would have wept.'],
  rbust: ['Too far. [sighs] Ambition… the great killer… of the savannah.', 'Greed. The downfall… of so many species.', 'He reached for more… than nature allowed.',
    '[chuckles] Mathematics. His natural predator.', 'Like Icarus… he flew too close… to the treble.', '[sighs] All that effort… returned to the wild… unused.',
    'The calculation… went horribly… horribly wrong.', '[whispering] He does not yet realise… what he has done.', 'A tragic miscalculation. The herd… shakes its head.',
    'Overconfidence. Nature\'s way… of thinning the herd.', 'He has bust… and with it… a little piece… of his soul.', 'Subtraction. A skill… this species… has not yet evolved.',
    'Like a cheetah… overshooting the gazelle… and running into a tree.', 'So close. And yet… so tragically… far.', '[chuckles] Back to where he started. As the river returns… to the sea.',
    'The scoreboard… remains unmoved. Unlike his teammates… who are laughing.', 'He counted on his fingers. He ran out of fingers.', 'A bold strategy. Boldly… wrong.',
    '[whispering] Bust. The cruellest word… in the madhouse.', 'Hope rises… and falls… like the tide.'],
  rwin: ['And so… the sun sets… on another game. The victor… basks in glory.', 'The champion… returns to the watering hole… to receive his tributes.',
    'The defeated… slink away… to lick their wounds.', 'Nature has chosen. Not wisely, perhaps… but it has chosen.', 'Tomorrow… they will return. They always do.',
    'The alpha… has claimed his territory. For today.', '[warmly] A fitting end… to a brutal contest.', 'The circle of life… continues. The losers… buy the drinks.',
    'And thus… the strongest survives. The rest… go back to work.', 'He will tell this story… for years. Mostly… exaggerated.', '[softly] The madhouse falls quiet… until next time.',
    'A worthy champion… in a field… of questionable quality.', 'The herd… must now accept… a new leader.',
    '[chuckles] Some will call it skill. Others… luck. I call it… nature.', 'And here… our story ends. For now.'],
}, 2);

// id: ElevenLabs voice. The narrator is a voice designed in ElevenLabs (Voice Design), not a clone of anyone.
export const VOICES = {
  caller: {dir: 'www/voice', id: 'YiFqsKOOu0887VStMjSy', lines: caller},
  narrator: {dir: 'www/voice/narrator', id: process.env.NARRATOR_ID, lines: narrator},
};
