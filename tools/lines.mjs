// What the two voices say. Numbers: a few takes per score. Remarks (r0 … r8, rbust, rwin): pools of lines without numbers,
// one of them is sometimes played after the score. A line ending in @word is only true in that case (facts() in www/js/moment.js): it is never said otherwise. Bands: 0 / 1–19 / 20–39 / 40–59 / 60–79 / 80–99 / 100–139 / 140–179 / 180.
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

// Number keys, cricket marks, numbers moved on in Around the Clock (go<n>) and the Shanghai extras (up<n> = 2–3 marks, hype<n> = 4+), all from one score function.
function build(score, special, remarks, shanghaiTakes) {
  const all = {...special};
  for (let n = 0; n <= 180; n++) all[n] = score(n);
  for (let n = 1; n <= 9; n++) all['marks' + n] = score([0, 15, 30, 45, 60, 70, 85, 120, 140, 180][n]).map(t => swap(t, many(n, 'mark', 'marks')));
  for (let n = 1; n <= 9; n++) all['go' + n] = score([0, 30, 45, 60, 70, 85, 110, 120, 139, 140][n]).slice(0, 2).map(t => swap(t, cap(two(n))));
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
  r0: ['[laughs] Oh dear, oh dear.', '[groans] Did you even look at the board? @miss', '[mocking] Lovely grouping. Shame it\'s on the wall. @miss', '[clears throat] Hmm hmm. Next!',
    '[sighs] My nan throws better than that. With her left hand.', '[sarcastic] Absolutely world class. Not.', '[laughing] Somebody take those darts away!', '[deadpan] Was that on purpose?',
    '[sighs] Three darts. Nothing. Impressive, really.', '[tsk] Have you tried aiming?', '[mocking] And the crowd goes... silent.', '[laughs] That\'s a new personal worst!',
    '[groans] I need a drink after that.', '[clears throat] Moving on. Quickly.', '[whispering] Nobody saw that. Nobody.', '[sarcastic] The board is the round thing, by the way. @miss',
    '[sighs] Wake me up when it gets interesting.', '[laughs] Even the wall is embarrassed. @miss', '[deadpan] Thoughts and prayers.', '[mocking] Ladies and gentlemen... nothing.', '[groans] Ouch. Just ouch.'],
  r1: ['[sighs] Hmm hmm. Not great.', '[unimpressed] Is that it?', '[mocking] Steady on, don\'t hurt yourself.', '[laughs] Pocket money.', '[deadpan] Barely worth writing down.',
    '[tsk] Come on, you\'re better than that. Probably.', '[sarcastic] Careful, you\'ll break a record. The low one.', '[sighs] Bless. At least you showed up.', '[clears throat] Right. Next player, please. @many',
    '[laughs] Was that a warm-up dart?', '[groans] The ones are not your friends. @ones', '[deadpan] I\'ve seen bigger scores on a bingo card. @pts', '[sighs] Free eye test, anyone?',
    '[laughs] Throwing for the little numbers, are we? @pts', '[unimpressed] Mm. Mm-hmm. Okay.', '[sarcastic] Living on the edge of the board.', '[laughs] The single one strikes again! @ones',
    '[deadpan] That\'s not a score, that\'s a cry for help.', '[tsk] Tsk tsk tsk.', '[mocking] Don\'t worry, it\'s the taking part that counts.', '[sighs] I\'m getting old waiting for a treble. @notreble',
    '[laughs] Proper pub darts, that.', '[groans] Have another pint, maybe it helps.', '[whispering] Let\'s pretend that didn\'t happen.', '[mocking] Small but... no, just small.'],
  r2: ['[unimpressed] Bread and butter. Mostly butter.', '[sighs] The classic pub score. @bnb', '[deadpan] The usual, then.', '[mocking] Ah, the madhouse special. @bnb', '[laughs] One in the twenty, two in the bushes. @one20',
    '[sighs] Hmm hmm. Could be worse. Could be a lot better.', '[unimpressed] Solid. Like a brick. Not in a good way.', '[sarcastic] Thrilling stuff.', '[tsk] Treble twenty is just above, you know. @near',
    '[laughs] Left, right, everywhere but the treble. @notreble', '[deadpan] Wake me up when it\'s over sixty. @pts', '[clears throat] Average. Painfully average. @pts', '[mocking] Still warming up. Since last Tuesday.',
    '[sighs] It\'s a score. Technically.', '[laughs] The bed and breakfast of darts. @bnb', '[unimpressed] Meh.', '[sarcastic] Hold the front page.', '[deadpan] Nothing to see here, folks.',
    '[flatly] Spray and pray, everyone.', '[tsk] So close to being mediocre.', '[sighs] I\'ve had more excitement at the dentist.', '[groans] Come on, give me something!',
    '[mocking] Ooh, living dangerously.', '[deadpan] My goldfish is on the edge of its seat.'],
  r3: ['[neutral] Not bad, not bad.', '[pleased] Now we\'re talking. Quietly.', '[upbeat] Respectable!', '[calm] Keep that up and we\'ll get somewhere.', '[surprised] Oh, we\'re awake!',
    '[warmly] That\'ll do.', '[upbeat] Decent visit, that.', '[laughs] Look at that! Going places! Sort of.', '[confident] Building nicely.', '[pleased] Slowly, slowly.', '[upbeat] Getting there!', '[neutral] Honest work.'],
  r4: ['[pleased] Lovely darts!', '[excited] Oh, that\'s tidy!', '[upbeat] Very nice!', '[warmly] Somebody\'s been practising!', '[impressed] Look at that!',
    '[excited] Now that\'s more like it!', '[upbeat] The treble\'s warming up! @treble', '[pleased] Good throw, good throw!', '[surprised] Where did that come from?', '[excited] Oi oi!'],
  r5: ['[excited] Oh yes!', '[excited] Big darts!', '[impressed] What a visit!', '[loudly] Come on!', '[excited] We have a fire on the oche!', '[thrilled] Nearly a ton! @nearton',
    '[enthusiastic] Brilliant!', '[excited] Who IS this?', '[excited] Beautiful!', '[loudly] Get in there!'],
  r6: ['[screaming] YES! YES! YES!', '[laughing maniacally] I CAN\'T BELIEVE IT!', '[screaming] GET IN THERE, YOU BEAUTY!', '[shouting] SOMEBODY CALL THE PROS!',
    '[hysterical] OH MY GOODNESS! OH MY GOODNESS!', '[screaming] WHAT A DART!', '[roaring] THIS IS MADNESS! THIS IS THE MADHOUSE!', '[laughing] HAHAHA! UNREAL!',
    '[screaming] I NEED TO SIT DOWN!', '[ecstatic] THE BOARD IS ON FIRE!', '[shouting] LOCK UP YOUR TREBLES! @treble', '[screaming] WHO TAUGHT YOU THAT?!',
    '[hysterical] I\'M SHAKING! I\'M ACTUALLY SHAKING!', '[roaring] OHHHH! COME ON!', '[laughing maniacally] SOMEBODY STOP THIS PLAYER!'],
  r7: ['[screaming at the top of his lungs] UNBELIEVABLE! ABSOLUTELY UNBELIEVABLE!', '[losing his mind] I\'VE LOST MY VOICE! I\'VE LOST MY MIND!', '[hysterical] SOMEBODY FETCH A TROPHY! ANY TROPHY!',
    '[screaming] THE ROOF! THE ROOF IS COMING OFF!', '[ecstatic screaming] I\'M CRYING! I\'M ACTUALLY CRYING!', '[roaring] WORLD CHAMPIONSHIP DARTS! RIGHT HERE!',
    '[laughing hysterically] THAT\'S ILLEGAL! THAT SHOULD BE ILLEGAL!', '[screaming] TELL YOUR MOTHER! TELL EVERYONE!', '[howling] AWOOOO! WHAT A VISIT!',
    '[losing his mind] I\'M QUITTING MY JOB TO WATCH THIS!', '[screaming] TREBLES! TREBLES EVERYWHERE! @trebles', '[hysterical] CALL AN AMBULANCE! NOT FOR ME, FOR THE BOARD!',
    '[roaring] THE MADHOUSE HAS GONE MAD!', '[screaming] I CAN\'T FEEL MY LEGS!', '[ecstatic] THIS IS THE GREATEST DAY OF MY LIFE!'],
  r8: ['[screaming] THREE IN THE BED! THREE IN THE BED! @bed', '[losing his mind] MAXIMUM! MAXIMUM! MAXIMUMMM! @pts', '[sobbing with joy] I\'VE WAITED MY WHOLE LIFE FOR THIS!', '[screaming] THE PERFECT VISIT!',
    '[hysterical laughter] NOBODY WILL BELIEVE THIS! NOBODY!', '[roaring] FRAME IT! FRAME THE BOARD!', '[screaming] DRINKS ARE ON EVERYBODY!', '[losing his mind] I\'M GOING TO NEED A LIE DOWN!',
    '[screaming at the top of his lungs] GOD SAVE THE TREBLE TWENTY! @pts', '[ecstatic] THE MADHOUSE ERUPTS!', '[screaming] RING THE BELLS! RING ALL THE BELLS!', '[howling] OHHHHHHHH YESSSSS!'],
  rbust: ['[laughs] Greedy, greedy. @over', '[mocking] Too much. Way, way too much. @over', '[groans] Oh no. Oh no no no.', '[sighs] Maths is hard, isn\'t it?', '[laughing] Back to school!',
    '[deadpan] Did anyone teach you subtraction?', '[tsk] Ambitious. Wrong, but ambitious.', '[sarcastic] Brilliant. Now do it again, but less. @over', '[groans] So close. So very far. @whisker',
    '[mocking] Calculator\'s in the drawer.', '[sighs] And all that for nothing.', '[laughs] Whoopsie daisy!', '[deadpan] Score stays. Dignity doesn\'t.', '[laughing] Get the popcorn!'],
  rwin: ['[screaming] WHAT A CHAMPION!', '[excited] Drinks on the winner!', '[laughing] And the rest of you, back to training! @crowd', '[thrilled] We have a new ruler of the madhouse!', '[shouting] BOW DOWN! BOW DOWN!',
    '[excited] That\'s how it\'s done, ladies and gentlemen!', '[laughing] The losers buy the next round! @crowd', '[proudly] Remember this day, people!', '[screaming] UNSTOPPABLE!',
    '[excited] Get the trophy! Any trophy!', '[laughs] Somebody console the others. @crowd', '[roaring] MADHOUSE CHAMPION!'],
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
  eliminated: ['[softly] And just like that… eliminated.', '[whispering] Quietly… removed from the herd.', '[sighs] Eliminated. The circle of life… is cruel.'],
}, {
  r0: ['Not a single point. In the animal kingdom… this would mean starvation.', 'The darts have landed… somewhere. Science may never know where. @miss',
    'Here we see an attempt to impress the group. It has not worked.', 
    '[whispering] The pack watches in silence. Some… are trying not to laugh. @many', 'A display… so poor… it may well be a defence mechanism.',
    'In forty years of observation… I have rarely seen… such commitment… to missing.', 'The player stares at the board. The board… stares back.', 
    '[sighs] One wonders… whether any aiming… took place at all.', 'Nature… does not always reward effort. Nor, it seems… does darts.',
    'And now, the retreat… to the bar. The natural refuge… of the defeated.', 'Like the dodo… this score… has vanished entirely.',
    'Even a blindfolded lemur… would have hit something. @miss', 
    'The board… was right there. It did not move. @miss', 'Evolution… has clearly skipped this one.', 
    '[chuckles] Extraordinary. Truly… extraordinarily bad.', 'For a moment… I thought we were playing… on a different board. @miss', ],
  r1: ['The single one… the natural habitat… of the madhouse player. @ones',
    'Like a hedgehog crossing a motorway… progress is slow… and painful.', '[whispering] Somebody believes this was a good throw. We will say nothing.', 
    'Observe… the confident walk to the board. Entirely unjustified.', 
    
    'Circling the treble twenty… like a vulture. And missing it… like one. @near', 
    'A low score. The others sense weakness… and edge closer. @many', 
    '[whispering] The darts cluster around the ones… like moths… to a very dim lamp. @ones', 'One must admire the persistence. Not the aim. Just the persistence.',
    'A quick glance at the scoreboard… and a much quicker glance… away.', 'Even a sloth… would have scored more. And faster.', '[chuckles] Oh dear. Oh… dear.',
    'The colony murmurs. It is not… a supportive murmur.', 'The player blames the darts. The darts… blame the player.',
    'Here, a young hunter tests its strength. There is… very little.', '[chuckles] Quite pathetic. Beautifully, wonderfully… pathetic.', 
    'A score… so small… it can only be seen… under a microscope.', 
    'Patience. Even the tortoise… gets there eventually. Usually.', '[whispering] Let us allow… a moment… of quiet reflection.'],
  r2: ['The most common call… of the pub dweller. @bnb', 'Ah. The bed and breakfast. A humble shelter… for humble players. @bnb', 
    'A hit… on the number next to the one intended. A classic. @near', 'An average score… from an average creature… on an average day.',
    
    'The twenty… flanked by its treacherous neighbours… the one and the five. @near', 'A confident nod… as if this was the plan. It was not the plan.',
    
    
    
    'Aiming for greatness. Finding… the suburbs.', 
    '[chuckles] One in the treble… two on holiday. @onetreble', 
    
    ],
  r3: [
    
    'The first green shoots… of spring.', '[softly] Progress. Slow… but genuine.', 
    'We have found… the right half… of the board.', 
    '[curious] Is this… improvement? We shall see.', 'The beer… appears to be working.'],
  r4: ['Remarkable. The creature… has discovered the treble. @treble', 'A fine display. The rivals… are suddenly very quiet. @crowd', 
    'Like the peregrine falcon… swift… and deadly.', 
    '[whispering] A very good visit. Not a word… or it goes straight to the head.', 'Observe the swagger… on the way to the board.', '[warmly] One could almost… mistake this for professional darts.',
    'Nature\'s finest… or at least… the madhouse\'s.'],
  r5: ['[impressed] Extraordinary. The alpha… has emerged.', 
    'Like a lion… on the plains of the Serengeti… a perfect strike.', 
    '[breathless] This… is what we came here to see.', 'The herd parts… as the champion walks back.', 'Somewhere… a professional… is feeling threatened.'],
  r6: ['[gasps] I have waited… my entire career… to witness this.', '[breathless] Extraordinary! The rarest of creatures… the ton! @pts', 'I must remain calm… I am… not remaining calm.',
    '[in awe] The pack… falls silent… in reverence.', '[gasps] Good heavens! I dropped my binoculars.', 
    '[laughs with delight] The beast… is magnificent!', '[breathless] The trebles… they\'re all… they\'re all trebles! @three3', '[gasps] The camera crew… is cheering!',
    '[whispering excitedly] Don\'t move. Don\'t breathe. We are witnessing history.', '[in awe] Like a whale breaching… out of a calm sea!', '[excited] Mother nature… is showing off!',
    '[gasps] Somebody… fetch the producer!'],
  r7: ['[shouting with excitement] I have lost all composure! And I don\'t care!', '[breathless] Forty years in the jungle… and THIS… is the best thing I\'ve seen!',
    '[screaming with joy] THE APEX PREDATOR!', '[in awe] I\'m weeping. The cameraman… is weeping.', '[excitedly] The gorillas… would bow… to this!',
    '[gasps] Stop the documentary! We have found… our ending!', '[shouting] EXTRAORDINARY! UTTERLY… EXTRAORDINARY!', '[laughing in disbelief] This is not natural! This is not… natural!',
    '[breathless] My heart… my old heart… cannot take this!', '[shouting] THE RULER… OF THE MADHOUSE JUNGLE!', '[emotional] I knew… one day… I knew this day would come.',
    '[excited] Quick! Somebody alert… the Royal Society!', '[gasps] The ancient trebles… have awakened! @treble', '[shouting with joy] NATURE… IS… HEALING!',
    '[ecstatic] Cancel the penguins! We\'re filming THIS now!'],
  r8: ['[emotional] In forty years… I have never seen anything… quite so beautiful.', '[shouting] THE MAXIMUM! The legendary… mythical… MAXIMUM! @pts',
    '[sobbing] Three darts. One bed. Perfect harmony. @bed', '[screaming with joy] I\'M RETIRING! I\'VE SEEN IT ALL!', '[breathless] Like a solar eclipse over the Serengeti… once in a lifetime.',
    '[in awe] The universe… has aligned… in the treble twenty. @pts', '[shouting] RING THE BELLS OF EVERY CATHEDRAL IN ENGLAND!', '[emotional] Somewhere… a pride of lions… is applauding.',
    '[laughing hysterically] I can\'t! I simply cannot! MAGNIFICENT!', '[whispering, trembling] Don\'t… anyone… move. This moment… is sacred.',
    '[shouting] EXCUSE ME! EXCUSE ME, I AM YOUR BIGGEST FAN!', '[emotional] Darwin… would have wept.'],
  rbust: ['Too far. [sighs] Ambition… the great killer… of the savannah. @over', 
    '[chuckles] Mathematics. The natural predator… of the darts player.', 'Like Icarus… flying too close… to the treble.', '[sighs] All that effort… returned to the wild… unused.',
    'A tragic miscalculation. The herd… shakes its head.',
    'Overconfidence. Nature\'s way… of thinning the herd.', 'Bust. And with it… goes a little piece… of the soul.', 'Subtraction. A skill… this species… has not yet evolved.',
    'Like a cheetah… overshooting the gazelle… and running into a tree. @over', '[chuckles] Back to where it all started. As the river returns… to the sea.',
    'The scoreboard… remains unmoved. Unlike the others… who are laughing. @crowd', 'It was counted on fingers. There were not enough fingers.', 
    '[whispering] Bust. The cruellest word… in the madhouse.', ],
  rwin: ['And so… the sun sets… on another game. The victor… basks in glory.', 
    'Nature has chosen. Not wisely, perhaps… but it has chosen.', 'Tomorrow… they will return. They always do.',
    'The leader of the pack… has claimed the territory. For today.', 'The circle of life… continues. The losers… buy the drinks. @crowd',
    'And thus… the strongest survives. The rest… go back to work. @crowd', 'This story will be told… for years. Mostly… exaggerated.', '[softly] The madhouse falls quiet… until next time.',
    
    ],
}, 2);

