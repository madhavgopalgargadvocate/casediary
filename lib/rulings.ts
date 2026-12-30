import { answers, places, tokens, understand, type Token, type Unit } from './find.ts';
import type { Line } from './word.ts';

/* A file is kept as text, one paragraph on each line, with its look in front: * bold, ^ centred, # a new entry. ~ ends the marks. */

export const pack = (lines: Line[]) =>
  lines.map((l) => (l.text ? `${l.bold ? '*' : ''}${l.center ? '^' : ''}${l.item ? '#' : ''}~${l.text}` : '')).join('\n');

export function unpack(body: string): Line[] {
  return body.split('\n').map((l) => {
    const at = l.indexOf('~');
    const marks = l.slice(0, at);
    return { text: l.slice(at + 1), bold: marks.includes('*'), center: marks.includes('^'), item: marks.includes('#') };
  });
}

export type Block = {
  /** An entry is a ruling: where it is printed, and what was held */
  kind: 'entry' | 'head' | 'foot';
  lines: Line[];
  /** The list it stands in */
  list: number;
};

/** A list of rulings made for one case, or a stretch of a file without such lists */
export type List = { title: string; court: string; from: number; to: number; entries: number };
export type Book = { id: number; name: string; blocks: Block[]; lists: List[] };

const NUMBERED = /^[([]?\d{1,3}\s?[.)\]-]\s*(?=\S)/;
const COURT = /^(?:समक्ष\s|.{0,12}न्यायालय|.{0,20}अधिकरण|in the (?:court|high|supreme)|before the)/iu;
const VERSUS = /\sबनाम\s|\sv(?:\/s|s\.?|ersus)\s/i;
const FOOT = /^(?:दिनांक\s*:|वास्ते\s|लगातार|::\s*\d+\s*::|\S{2,12}\s+(?:अभिभाषक|एडवोकेट)$|[A-Za-z]{1,2}\d{1,4}[_ ]\S)/u;
/** Blocks on one screen where a file has no lists of its own */
const STRETCH = 60;

export function read(id: number, name: string, body: string): Book {
  const blocks: Block[] = [];
  let now: Block | null = null;
  let held = false; // the text under the citation has begun
  let empty = true;
  for (const line of unpack(body)) {
    if (!line.text) { empty = true; continue; }
    const kind = FOOT.test(line.text) ? 'foot' : line.center || (COURT.test(line.text) && line.text.length < 160) ? 'head' : 'entry';
    const starts: boolean = !now || now.kind !== kind || (kind === 'entry' && (empty || line.item || NUMBERED.test(line.text) || (held && !!line.bold)));
    if (starts) blocks.push((now = { kind, lines: [], list: 0 }));
    held = starts ? !line.bold : held || !line.bold;
    now!.lines.push(line);
    empty = false;
  }

  const lists: List[] = [];
  blocks.forEach((b, i) => {
    const court = b.kind === 'head' ? b.lines.find((l) => COURT.test(l.text)) : undefined;
    const parties = b.kind === 'head' ? b.lines.find((l) => VERSUS.test(l.text)) : undefined;
    const last = lists.at(-1);
    // The second page of the same list repeats the heading
    const again = last && parties && parties.text === last.title;
    if (!last || (court && !again) || (!last.court && last.to - last.from >= STRETCH && b.kind === 'entry'))
      lists.push({ title: parties?.text ?? '', court: court?.text ?? '', from: i, to: i, entries: 0 });
    const list = lists.at(-1)!;
    // The parties can stand a little below the court
    if (!list.title && i - list.from < 6) list.title = parties?.text ?? b.lines.find((l) => VERSUS.test(l.text) && b.kind !== 'entry')?.text ?? '';
    if (b.kind === 'entry') list.entries++;
    list.to = i + 1;
    b.list = lists.length - 1;
  });
  return { id, name, blocks, lists };
}

const textOf = (b: Block) => b.lines.map((l) => l.text).join('\n');
const bare = (b: Block) => textOf(b).replace(NUMBERED, '');

/** For the clipboard and WhatsApp, without the number it had in the list */
export const copyText = bare;

export type Place = { book: Book; block: number };
export type Hit = Place & {
  /** How often the same ruling stands in other lists */
  others: number;
  score: number;
};

/** All files made ready for searching. Every word knows its places, so an answer takes no time. */
export class Library {
  private words = new Map<string, number[]>();
  private all: (Place & { key: string })[] = [];
  private made = new Map<number, Token[]>();
  readonly books: Book[];

