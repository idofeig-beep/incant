// Every way a spell may be pronounced, in ARPABET sounds. More rows = more forgiving of accents.
const S = (label, ...says) => ({ label, score: 2, threshold: .06, matches: says.map(t => ({ tokens: t.split(' ') })) });
export const SPELLS = [
  S('fire', 'F AY1 ER0 B AO2 L', 'F AY1 ER0 B AO0 L', 'F AY1 ER0 B AO1 L', 'F AY1 R B AO2 L', 'F AY1 R B AO1 L', 'F AY1 ER0 B AA1 L',
    'F AY1 AH0 B AO1 L', 'F AY1 ER0 B OW1 L', 'F AY1 Y ER0 B AO1 L', 'F AY1 EH0 R B OW1 L', 'F AY1 ER0 B OW0 L', 'F AY1 EH1 R B AO1 L'),
  S('lightning', 'L AY1 T N IH0 NG', 'L AY1 T AH0 N IH0 NG', 'L AY1 T N IY0 NG', 'L AY1 T N IH1 NG', 'L AY1 T IH0 N IH0 NG', 'L AY1 T N IH0 NG G',
    'L AY1 T N IH0 N', 'L AY1 T N IY1 NG', 'L AY1 T N IY0 N', 'L AY1 T EH0 N IH0 NG'),
];
// What the spellbook (Tab) shows.
export const SPELL_INFO = [
  { id: 'fire', name: 'Fireball', key: '1', text: 'A roaring ball of flame. Its slipstream tears the grass as it flies. Skim it low to burn a line, or land it to set the field alight.' },
  { id: 'lightning', name: 'Lightning', key: '2', text: 'Calls a bolt from the sky where you are looking. It flattens the grass and leaves a branching scar.' },
];