// id: ElevenLabs voice. The narrator is a voice designed in ElevenLabs (Voice Design), not a clone of anyone.
export const VOICES = {
  caller: {dir: 'www/voice', id: 'YiFqsKOOu0887VStMjSy', lines: caller},
  narrator: {dir: 'www/voice/narrator', id: 'sYYMVISmZzKnPbYJXi9T', lines: narrator},
};

// ── More of both, and rfun: anecdotes that fit any score (played instead of a band remark now and then) ──
const more = (v, add) => { for (const k in add) v[k] = [...(v[k] || []), ...add[k]]; };
more(caller, {
  r0: ['[laughs] Did the board owe you money?', '[mocking] Ooh, the wall\'s taking a beating today. @miss', '[deadpan] That\'s going straight on the blooper reel.', '[sighs] Even the dartboard\'s yawning.',
    '[laughs] Was that a throw or a sneeze?', '[sarcastic] Great tactics. Confuse them by missing everything. @miss', '[groans] My eyes. My poor eyes.', '[laughs] Somebody get this player a bigger board! @miss'],
  r1: ['[deadpan] That\'s not darts, that\'s charity.', '[laughs] The single one. Your favourite holiday destination. @ones', '[mocking] Easy, tiger.', '[sighs] I\'ve seen more points at a pencil factory. @pts',
    '[laughs] Small steps. Very, very small steps.', '[sarcastic] Don\'t spend it all at once.', '[groans] Is the board too far away? Shall we move it closer?',
    '[laughs] That\'s the spirit. The wrong spirit, but still.', '[deadpan] Write it down before it gets away.', '[mocking] Classic. Absolutely classic. Classic rubbish.'],
  r2: ['[laughs] Two in the five, one in the hope. @fives', '[deadpan] The madhouse average, right there. @pts', '[sighs] Neither good nor bad. Just... there.', '[mocking] Very safe. Very boring.',
    '[laughs] Treble twenty sends its regards. @near', '[unimpressed] Fine. That\'s fine. That\'s... fine.', '[sarcastic] Contain your excitement, everyone.', '[laughs] Grandma darts!',
    '[deadpan] Noted. Barely.', '[mocking] Nearly decent!'],
  rbust: ['[laughs] Mathematics one, you nil!', '[mocking] Maybe count before you throw next time.', '[groans] Painful to watch.', '[laughs] Too greedy! Way too greedy! @over',
    '[deadpan] Lovely darts. Wrong numbers.', '[laughs] Back to the drawing board!'],
  rfun: ['[laughs] Who\'s buying the next round?', '[clears throat] Lovely atmosphere tonight. Lovely.', '[upbeat] Keep \'em coming!', '[mocking] No pressure. Everyone\'s watching.',
    '[laughs] Somebody check the scoreboard, I\'ve lost count!', '[deadpan] I\'ve been doing this for twenty years. Why.', '[sighs] My throat\'s dry. Anyone got a pint?',
    '[whispering] Psst. The boss is coming. @work', '[laughs] Shouldn\'t you lot be working? @work', '[excited] Let\'s have some noise in the madhouse!',
    '[mocking] Take your time. We\'ve got all night. Apparently. @evening', '[upbeat] Darts! Beautiful darts! Well... darts.', '[laughs] Is it lunch yet? @noon', '[clears throat] Right. Where was I.',
    '[deadpan] Ladies and gentlemen... this is darts.', '[laughs] The coffee machine has better aim than you lot. @many', '[mocking] Remember, it\'s only a game. A game you\'re losing. @behind',
    '[upbeat] Come on, give the people a show!', '[whispering] Between you and me... I\'ve seen better.', '[laughs] Hahaha. I love this job.'],
});
more(narrator, {
  r0: ['Fun fact. The average house cat… scores more per visit. And it has no thumbs.', 'In the wild… a performance like this… would get you eaten. Here… it just gets you laughed at.',
    'Our camera crew has asked… whether they may stop filming. Out of respect.', '[whispering] If you listen closely… you can hear the board… sighing with relief. @miss',
    'The ancient Romans… threw spears. With roughly… the same accuracy.', 
    'A family of mice… has lived behind that board… for generations. Today… they felt safe. @miss', 'Missed… the entire board. The board… is forty-five centimetres wide. @miss',
    'Should you encounter this throw in the wild… do not approach it. Simply… back away.', '[chuckles] Somewhere, a mother… is still proud. She is legally obliged.',
    'Zero. A number invented… by the ancient Babylonians… specifically… for this moment.', 'We will now show that again… in slow motion. It does not help.',
    'Even a jellyfish… with no brain… and no arms… would have made a better attempt.', 'Sadly… the board does not award points… for effort. Or style. Or… whatever that was.',
    'Our sound engineer… has asked me to stop laughing. [laughs] I cannot.'],
  r1: ['The emperor penguin… walks a hundred kilometres for food. This player… walked three metres… for less.', 'Fun fact. Darts were invented… by bored archers. This… would bore them again.',
    'The confidence of a lion… and the aim… of a slightly dizzy flamingo.', '[whispering] Look closely. That is the face… of somebody… who thought it was the treble. @notreble',
    'The mighty oak… was once a tiny acorn. This… is still an acorn.', 'Here we see the rare… left-handed miss. Oh… that was the right hand. Even rarer.',
    'The beer on the table… has done more… for the team.', 'The darts… have chosen freedom. Who are we… to judge them?',
    'The local birds… have started to nest… in the treble twenty. They know… they are safe. @near', 'The crew… is placing bets. Not on whether there will be points… but on when.',
    'Like a sea turtle hatchling… lost… confused… and probably doomed.', 
    'A score… so modest… it would apologise… for being a score.', 'I once watched a koala… sleep for twenty hours. This… was less eventful.',
    'At this pace… we shall see the finish… sometime… next spring.'],
  r2: ['The house sparrow. Perfectly average… perfectly content. Much… like this visit.', 'Exactly… what everyone expected. Which is… very little.',
    'Humans built the pyramids… walked on the moon… and then… this.', 
    'A respectable score… for a Tuesday afternoon… in a mid-sized office.', '[whispering] Acting… as if nobody is watching. Everyone… is watching.',
    'This is the moment… where the documentary… gets cut… for time.', 'The twenty. To the left… the five. To the right… the one. Neighbours… from hell. @near',
    'Not great. Not terrible. The ancient Greeks had a word for this. It was… meh.', 
    'The producer… has just asked… if we have any footage… of the other players. @many', 'And now, the walk back… pretending… that was tactical.',
    'The gnu migrates… thousands of kilometres a year. These darts… about the same.',
    'I have seen… more drama… in a documentary… about moss.'],
  r3: ['Ah. Somebody has remembered… which end of the dart… goes first.', 'The rare… competent visit. Let us observe it closely… before it disappears.',
    'The others look concerned. Something is wrong. This… is actually good. @crowd', 'Like a cat that finally catches a mouse… there is a quick look around… to see if anyone saw.',
    '[chuckles] A decent score. I am as surprised… as you are.', 'The coffee… has kicked in.'],
  r4: ['The display… begins. Feathers up… chest out… hoping somebody noticed.', 'The treble has been found. Please… nobody mention… it was an accident. @treble',
    'The others… are suddenly… very interested… in their phones. @crowd', 'Our researchers… have no explanation… for this.',
    'Like the bowerbird… building something rather impressive… out of very little.'],
  r5: ['The gorilla… beats its chest. Metaphorically. Hopefully.', 'Somewhere… an old darts teacher… feels a strange… warm feeling.', 'The board… is filing a complaint.',
    'This player is now… officially… a threat.', 'A hush falls over the office. Even the printer… stops printing.', 'I must admit… I underestimated… this creature.'],
  r6: ['[gasps] In all my years… I have only seen this once… and that was on television.', '[breathless] The eagle… has landed. Three times.',
    '[excited] I have just spilled my tea… all over… a very rare beetle.', '[in awe] The mice behind the board… are evacuating!',
    '[laughing] I take back… everything I said… today!', '[gasps] The office plant… has stood up… to applaud!'],
  r7: ['[shouting] PUT THAT FACE ON A STAMP!', '[breathless] I have climbed mountains… swum with whales… NOTHING compares!', '[ecstatic] The gorillas… are learning darts… from this footage!',
    '[laughing hysterically] We\'re going to need… a bigger documentary!', '[emotional] Mother… if you can hear me… I\'ve seen it.'],
  r8: ['[shouting] FORTY YEARS! FORTY YEARS I WAITED!', '[sobbing] I\'m not crying. The bats… are crying.', '[breathless] The migrating geese… have turned around… to watch.',
    '[in awe] They will paint this… on cave walls… for ten thousand years.', '[screaming with joy] I\'M NAMING A NEW SPECIES AFTER THIS PLAYER!'],
  rbust: ['Like a squirrel… with too many nuts… wanting just one more… and dropping them all.', 'Bust. Even the calculator… is embarrassed.', 'Like a moth… flying into a lamp. It simply could not be resisted.',
    'The score returns… to where it was. The pride… does not.', 'In nature… greed is punished. In darts… it is punished… and laughed at.',
    'The beer will be blamed for this. The beer… has a lawyer.'],
  rwin: ['The winner… will now spend the rest of the day… reminding everyone.', 'The losers… gather at the coffee machine… to plan their revenge. @crowd',
    'And so a legend is born. A small legend. An office legend… but a legend.', '[whispering] Tomorrow… the hunted… may become the hunter.',
    'Victory. In the wild… it means food. Here… it means bragging rights… until lunch.', 'The champion… raises both arms. Nobody… raises theirs back.'],
  rfun: ['While we wait… a fact. The common office worker… throws an average of… one dart… per meeting.', 'Interesting. This species… only plays darts… when there is work to be done.',
    'Behind me… the coffee machine… makes its familiar… mating call.', 'Our crew has now been filming this office… for six weeks. We are running out… of snacks.',
    '[whispering] If we stay very still… the boss… will not notice us. @work', 'The darts player spends most of its life… retrieving darts… from the floor.',
    'Fun fact. The modern dartboard… was invented over a hundred years ago. It has suffered… ever since.',
    'Observe… the ritual… of the pre-throw wiggle. Nobody knows why. Least of all… the wiggler.', '[softly] Note the tongue… poking slightly out. A sign of deep concentration. Or… a cold.',
    'In the background… a colleague… pretends to work. A master… of camouflage. @work', 'These creatures communicate… through a series of grunts… and the occasional… ooh.',
    'Every great hunter has a lucky charm. This one appears to be… a half-eaten sandwich.', '[whispering] Here comes the leader… to check the scoreboard. And… leaves again. Unimpressed.',
    'The madhouse. A fragile ecosystem… held together… by coffee… and spite.', 'The ancient tradition… of blaming the darts… continues… to this day.',
    'Remarkably… none of these creatures… has ever read… the rules.', 'It\'s lunchtime. Which in this habitat… means… more darts. @noon',
    '[chuckles] One of the players… has been seen… practising… in secret. Shameful.', 'We are now in the third hour… of this game. The cameraman… has grown a beard. @late',
    'Note the oche. The line… they must not cross. They cross it… constantly.', 'Darts season… lasts all year. Productivity season… is considerably shorter.',
    'Each player… has a walk of their own. Some strut. Some shuffle. One… appears to be lost.', 'Somewhere in this office… an email… is going unanswered. Because… of darts. @work',
    '[whispering] We have been told… this is a professional workplace. We… have our doubts.', 'Like lemmings… they follow each other… to the board… again… and again.'],
});