  constructor(books: Book[]) {
    this.books = books;
    for (const book of books)
      book.blocks.forEach((b, block) => {
        if (b.kind === 'foot') return;
        const n = this.all.length;
        const words = tokens(textOf(b));
        this.all.push({ book, block, key: '' });
        for (const w of new Set(words.map((t) => t.word))) {
          const list = this.words.get(w);
          if (list) list.push(n);
          else this.words.set(w, [n]);
        }
      });
  }

  private tokensOf(n: number) {
    let t = this.made.get(n);
    if (!t) this.made.set(n, (t = tokens(textOf(this.all[n].book.blocks[this.all[n].block]))));
    return t;
  }

  /** The blocks that answer one thing, and how well: 2 as it was typed, 1 in other words */
  private answer(unit: Unit, loose: boolean) {
    const out = new Map<number, number>();
    unit.forEach((way, k) => {
      let among: Set<number> | null = null;
      for (const asked of way) {
        const has = new Set<number>();
        for (const [word, list] of this.words) if (answers(asked, word, loose)) for (const n of list) if (!among || among.has(n)) has.add(n);
        among = has;
        if (!has.size) return;
      }
      for (const n of among!) {
        if (out.has(n) || (way.length > 1 && !places(this.tokensOf(n), [way], loose).length)) continue;
        out.set(n, k ? 1 : 2);
      }
    });
    return out;
  }

  /** `all` is false when no ruling has every word and the nearest ones are given instead */
  search(query: string, book?: number): { units: Unit[]; hits: Hit[]; lists: Place[]; all: boolean; loose: boolean } {
    const units = understand(query);
    const none = { units, hits: [], lists: [], all: true, loose: false };
    if (!units.length) return none;
    for (const loose of [false, true]) {
      const found = units.map((u) => this.answer(u, loose));
      const full = this.collect(units, found, units.length, book);
      if (full.hits.length || full.lists.length) return { units, ...full, all: true, loose };
      if (loose && units.length > 1) {
        const some = this.collect(units, found, Math.max(1, Math.ceil(units.length / 2)), book);
        if (some.hits.length) return { units, ...some, all: false, loose };
      }
    }
    return none;
  }

  /** Every place in one file, in the order of its pages */
  within(query: string, book: number) {
    const units = understand(query);
    if (!units.length) return { units, blocks: [], loose: false };
    for (const loose of [false, true]) {
      const found = units.map((u) => this.answer(u, loose));
      const blocks = [...found[0].keys()].filter((n) => this.all[n].book.id === book && found.every((f) => f.has(n))).map((n) => this.all[n].block).sort((a, b) => a - b);
      if (blocks.length || loose) return { units, blocks, loose };
    }
    return { units, blocks: [], loose: false };
  }

  private collect(units: Unit[], found: Map<number, number>[], least: number, book?: number) {
    const count = new Map<number, [number, number]>();
    for (const f of found) for (const [n, score] of f) {
      const c = count.get(n) ?? [0, 0];
      count.set(n, [c[0] + 1, c[1] + score]);
    }
    const phrase = units.map((u) => u[0]).flat();
    const best = new Map<string, Hit>();
    const lists: Place[] = [];
    for (const [n, [many, score]] of [...count].sort((a, b) => a[0] - b[0])) {
      const at = this.all[n];
      if (many < least || (book && at.book.id !== book)) continue;
      const block = at.book.blocks[at.block];
      if (block.kind === 'head') {
        const list = at.book.lists[block.list];
        if (many === units.length && !lists.some((l) => l.book === at.book && l.book.blocks[l.block].list === block.list) && list.entries) lists.push({ book: at.book, block: list.from });
        continue;
      }
      at.key ||= tokens(bare(block)).map((t) => t.word).join(' ');
      const old = best.get(at.key);
      if (old) { old.others++; continue; }
      const together = phrase.length > 1 && places(this.tokensOf(n), [phrase]).length ? 5 : 0;
      best.set(at.key, { book: at.book, block: at.block, others: 0, score: many * 10 + score + together });
    }
    return { hits: [...best.values()].sort((a, b) => b.score - a.score), lists };
  }
}

/** Where to mark a line, in order and without overlaps */
export function marks(text: string, units: Unit[], loose = false) {
  const words = tokens(text);
  const all = units.flatMap((u) => places(words, u, loose)).sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const out: [number, number][] = [];
  for (const [from, to] of all) {
    const last = out.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  }
  return out;
}
