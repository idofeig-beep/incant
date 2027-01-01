// Every spell name, in speech sounds (ARPABET without stress). Each text after the number is one way people say it;
// "|.1" after a way makes it count a little less. The number is how far off it may sound and still count.
export const SPELLS = [
  ['fire', .36, 'F AY ER B AO L', 'F AY R B AO L', 'F AY AH B OW L', 'F AY B AO L', 'F AY ER B AH L', 'F EY R B OW L'],
  ['lightning', .36, 'L AY T N IH NG', 'L AY T AH N IH NG', 'L AY T N IY N', 'L EY T N IH NG', 'L AY T IH N'],
  ['meteor', .36, 'M IY T IY ER', 'M IY T IY AO R', 'M IY D IY ER', 'M IY T Y AO R', 'M EH T EH AO R', 'M IY T AH R', 'M IY T OW'],
  ['shield', .30, 'SH IY L D', 'SH IY L', 'SH IH L D', 'CH IY L D', 'SH IY D|.05'],
  ['stonewall', .38, 'S T OW N W AO L', 'S T OW N W OW L', 'S T AH N W AO L', 'S T OW N AO L', 'S T OW W AO L', 'S T IH L W AO L'],
  ['blink', .27, 'B L IH NG K', 'B L IY NG K', 'B L IY N K', 'W IH NG K|.03', 'P L IH NG K', 'F L IH NG K|.05', 'TH IH NG K|.08', 'B IH NG K|.04'],
  ['fly', .24, 'F L AY', 'F L AA IY', 'F L EY|.06'],
  ['heal', .24, 'HH IY L', 'HH IH L', 'HH IY AH L'],
  ['arise', .28, 'AH R AY Z', 'ER AY Z', 'AH R AY S', 'AA R AY Z', 'EH R AY Z'],
  ['link', .25, 'L IH NG K', 'L IY NG K', 'L IY N K'],
  ['silence', .34, 'S AY L AH N S', 'S AY L EH N S', 'S AY L AH N T S', 'S EY L AH N S'],
  ['copy', .30, 'K AA P IY', 'K AO P IY', 'K OW P IY', 'HH AA P IY|.06', 'K AH P IY'],
  ['cloak', .29, 'K L OW K', 'K L AO K', 'K L UH K', 'G L OW K', 'P L OW K', 'F L OW K|.04', 'F OW K|.05', 'P OW K|.05', 'K L UH D L UH K|.03'],
  ['freeze', .29, 'F R IY Z', 'F R IY S', 'F R IH Z'],
];
// What the book and the Tab page show, in the order of the pages. rest = seconds until the same spell can be cast again (any two spells are 2.5 s apart).
// aim: 'foe' locks on to an enemy near the crosshair, 'friend' to a teammate, otherwise it goes where you look or stays with you.
export const SPELL_INFO = [
  { id: 'fire', name: 'Fireball', key: '1', rest: 2.7, aim: 'foe', pose: 'fire', text: 'A roaring ball of flame. It lands where your enemy stood, so a quick step can save them. Up to 42 damage.' },
  { id: 'lightning', name: 'Lightning', key: '2', rest: 5, aim: 'foe', pose: 'lightning', text: 'A bolt from the sky. Hard to dodge, and it slows whoever it strikes. Up to 50 damage.' },
  { id: 'freeze', name: 'Freeze', key: '3', rest: 7, aim: 'foe', pose: 'throw', text: 'A shard of ice that bends toward its target in flight. 14 damage, then 4.5 seconds frozen: no moving, no casting. Turns water into ice you can walk on.' },
  { id: 'meteor', name: 'Meteor', key: '4', rest: 15, aim: 'foe', pose: 'sky', text: 'Slow and huge. The ground glows before it lands, so catch them when they cannot run. Up to 80 damage, and walls feel it too.' },
  { id: 'shield', name: 'Shield', key: '5', rest: 10, aim: 'self', pose: 'ward', text: 'A bubble that takes 60 damage for you, for 7 seconds.' },
  { id: 'stonewall', name: 'Stonewall', key: '6', rest: 9, aim: 'place', pose: 'ward', text: 'Raises a wall of stone in front of you for 14 seconds. It stops spells and bodies until it breaks.' },
  { id: 'blink', name: 'Blink', key: '7', rest: 5, aim: 'place', pose: 'self', text: 'Jump to where you are looking, up to 16 metres, even up on a wall.' },
  { id: 'fly', name: 'Fly', key: '8', rest: 12, aim: 'self', pose: 'self', text: 'Six seconds in the air. Jump to rise, look where you want to go.' },
  { id: 'heal', name: 'Heal', key: '9', rest: 6, aim: 'friend', pose: 'give', text: 'Gives back 30 health to the friend you look at, or to you. Burnt grass grows again under it.' },
  { id: 'arise', name: 'Arise', key: '0', rest: 4, aim: 'soul', pose: 'rise', text: 'Look at a fallen friend’s soul and stand still for 2 seconds. They rise where they fell, with half their health. Everyone sees the light.' },
  { id: 'link', name: 'Link', key: '-', rest: 14, aim: 'any', pose: 'give', text: 'A chain for 10 seconds. Linked to a friend, you share every wound. Linked to an enemy, they feel half of yours.' },
  { id: 'copy', name: 'Copy', key: '=', rest: 18, aim: 'self', pose: 'self', text: 'A second you for 6 seconds. It walks as you walk and casts what you cast, at the same target.' },
  { id: 'cloak', name: 'Cloak', key: '[', rest: 20, aim: 'friend', pose: 'self', text: 'Makes the friend you look at, or you, invisible for 12 seconds. Casting shows you for a moment. Grass still bends where you walk.' },
  { id: 'silence', name: 'Silence', key: ']', rest: 13, aim: 'foe', pose: 'hush', text: 'The enemy you look at cannot cast anything for 5 seconds.' },
];
export const SPELL = Object.fromEntries(SPELL_INFO.map((s, i) => [s.id, Object.assign(s, { i })]));