// Narrator's backhanded compliments for poor visits: polite on the surface, devastating underneath.
more(narrator, {
  r0: ['Clearly raised by wolves. Wolves… who did not play darts.',
    'I have filmed sloths… dung beetles… and a sea cucumber. All of them… showed more promise.',
    'These darts are like office jokes. They never land… and everyone pretends not to notice. @miss', 'It is not a lack of talent. It is simply… that talent… has never heard of this player.',
    'Thrown with the grace of a swan. A swan… falling down the stairs.',
    'Missing… has been turned into an art form here. Modern art. The kind nobody understands. @miss', 
    'So much joy… for everyone else… with every single visit.', 'Darwin spoke of the survival of the fittest. This… was not in the book.',
    'In nature… the weakest are left behind. Fortunately… this is an office.', 'This technique has been described as unique. By people… being very polite.',
    '[whispering] Not bad at darts. Just… differently accurate.'],
  r1: ['Not the sharpest dart… in the quiver.', 'The potential is limitless. Mostly… because it has never been used.',
    'Every herd needs one member… who makes the others feel better about themselves. And here… we are. @crowd', 'Thrown as if every point… had to be paid for… personally.',
    
    'It reminds me of a young cub. Clumsy… eager… and destined… to be eaten first.', 
    'These darts have the killer instinct… of a lettuce.', 'There are many great players in this office. And then… there is this one.',
    'The manual was clearly read. Upside down. In the dark.', 
    'A gentle, harmless creature. The board… agrees.', 
    '[chuckles] They say practice makes perfect. Nobody passed on… the part about practice.'],
  r2: ['Perfectly average. Which, today… is a personal triumph.', 
    'The elegance of a giraffe… on roller skates.',
    'Remarkably forgettable. Even now… I am struggling to remember… what happened.', 'Aimed at the stars. Landed… in the car park.',
    'Mediocrity is a gift. And today… it has been given generously.', 'The others are grateful. A visit like this… makes everyone else look good. @crowd',
    'Like the humble pigeon… found everywhere… admired… nowhere.', 'Darts… the way a cow plays the piano. Earnestly… and with no idea why.'],
  rbust: ['Brave… bold… and spectacularly foolish. The holy trinity… of the bust.', 'Numbers… are clearly something… that happen to other people.',
    'What a great accountant we have here. For the other side.', 'A maths teacher… is somewhere… quietly drinking.'],
});

