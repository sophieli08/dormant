// Stars out swear words in messages: "what the fuck" → "what the ****".
// Used when a message is sent (so the database only keeps the starred version) and again when one
// is shown (so nothing slips through from an older app version).
//
// Catches easy disguises: capitals, stretched letters ("fuuuck"), and look-alike characters
// ("$h1t", "@ss"). Leaves ordinary words alone: short words that hide inside others (ass, cock,
// dick, cunt, ...) only count on their own or with an ending ("asses", "dickhead"), so "class",
// "peacock", "Dickens" and "Scunthorpe" are fine. Stems that never appear inside normal words
// (fuck, shit, ...) count anywhere: "motherfucker", "bullshit".

// look-alike characters for each letter
const LOOKS_LIKE: Record<string, string> = {
  a: 'a@4', e: 'e3', i: 'i1!|', o: 'o0', s: 's$5', t: 't7', g: 'g9', l: 'l1|',
};

// anywhere in a word
const ANYWHERE = [
  'fuck', 'fuk', 'fck', 'shit', 'sh1t', 'bitch', 'nigger', 'nigga', 'faggot', 'fagot',
  'whore', 'piss', 'slut', 'twat', 'wank', 'bollock', 'asshole', 'dumbass', 'jackass', 'dipshit',
  'goddamn', 'motherf', 'douche', 'retarded',
];

// only as their own word, with an optional ending
const WHOLE_WORD = ['cunt', 'ass', 'arse', 'cock', 'dick', 'dicks', 'prick', 'bastard', 'damn', 'crap', 'tits', 'titty', 'fag', 'retard', 'hoe', 'hoes', 'jizz', 'cum'];
const ENDINGS = '(?:s|es|ed|er|ers|ing|in|y|ie|ies|head|heads|hole|holes|face|wad|bag|hat)?';

function letters(word: string) {
  // each letter: itself or a look-alike, stretched any number of times
  return [...word].map((ch) => `[${(LOOKS_LIKE[ch] ?? ch).replace(/[\]\\^-]/g, '\\$&')}]+`).join('');
}

// the rest of the word around a stem: letters and digits only, so "bullshit!" keeps its "!"
const anywhere = new RegExp(`[A-Za-z0-9]*(?:${ANYWHERE.map(letters).join('|')})[A-Za-z0-9]*`, 'gi');
// own word: no letter or digit right before or after (punctuation like "ass!" still counts)
const wholeWord = new RegExp(`(?<![A-Za-z0-9])(?:${WHOLE_WORD.map(letters).join('|')})${ENDINGS}(?![A-Za-z0-9])`, 'gi');

const stars = (match: string) => '*'.repeat(match.length);

export function censor(text: string): string {
  return text.replace(anywhere, stars).replace(wholeWord, stars);
}
