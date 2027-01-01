// Every way a spell may be pronounced, in ARPABET sounds. a|b means either sound, '-' means the sound may be missing.
// The accented rows come from listening to what the model hears when people with other accents say the word.
const all = t => t.split(' ').reduce((acc, p) => acc.flatMap(a => p.split('|').map(x => x === '-' ? a : [...a, ...x.split('+')])), [[]]);
const S = (label, ...rows) => { const seen = new Set(), matches = []; for (const [pattern, threshold, score] of rows) for (const tokens of all(pattern)) { const k = tokens.join(' '); if (!seen.has(k)) { seen.add(k); matches.push({ tokens, threshold, score }); } } return { label, matches }; };
export const SPELLS = [
  S('fire',
    ['F AY1 ER0|R|AH0|Y+ER0|EH0+R B AO1|AO2|AO0|OW1|OW0|AA1|AH0|UH1 L', .05, 2.5],
    ['F AY1|EY1|EH1 ER0|R|L|AH0|D|L+AH0|- B AO1|OW1|UH1 L', .03, 3],
    ['F AY1|EY1 ER0|- B|D+B AO1|OW1', .05, 2.5], ['F AY1 ER0 W AO1|OW1 L', .08, 2], ['f ēi|èi b|b+ù ó+l+e|l+e|ó', .05, 2.5], ['f ēi h é B OW1 L', .05, 2.5]),
  S('lightning',
    ['L AY1 T N|AH0+N|IH0+N|EH0+N|ER0+N IH0|IH1|IY0|IY1 NG|N', .05, 2.5],
    ['L EY1|EH1|IH1|AY1 T|D|K N|AH0+N|ER0+N|L|M IH0|IY0 NG|N', .03, 3],
    ['L AY1|EY1 T|K IH0 NG', .06, 2.5], ['L AY1|EY1 T M|L IY1|IY0', .06, 2.5], ['l ái t iān|īng', .05, 2.5]),
];
// What the spellbook (Tab) shows.
export const SPELL_INFO = [
  { id: 'fire', name: 'Fireball', key: '1', text: 'A roaring ball of flame. Its slipstream tears the grass as it flies. Skim it low to burn a line, or land it to set the field alight.' },
  { id: 'lightning', name: 'Lightning', key: '2', text: 'Calls a bolt from the sky where you are looking. It flattens the grass and leaves a branching scar.' },
];