// Remarks for a moment in the game (www/js/moment.js decides), chosen by Stephan. They fit every player: no "he".
more(narrator, {
  r1: [
    'On the food chain of darts… we find the shark… the tuna… the sardine… and then, drifting quietly at the very bottom… this.',
    'Plankton, at least… feeds the whales. This throw… feeds nobody.',
    'The sea sponge has no brain, no eyes… and no arms. At last… we have something to compare it to.',
    'The sloth moves so little… that algae grow on it. And yet… its average is climbing faster.',
    'Here we see natural selection… hesitating.',
    'They say a chimpanzee, given enough time… could write Shakespeare. We do not have enough time… for this player.',
    'The mayfly lives for a single day. Imagine… spending it watching this.',
    'Some animals play dead to survive. This one… plays darts the same way.',
    'The ostrich does not really bury its head in the sand. After that throw… it might start.',
    'For its size, the koala has one of the smallest brains of any mammal. It has asked… not to be compared.',
    'Every ecosystem needs something at the bottom. Thank you… for your service.',
    'A goldfish would have forgotten that throw already. How we envy… the goldfish.',
    'The cheetah misses half its hunts… and still eats. On this evidence… our player would be a skeleton.',
    'A snail can sleep for three years. It would not… have missed much.',
    'When threatened, the possum faints. When handed three darts… this species does something very similar.',
    'Scientists once believed nothing could live at such depths. And yet… here is this score.',
    'The treble twenty has many natural enemies. This player… is not one of them. @pts',
    'Not extinct. Not endangered. Just… very, very bad at darts.',
    'If this throw were an animal… we would put it in a small box… and call a vet.',
    'We searched the whole animal kingdom… for a worse shot. We came back… with a brick.',
    'The earthworm has no eyes… and no hands. We are now checking… whether it is available.',
  ],
  r0: [
    'Zero. Even plankton… leaves a trace.',
    'Three darts left the hand. The board… was not informed. @miss',
    'This board has been untouched for so long… that UNESCO has shown an interest. @miss',
    'Perfect camouflage. The score… cannot be seen at all.',
    'We will, of course… blur the face… in the final cut.',
    'Nothing at all. And we had… the good camera running.',
    'Zero. We counted… twice.',
  ],
  rslump: [   // three poor visits running
    'Three visits. Three disasters. In science… we call this a pattern. @three',
    'What began as bad luck… has become a way of life.',
    'The herd is starting to look at this one… as food.',
    'The ice age, too… began with a few poor days.',
    'We considered stepping in. But the first rule of wildlife filming is… never interfere.',
    'Extinction is rarely sudden. It looks… exactly like this.',
    'Somewhere on the evolutionary ladder… somebody has missed a step. Three times. @three',
    'The rescue helicopter has been called. It took one look… and turned around.',
    'We have changed the title of this film. It is now called… Why.',
  ],
  rsetup: [   // a small score that leaves a double
    'Small… but clever. The spider does not chase. It builds.',
    'Few points. All of them… in the right place.',
    'Quietly… into position. The prey has noticed nothing.',
    'A tidy piece of nest building. The double… awaits.',
    'The heron takes one small step. Then… it stands perfectly still.',
    'That was not a score. That… was a plan.',
    'Exactly enough. Nature… wastes nothing.',
    'Now that… was on purpose. We checked.',
  ],
  rmissed: [   // had darts at a double
    'The double was right there. It is… still right there.',
    'The gazelle has stopped running. It has understood… that there is no danger.',
    'Millimetres. In nature… the difference between having dinner… and being dinner.',
    'The salmon swims a thousand kilometres home… and misses the river.',
    'A double is eight millimetres wide. Today… it may as well be a rumour.',
    'The double is over there. No. A little further. [sighs] No.',
    'All that work… to get here. And then… that.',
    'Three chances. [sighs] Let us… never speak of them.',
  ],
  rdrought: [   // many darts at a double by now
    'Entire species have come and gone… while we waited for this double.',
    'Glaciers… have finished faster.',
    'I was a young man… when this finish began.',
    'The double has started to feel sorry… for the darts.',
    'We have now filmed enough missed doubles… for a second season.',
  ],
  rmad: [   // two left
    'Two left. Double one. Welcome… to the madhouse.',
    'Only the madhouse remains. This… is where heroes come to cry.',
    'Madhouse. Please leave your confidence… at the door.',
    'Two left. The madhouse… has a room ready. It always does.',
    'And there it is… the madhouse. I have packed… a sleeping bag.',
    'Double one. Every pub on earth… just winced.',
  ],
  rstillmad: [   // two left, again
    'Still in the madhouse. The staff… know the name by now.',
    'Another night in the madhouse. Breakfast… is at eight.',
    'The madhouse has offered a loyalty card.',
  ],
  rmadwin: [   // finished on double one
    '[in awe] Out of the madhouse! Nobody… gets out of the madhouse!',
    '[in awe] Double one. Cured… at last.',
    '[shouting with joy] Double one! Open the doors of the madhouse!',
  ],
  left170: [
    'One hundred and seventy left. The big fish… is in the water.',
  ],
  left4: [
    'Four left. Double two. The waiting room… of the madhouse.',
  ],
  left40: [
    'Forty left. Double top. The highest branch… and the ripest fruit.',
  ],
  left32: [
    'Thirty-two left. Double sixteen. Where the professionals hunt. Let us see… who has turned up today.',
  ],
  left50: [
    'Fifty left. The bull… is standing in the field. Waiting.',
  ],
  leftbogey: [
    'A number nobody can finish in three darts. The mole, too… digs without a map.',
  ],
  rbust: [
    'Too much. The python, too… regrets the second goat. @over',
    'Subtraction… claims another victim.',
    'Back to where it all began. Evolution… in reverse.',
    'The flying squirrel… has met the tree.',
    'There was a number to hit. That… was a bigger one. @over',
    'Bust. The plan was excellent. The hand… had other plans.',
  ],
  rwake: [   // a ton after poor visits
    '[gasps] Moments ago… plankton. Now… a shark!',
    '[gasps] The sloth… is running. I repeat… the sloth is running!',
    '[gasps] The caterpillar… has opened its wings!',
    '[gasps] Who is this… and what have they done… with our player?',
  ],
  rfinish: [   // finished 100 or more
    '[excited] From the far side of the savannah… in a single leap!',
    '[excited] Nobody saw it coming. Least of all… the one who threw it!',
    '[excited] I take back… everything I said… about plankton!',
    '[excited] That was not a finish. That… was an ambush!',
    '[excited] Somebody wake up the others! It is over! @crowd',
  ],
  rfish: [   // finished 170
    '[shouting with joy] THE BIG FISH! One hundred and seventy! They have landed… THE BIG FISH!',
  ],
  rclose: [   // won, somebody else was on a finish
    'One dart later… and this story belongs to somebody else.',
    'One double apart. The loser will be telling this story… for years. Badly.',
    'So close. The loser… can still smell the trophy.',
    'A photo finish. The photo… is not kind to the loser.',
  ],
  rcomeback: [   // won from far behind
    'Written off. Buried. And now… dancing on the grave.',
    'Hopelessly behind. And then… suddenly not. The others would like to see… the replay. @crowd',
    'This game was over half an hour ago. Somebody forgot… to tell the winner.',
  ],
  rthrash: [   // won, nobody near
    'That was not a contest. That… was feeding time.',
    'The others never left the nest. We will notify… the families. @crowd',
    'Somebody should check on the others. Gently. @crowd',
  ],
});
// Small scores that were not poor at all (a double is set up): calm<n>, without the disappointed tone.
for (let n = 1; n <= 39; n++) { const w = cap(word(n)); caller['calm' + n] = [`[confident] ${w}.`, ...(n < 20 ? [`[warmly] ${w}.`] : [])]; if (n < 20) narrator['calm' + n] = [`[calmly] ${w}.`, `[warmly] ${w}.`]; }

