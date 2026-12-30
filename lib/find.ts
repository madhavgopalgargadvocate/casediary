import { TERMS } from './legal.ts';

/* Finds words in Hindi and English alike. "अजमेर" finds Ajmer by its sound, "निषेधाज्ञा" finds injunction by its meaning. */

const WORDS = /(?:\p{L}\.){2,}\p{L}?|[\p{L}\p{M}\p{N}]+/gu;

export type Token = { word: string; from: number; to: number };

/** One word as it is compared: small letters, no nukta, one spelling for म्प/ंप and न्द/ंद */
export const plain = (word: string) =>
  word.normalize('NFD').toLowerCase().replace(/[.\u093c\u200c\u200d]/g, '').normalize('NFC').replace(/ँ/g, 'ं')
    .replace(/[ङञणनम]्(?=[क-ह])/g, 'ं').replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966));

export const tokens = (text: string): Token[] =>
  [...text.matchAll(WORDS)].map((m) => ({ word: plain(m[0]), from: m.index, to: m.index + m[0].length }));

const isHindi = (w: string) => /[\u0900-\u097f]/.test(w);

const SOUNDS: Record<string, string> = {
  'क': 'k', 'ख': 'k', 'ग': 'g', 'घ': 'g', 'ङ': 'n', 'च': 'c', 'छ': 'c', 'ज': 'j', 'झ': 'j', 'ञ': 'n', 'ट': 't', 'ठ': 't', 'ड': 'd', 'ढ': 'd', 'ण': 'n',
  'त': 't', 'थ': 't', 'द': 'd', 'ध': 'd', 'न': 'n', 'प': 'p', 'फ': 'f', 'ब': 'b', 'भ': 'b', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'ळ': 'l', 'व': 'v',
  'श': 's', 'ष': 's', 'स': 's', 'ह': 'h', 'ं': 'n', 'ृ': 'r', 'ऋ': 'ri',
  'ि': 'i', 'ी': 'i', 'इ': 'i', 'ई': 'i', 'ु': 'u', 'ू': 'u', 'उ': 'u', 'ऊ': 'u', 'े': 'e', 'ै': 'e', 'ए': 'e', 'ऐ': 'e', 'ो': 'o', 'ौ': 'o', 'ओ': 'o', 'औ': 'o', 'ॉ': 'o', 'ऑ': 'o', 'अ': 'a', 'आ': 'a',
};

const heard = new Map<string, [string, string]>();

/** How a word sounds: its consonants alone, and with the vowels that both scripts write */
export function sound(word: string): [string, string] {
  const known = heard.get(word);
  if (known) return known;
  let s = isHindi(word)
    ? [...word.replace(/ज्ञ/g, 'ग्य')].map((c) => SOUNDS[c] ?? '').join('')
    : word.replace(/singh/g, 'sinh').replace(/tion|sion/g, 'son').replace(/ck/g, 'k').replace(/chh?/g, 'C').replace(/([kgjtdb])h/g, '$1').replace(/ph/g, 'f').replace(/sh/g, 's')
      .replace(/x/g, 'ks').replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/C/g, 'c').replace(/q/g, 'k').replace(/w/g, 'v').replace(/z/g, 'j')
      .replace(/g(?=e)/g, 'j').replace(/ee|ea/g, 'i').replace(/oo/g, 'u').replace(/ai/g, 'e').replace(/au|ou/g, 'o');
  s = s.replace(/y/g, '').replace(/[mn](?=[pbf])/g, 'n').replace(/(.)\1+/g, '$1');
  const first = /^[aeiou]/.test(s) ? 'a' : '';
  const out: [string, string] = [first + s.replace(/[aeiou]/g, '').replace(/(.)\1+/g, '$1'), first + s.replace(/a/g, '')];
  if (heard.size > 200000) heard.clear();
  heard.set(word, out);
  return out;
}

/** Endings that change with the sentence: injunctions, प्रार्थीगण, किरायेदारों */
const stem = (w: string) => (isHindi(w) ? (w.length > 4 ? w.replace(/(?:ियों|ाओं|ों|ें|ीं|[ािीुूेैोौं])$/u, '') : w) : w.length > 4 ? w.replace(/(?:ies|es|s)$/, '') : w);

/** Whether a word of the text answers a word that was asked for */
export function answers(asked: string, word: string, loose = false) {
  if (word === asked) return true;
  if (/\d/.test(asked) || asked.length < 3) return false;
  if (word.startsWith(asked) || (asked.length > 3 && word.includes(asked))) return true;
  const root = stem(asked);
  if (root.length > 2 && root !== asked && word.startsWith(root)) return true;
  const across = isHindi(asked) !== isHindi(word);
  if (!across && !loose && !isHindi(asked)) return false;
  const [a, av] = sound(asked), [b, bv] = sound(word);
  if (a.length < 2 || a !== b) return false;
  // Two or three consonants alone say too little, so the vowels must agree as well
  return a.length > 3 || av === bv || (a.length === 3 && across && near(av, bv));
}
const near = (a: string, b: string) => a.replace(/e/g, 'i').replace(/o/g, 'u') === b.replace(/e/g, 'i').replace(/o/g, 'u');

/** Words that are said around the thing one looks for */
const SMALL = new Set(('the of for in on and to is a an by with about ruling rulings case law find show me search ' +
  'का के की को में पर से है हैं और या वाली वाला वाले बारे रूलिंग रुलिंग खोजो खोजें दिखाओ दिखाएं मुझे चाहिए').split(' ').map(plain));

/** One thing asked for, said in one or more ways. Each way is a word or a few words in a row. */
export type Unit = string[][];

let groups: string[][][] | null = null;

/** Turns what was typed or spoken into the things to look for, each with its name in the other language */
export function understand(query: string): Unit[] {
  groups ??= TERMS.trim().split('\n').map((l) => l.split(/[=,]/).map((w) => tokens(w).map((t) => t.word)));
  const asked = tokens(query).map((t) => t.word);
  const out: Unit[] = [];
  for (let i = 0; i < asked.length; ) {
    let best: string[][] = [], length = 0;
    for (const g of groups)
      for (const way of g)
        if (way.length > length && way.length <= asked.length - i && way.every((w, k) => same(asked[i + k], w))) { best = g; length = way.length; }
    if (length) { out.push([asked.slice(i, i + length), ...best]); i += length; }
    else out.push([[asked[i++]]]);
  }
  const main = out.filter((u) => u[0].length > 1 || u.length > 1 || !SMALL.has(u[0][0]));
  return main.length ? main : out;
}
const same = (asked: string, term: string) => {
  if (asked === term || stem(asked) === stem(term)) return true;
  if (asked.length < 4 || isHindi(asked) === isHindi(term) && !isHindi(asked)) return false;
  const [a, av] = sound(asked), [b, bv] = sound(term);
  return a.length > 2 && a === b && (a.length > 3 || near(av, bv));
};

/** The places in a text that answer one thing, as pairs of from and to */
export function places(words: Token[], unit: Unit, loose = false) {
  const out: [number, number][] = [];
  for (const way of unit)
    for (let i = 0; i + way.length <= words.length; i++)
      if (way.every((w, k) => answers(w, words[i + k].word, loose))) out.push([words[i].from, words[i + way.length - 1].to]);
  return out;
}

/** For the list of cases: every word typed is in the text, as written or by its sound in the other script */
export function inText(asked: string[], text: string, loose = false) {
  const low = text.toLowerCase();
  let words: Token[] | null = null;
  return asked.every((w) => low.includes(w) || (words ??= tokens(text)).some((t) => answers(plain(w), t.word, loose)));
}
