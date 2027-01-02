// Every spell name, in speech sounds (ARPABET without stress). Each text after the number is one way people say it;
// "|.1" after a way makes it count a little less. The number is how far off it may sound and still count.
export const SPELLS = [
  ['fire', .40, 'F AY ER B AO L', 'F AY R B AO L', 'F AY AH B OW L', 'F AY B AO L', 'F AY ER B AH L', 'F EY R B OW L', 'F AY ER B OW L', 'F AY ER B UH L', 'F AA Y ER B OW L', 'F AY ER B AO', 'F AY R B AO', 'F AY B OW L', 'F AA R B AO L', 'F AY ER P AO L', 'F AY L B AO L|.02', 'F AY ER W AO L|.03', 'F AY ER|.07'],
  ['lightning', .40, 'L AY T N IH NG', 'L AY T AH N IH NG', 'L AY T N IY N', 'L EY T N IH NG', 'L AY T IH N', 'L AY T IY N IH NG', 'L AY T EH N IH NG', 'L AY N IH NG|.03', 'L AY T N IH N', 'L AY T IH NG|.02', 'L AA IY T N IH NG', 'L AY D N IH NG', 'L AY T N|.03'],
  ['meteor', .40, 'M IY T IY ER', 'M IY T IY AO R', 'M IY D IY ER', 'M IY T Y AO R', 'M EH T EH AO R', 'M EH T IY AO R', 'M EH T Y AO R', 'M IY T EH AO R', 'M IY T AH R', 'M IY T EH R', 'M IY T OW', 'M IY T IY AH', 'M IY T IY AA', 'M IY D IY AO R', 'M IH T IY ER'],
  ['shield', .38, 'SH IY L D', 'SH IY L', 'SH IH L D', 'SH IH L', 'SH EH L D', 'SH EY L D', 'SH AY L D|.03', 'SH IY AH L D', 'SH IY L AH D', 'SH IH L AH D', 'SH IY L T', 'SH IY L AH', 'CH IY L D', 'JH IY L D', 'S IY L D', 'S IY L', 'S IH L D', 'TH IY L D|.02', 'F IY L D|.04', 'Z IY L D|.03', 'SH UH L D|.03', 'SH AH L D|.03', 'SH IY D|.04', 'SH IH D|.05', 'S IY D|.06', 'SH IY W|.05'],
  ['blink', .36, 'B L IH NG K', 'B L IY NG K', 'B L IY N K', 'B L EH NG K', 'B AH L IH NG K', 'P L IH NG K', 'V L IH NG K', 'M L IH NG K', 'L IH NG K', 'L IY NG K', 'L IY N K', 'B L IH NG|.03', 'B L IH K|.03', 'B IH NG K|.03', 'P IH NG K|.04', 'W IH NG K|.03', 'F L IH NG K|.04', 'B EH N K|.05', 'TH IH NG K|.08', 'L IH K|.06'],   // "link" is a blink whose B was too soft to hear
  ['fly', .32, 'F L AY', 'F L AA IY', 'F L AA|.03', 'F L EY|.06', 'F L AY T|.04', 'V L AY|.03', 'P L AY|.04', 'F R AY|.05', 'F AY|.07'],
  ['heal', .30, 'HH IY L', 'HH IH L', 'HH IY AH L', 'HH EH L|.05', 'Y IY L|.05', 'IY L|.05', 'K IY L|.07', 'HH IY|.06', 'HH IY L Z|.03', 'HH IY L D|.05'],
  ['arise', .40, 'AH R AY Z', 'ER AY Z', 'AH R AY S', 'AA R AY Z', 'EH R AY Z', 'AO R AY Z', 'EY R AY Z', 'AY R AY Z', 'IH R AY Z', 'R AY Z', 'R AY S', 'ER AY S', 'AA R AY S', 'AH R AY', 'AH R AA IY Z', 'AH R EY Z', 'AA R EY Z', 'AH R IY Z|.04', 'AA R IY S|.05', 'AH L AY Z|.03', 'AH W AY Z|.03', 'HH ER AY Z', 'AH R AY D|.04', 'AH R AY T|.06', 'AO R AY T|.07'],
  ['link', .32, 'CH EY N', 'CH EY N Z|.03', 'SH EY N', 'T EY N|.04', 'JH EY N', 'CH EH N', 'CH EY M', 'CH EY|.05', 'T SH EY N', 'CH IY N|.03'],
  ['silence', .40, 'S AY L AH N S', 'S AY L EH N S', 'S AY L AH N T S', 'S EY L AH N S', 'S AY L IH N S', 'S AY L AO N S', 'S IY L EH N S', 'S IH L EH N S', 'S AA L AH N S', 'S AY L EH N T|.02', 'S AY L AH N|.03', 'S AY L AH S|.03', 'S AY N S|.04'],
  ['copy', .36, 'K AA P IY', 'K AO P IY', 'K OW P IY', 'K AH P IY', 'K AA B IY', 'K AA P IH', 'K AO F IY|.03', 'G AA P IY', 'G AO P IY', 'K AA P EY|.03', 'K AO P EY|.03', 'HH AA P IY|.06', 'K AA P|.05'],
  ['cloak', .36, 'K L OW K', 'K L AO K', 'K L UH K', 'K L OW AH K', 'K L AO AH K', 'K L AA K', 'K L AW K', 'K L AH K', 'K L AE K', 'G L OW K', 'P L OW K', 'T L OW K', 'K R OW K|.04', 'F L OW K|.03', 'L OW K|.03', 'L AA K|.05', 'K OW K|.04', 'K UH K|.05', 'F OW K|.05', 'P OW K|.05', 'F UH L K|.03', 'P UH L K|.03', 'K L AW|.03', 'K L OW|.04', 'K L UW|.05', 'K L UH D L UH K|.03', 'IH N V IH Z IH B AH L', 'IH N V IH Z AH B OW L'],   // "Invisible" works too: a longer word is easier to hear
  ['freeze', .38, 'F R IY Z', 'F R IY S', 'F R IH Z', 'F R IY Z AH', 'F R EH Z|.03', 'F L IY Z|.03', 'P R IY Z|.03', 'V R IY Z', 'T R IY Z|.05', 'F R IY|.04', 'F IY Z|.04', 'F W IY Z'],
];
// What the book and the Tab page show, in the order of the pages. rest = seconds until the same spell can be cast again (any two spells are 2.5 s apart).
// aim: 'foe' locks on to an enemy near the crosshair, 'friend' to a teammate, otherwise it goes where you look or stays with you.
export const SPELL_INFO = [
  { id: 'fire', name: 'Fireball', rest: 2.7, aim: 'foe', pose: 'fire', text: 'A roaring ball of flame. It lands where your enemy stood, so a quick step can save them. Up to 42 damage.' },
  { id: 'lightning', name: 'Lightning', rest: 5, aim: 'foe', pose: 'lightning', text: 'A bolt from the sky. Hard to dodge, and it slows whoever it strikes. Up to 50 damage.' },
  { id: 'freeze', name: 'Freeze', rest: 7, aim: 'foe', pose: 'throw', text: 'A shard of ice that bends toward its target in flight. 14 damage, then 4.5 seconds frozen: no moving, no casting. Turns water into ice you can walk on.' },
  { id: 'meteor', name: 'Meteor', rest: 15, aim: 'foe', pose: 'sky', text: 'Slow and huge. The ground glows before it lands, so catch them when they cannot run. Up to 80 damage, and walls feel it too.' },
  { id: 'shield', name: 'Shield', rest: 10, aim: 'self', pose: 'ward', text: 'A bubble that takes 60 damage for you, for 7 seconds.' },
  { id: 'silence', name: 'Silence', rest: 13, aim: 'foe', pose: 'hush', text: 'The enemy you look at cannot cast anything for 5 seconds.' },
  { id: 'blink', name: 'Blink', rest: 5, aim: 'place', pose: 'self', text: 'Jump to where you are looking, up to 16 metres, even up on a wall.' },
  { id: 'fly', name: 'Fly', rest: 12, aim: 'self', pose: 'self', text: 'Six seconds in the air. Jump to rise, look where you want to go.' },
  { id: 'heal', name: 'Heal', rest: 6, aim: 'friend', pose: 'give', text: 'Gives back 30 health to the friend you look at, or to you. Burnt grass grows again under it.' },
  { id: 'arise', name: 'Arise', rest: 4, aim: 'soul', pose: 'rise', text: 'Look at a fallen friend’s soul and stand still for 2 seconds. They rise where they fell, with half their health. Everyone sees the light.' },
  { id: 'link', name: 'Chain', rest: 14, aim: 'any', pose: 'give', text: 'A chain of light for 10 seconds. Chained to a friend, you share every wound. Chained to an enemy, they feel half of yours.' },
  { id: 'copy', name: 'Copy', rest: 18, aim: 'self', pose: 'self', text: 'A second you for 6 seconds. It walks as you walk and casts what you cast, at the same target.' },
  { id: 'cloak', name: 'Cloak', rest: 20, aim: 'friend', pose: 'self', text: 'Makes the friend you look at, or you, invisible for 12 seconds. Casting shows you for a moment. Grass still bends where you walk.' },
];
export const SPELL = Object.fromEntries(SPELL_INFO.map((s, i) => [s.id, Object.assign(s, { i })]));