// The caller's own remarks for a moment in the game. They fit every player as well.
more(caller, {
  rslump: ['[sighs] Shall we just turn the scoreboard off?', '[deadpan] Three in a row. That\'s not a slump, that\'s a lifestyle. @three', '[mocking] Do you want the board a bit closer?', '[laughs] Somebody fetch a chair. This could take a while.', '[groans] I shouted for this? I trained for years!'],
  rsetup: ['[impressed] Ooh, tidy. Very tidy.', '[warmly] Lovely set-up. Now comes the hard bit.', '[whispering] That was actually clever. Don\'t tell anyone.', '[confident] Job done. Now find the double.', '[laughs] Look at that! There\'s a brain in there after all!'],
  rmissed: ['[groans] Ohhh! The double was right there!', '[mocking] Doubles, love. The thin bit on the outside.', '[sighs] Never mind. The double\'s not going anywhere.', '[laughs] So close I could smell it!', '[deadpan] Everyone\'s a champion until the double.', '[whispering] Don\'t panic. Everyone else, please panic.'],
  rdrought: ['[groans] Hit it! Somebody! Anybody! Hit it!', '[deadpan] I\'ve grown a beard since the first dart at that double.', '[sighs] My shift ends at some point, you know.', '[mocking] Last orders, please! Last orders at the double!'],
  rmad: ['[ominous] Welcome... to the MADHOUSE!', '[excited] It\'s the madhouse, ladies and gentlemen!', '[laughs] Double one! Get comfy, you live here now.', '[whispering] The madhouse. Nobody breathe.', '[groans] Oh no. Not the madhouse. Anything but the madhouse.', '[mocking] Madhouse! Population: you.'],
  rstillmad: ['[sighs] Still in the madhouse.', '[laughs] Shall we have your post sent there?', '[deadpan] The madhouse sends its regards. And the bill.'],
  rmadwin: ['[screaming] OUT OF THE MADHOUSE! WHAT A FINISH!', '[shouting] DOUBLE ONE! THE BRAVEST DOUBLE OF THEM ALL!', '[laughing hysterically] Double one! You absolute lunatic!'],
  left170: ['[excited] One hundred and seventy left. The big fish is in the water!'], left50: ['[excited] Fifty left. Bullseye for the glory!'], left40: ['[confident] Forty left. Double top! The people\'s favourite!'], left32: ['[confident] Thirty-two left. Double sixteen. The professionals\' choice. And yours, apparently.'], left4: ['[warning] Four left. Double two. Careful, the madhouse is next door!'],
  leftbogey: ['[laughs] That\'s a bogey number! No way out from there!', '[mocking] Of all the numbers you could\'ve left. That one.'],
  rwake: ['[screaming] WHERE HAS THAT BEEN ALL NIGHT? @evening', '[laughing] It\'s alive! IT\'S ALIVE!', '[shocked] Hang on. Who swapped the player?'],
  rfinish: ['[screaming] WHAT A CHECKOUT! WHAT A CHECKOUT!', '[shouting] FROM MILES OUT! ABSOLUTELY MILES OUT!', '[ecstatic screaming] GET IN! GET! IN!', '[losing his mind] THAT\'S GOING ON THE OFFICE WALL!'],
  rfish: ['[screaming at the top of his lungs] THE BIG FISH! THE BIG FISH! ONE HUNDRED AND SEVENTY!'],
  rclose: ['[breathless] Oh, that was close! My poor heart!', '[laughs] Robbed! Absolutely robbed! Unlucky, you lot. @crowd', '[excited] By a whisker! By a single whisker!', '[mocking] So close, losers. History won\'t remember it. @crowd'],
  rcomeback: ['[screaming] THE COMEBACK! OH, THE COMEBACK!', '[excited] Dead and buried! And now look!', '[laughing] And you all thought it was over! So did I!'],
  rthrash: ['[laughs] That wasn\'t a match, that was a mugging!', '[mocking] Did the others know we\'d started? @crowd', '[deadpan] Somebody ring their mums. @crowd'],
});

// Moments in the other games: thrown out or paid back (Elimination), closed, points dealt, three visits without a hit (Cricket), Shanghai, stuck or flying (Around the Clock).
more(narrator, {
  rkill: [
    'And just like that… the herd… is one smaller.',
    '[whispering] The crocodile waits. And waits. And then… back to zero.',
    'Nature is cruel. The office… is worse.',
    'Hours of work. Gone. The circle of life… is quite funny from over here.',
    '[sighs] They will still have to share a coffee machine tomorrow.',
    'A clean kill. The victim… is still explaining why it does not count.',
  ],
  rrevenge: [
    'The elephant… never forgets. Neither… does this one.',
    '[whispering] Revenge. Served cold… with three darts.',
    'And so the hunted… becomes the hunter. How very satisfying.',
  ],
  rclosed: [
    'The waterhole… has dried up. Everyone… must move on.',
    'That number is now extinct. We shall remember it… fondly.',
  ],
  rdealt: [
    'How generous. A gift… for everyone. Nobody… says thank you. @crowd',
    '[whispering] Friendships… are ending… as we speak.',
  ],
  rsilent: [
    'The crickets… are the only ones… making any noise.',
    'Seven fields… to choose from. And still… none of them.',
    'We call this game Cricket. Today… it is mostly silence.',
  ],
  rshanghai: [
    '[in awe] Single… double… treble. In one visit. I may need… to sit down.',
    '[excited] A Shanghai! In thirty years of filming… I have seen fewer of these… than snow leopards!',
    '[shouting with joy] SHANGHAI! Somebody wake the entire office!',
  ],
  rstuck: [
    'The salmon… swims against the current. And swims. And is still… in the same place.',
    'The clock… has stopped. It would like to go home.',
  ],
  rflying: [
    'Tick… tock… and tick. Like a well-oiled… and slightly smug… machine.',
    'Three darts. Three hits. The cuckoo… is impressed.',
  ],
});
more(caller, {
  rkill: [
    '[laughing] Back to zero! Say hello to the floor!',
    '[mocking] Bye bye! Mind the step!',
    '[excited] Ouch! That one was personal!',
    '[deadpan] Somebody\'s not getting a birthday card this year.',
  ],
  rrevenge: [
    '[thrilled] Revenge! Sweet, sweet revenge!',
    '[laughs] What goes around comes around!',
  ],
  rclosed: [
    '[confident] Closed! Nothing left to see there!',
    '[mocking] Shop\'s shut! Come back tomorrow!',
  ],
  rdealt: [
    '[laughs] Points for everyone! You\'re welcome! @crowd',
    '[mocking] So generous! And so, so nasty!',
  ],
  rsilent: [
    '[deadpan] That\'s the sound of crickets. In Cricket.',
    '[sighs] There are numbers on the board. Pick one. Any one.',
  ],
  rshanghai: [
    '[screaming] SHANGHAI! ALL THREE OF THEM!',
    '[losing his mind] SINGLE! DOUBLE! TREBLE! GOODNIGHT!',
  ],
  rstuck: [
    '[deadpan] Even a broken clock is right twice a day.',
    '[laughs] Shall we move the number for you?',
  ],
  rflying: [
    '[excited] Tick, tock, boom!',
    '[impressed] Running like clockwork!',
  ],
});

// More variety for the caller: short, and true for what just happened.
more(caller, {
  r0: ['[deadpan] Zero. At least it\'s easy to add up. @pts', '[mocking] The scorer thanks you for the break.', '[laughs] Three darts, three souvenirs from the wall. @miss', '[sighs] I\'ve seen better throws at a wedding. With the bouquet.', '[sarcastic] Saving the board for later, are we? @miss'],
  r1: ['[deadpan] My bus ticket has more points than that. @pts', '[laughs] You could\'ve just stayed seated for that.', '[sighs] And the crowd goes mild.', '[sarcastic] Write that down. In pencil.', '[mocking] The board barely noticed.', '[groans] More than one in the one! Are you collecting them? @ones'],
  r2: ['[amused] Twenty, five, one. The holy trinity of the pub. @bnb', '[flatly] A score was scored. Moving on.', '[mocking] The trebles were never in danger. @notreble', '[laughs] Middle of the road. A very quiet road.'],
  r3: ['[warmly] Solid. Actually solid.', '[upbeat] That keeps the wheels turning!', '[pleased] Nothing wrong with that!', '[surprised] A treble! Long time no see! @onetreble'],
  r4: ['[warmly] Cracking visit!', '[impressed] Somebody had their coffee!', '[upbeat] Heavy scoring! Well, medium. Medium scoring!', '[pleased] That puts a smile on the scoreboard!'],
  r5: ['[excited] Ooh, that\'s a proper visit!', '[loudly] Keep that arm warm!', '[excited] So close to the ton I could taste it! @nearton', '[laughs] The others just went very quiet! @crowd'],
  rbust: ['[groans] Right number, wrong bed! It has to be a double! @nodouble', '[sighs] That would\'ve been it. With a double. @nodouble', '[deadpan] One left. There is no double for one. Bust. @one', '[mocking] Leaving one! Nobody can finish on one. Not even you. @one',
    '[laughs] Over by a whisker! The cruellest kind! @whisker', '[groans] Miles over! Were your eyes open? @miles', '[deadpan] The score survived. Your plan didn\'t.', '[sighs] And back we go. Same again, please.'],
  rslump: ['[deadpan] I\'m not angry. Just disappointed. Again.', '[mocking] At this point, try the other hand.', '[sighs] Let\'s all take a deep breath. You especially.', '[laughs] The board has gone for lunch. You won\'t miss it. You\'ll miss anyway.', '[deadpan] That average is digging its own hole.'],
  rfun: ['[laughs] My mum still thinks this is a real job.', '[upbeat] It\'s neck and neck! Nobody go home! @tight', '[mocking] You\'re behind, by the way. Just so you know. @behind', '[confident] Out in front! Don\'t get comfortable. @ahead'],
  rnotin: ['[deadpan] You need a double to get in. That wasn\'t one.', '[laughs] Still locked out! The door opens with a double!', '[sighs] Knock, knock. Still not in.'],
});
more(narrator, {
  rnotin: ['The door opens only with a double. The creature… remains outside.', '[whispering] Still not in. It circles the house… sniffing… for a double.'],
  rbust: ['The right number. The wrong bed. In nature… this happens more often than you think. @nodouble', 'One left. In darts… one is not a number. It is a prison. @one'],
});
// The caller's plain calls: another take for the scores that come up most, nicknames where they are true, and what the next player needs (req<n>).
for (const n of [20, 21, 22, 24, 25, 27, 28, 30, 36, 38, 39, 40, 41, 42, 43, 45, 46, 50, 55, 57, 58, 59, 60, 65, 78, 80, 81, 83, 85, 95]) caller[n].push(`[confident] And that's ${word(n)}.`);
more(caller, {
  3: ['[laughs] Three! One, one, one! @trio'], 26: ['[amused] Bed and breakfast! Twenty-six. @bnb', '[laughs] Twenty-six. Breakfast is served. @bnb'], 41: ['[brisk] Twenty, twenty, one. Forty-one. @t41'], 60: ['[pleased] Three twenties, sixty! @trio'],
  11: ['[upbeat] Legs eleven!'], 22: ['[amused] Two little ducks, twenty-two!'], 66: ['[upbeat] Clickety-click, sixty-six!'], 111: ['[excited] Nelson! One hundred and eleven!'], 140: ['[shouting] A TON FORTY!'],
});
for (let n = 2; n <= 50; n++) caller['req' + n] = [`[confident] You require ${word(n)}.`];
// Cricket, cut-throat: points for everybody else (before the number), and 100 or more for one player in a visit
more(caller, {
  each: ['[quick, amused] Everyone!'],
  rflood: ['[screaming] OH, THAT IS BRUTAL!!!', '[laughing maniacally] Somebody call an ambulance!!', '[roaring] ABSOLUTE CARNAGE!!!', '[hysterical] Is that even legal?!', '[shouting] NO MERCY! NONE!!!'],
  rdenied: ['[shouting] NOT TODAY!!!', '[laughing] So close! And now... not so close!', '[excited] Right where it hurts!', '[gleeful] Put the champagne back in the fridge!'],
});
more(narrator, {
  each: ['[amused] Everyone,'],
  rflood: ['[gasps] A massacre… Look away, children!', '[in awe] The predator… shows no mercy!', '[breathless] In all my years… I have never seen such cruelty!', '[trembling with awe] The herd… will not recover from this.', '[in disbelief] Nature… can be so very… brutal!'],
  rdenied: ['[gasps] So close to the waterhole… and then… the crocodile.', '[whispering] Victory was near. Was.', '[in awe] A small bite… in exactly the right place!', '[amused] The leader… has just remembered… what fear is.'],
});
// Cricket: the points on the usual numbers that Shanghai has not covered (pleased), and where the thrower stands: "All closed, but … Max … forty … points ahead."
for (const [v, score] of [[caller, callerScore], [narrator, narratorScore]]) for (const n of [15, 16, 17, 18, 19, 20, 25].flatMap(f => [f, f * 2, f * 3])) if (n < 60 && !v['up' + n]) v['up' + n] = [swap(score(60)[0], cap(word(n)))];
more(caller, {shut: ['[confident] All closed! But...', '[teasing] Everything closed. But...'], ahead: ['[matter-of-fact] points ahead.'], front: ['[matter-of-fact] is still ahead.']});
more(narrator, {shut: ['[calmly] Everything is closed. And yet…'], ahead: ['[softly] points ahead.'], front: ['[softly] is still ahead.']});
// "Max, plus seventeen!": the points one number can bring in a visit; other amounts use the number clips
for (const n of new Set([15, 16, 17, 18, 19, 20, 25].flatMap(f => Array.from({length: f === 25 ? 6 : 9}, (_, i) => f * (i + 1))))) {
  const w = word(n);
  caller['plus' + n] = [n < 60 ? `[pleased] Plus ${w}!` : n < 160 ? `[excited] Plus ${w}!` : `[screaming] PLUS ${w.toUpperCase()}!!!`];
  narrator['plus' + n] = [n < 60 ? `[pleased] plus ${w}.` : n < 160 ? `[excited] plus ${w}!` : `[gasps] plus… ${w}!!`];
}
// Around the Clock, after the numbers moved on: the number the player is on now (25: the bull).
for (const n of [...Array.from({length: 20}, (_, i) => i + 1), 25]) {
  const w = n === 25 ? 'the bull' : word(n);
  if (n > 1) { caller['on' + n] = [`[confident] Now on ${w}.`]; narrator['on' + n] = [`[calmly] Now… on ${w}.`]; }
  caller['still' + n] = [`[deadpan] Still on ${w}.`]; narrator['still' + n] = [`[softly] Still… on ${w}.`];
  if (n >= 15) { caller['last' + n] = [`[excited] Only ${w} left!`, `[confident] Just ${w} to go!`]; narrator['last' + n] = [`[hushed, tense] Only ${w}… is left.`, `[whispering] Just ${w}… to go.`]; }
  if (n < 20) for (const v of [caller, narrator]) v['last' + n]?.splice(1);   // one take is enough here
}
