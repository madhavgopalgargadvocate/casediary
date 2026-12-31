/** Rows on every printed page. Those without a case stay empty, to write in by hand. */
export const ROWS = 45;

/** Sizes in mm. The row height is what lets 45 rows and the heading fit on one page. */
export const PAPERS = {
  legal: { name: 'Legal', css: '8.5in 14in', width: 216, row: 7 },
  a4: { name: 'A4', css: 'A4', width: 210, row: 5.85 },
} as const;
export type Paper = keyof typeof PAPERS;

export const SIDE = 8;
const PAD = 3.6; // both sides of a cell, and a little to spare
const SMALLEST = 0.7;
const DATE = 17.5;

export type Line = { court: string; party: string; purpose: string };
/** The width in mm at full size */
export type Measure = (text: string, bold?: boolean) => number;

const clamp = (n: number, low: number, high: number) => Math.min(Math.max(n, low), high);

/**
 * How much a text shrinks to stay on one line. At 70 percent it goes on to a second line.
 * Only what is too long for two such lines gets smaller still, as a third would push rows off the page.
 */
function shrink(wide: number, room: number) {
  const lines = (n: number) => ((room - PAD) * n) / (wide || 1);
  const size = lines(1) >= SMALLEST ? lines(1) : clamp(lines(1.75), 0.5, SMALLEST);
  return Math.floor(Math.min(size, 1) * 100) / 100;
}

/** Gives Purpose all the width the other columns can spare, then makes long texts smaller. */
export function layout(lines: Line[], measure: Measure, paper: Paper, date = DATE) {
  const need = (texts: string[], bold = false) => Math.max(0, ...texts.map((t) => measure(t, bold))) + PAD;
  const court = clamp(need(lines.map((l) => l.court)), 15, 30);
  const room = PAPERS[paper].width - 2 * SIDE - 2 * date - court;
  const names = clamp(need(lines.map((l) => l.party), true), 35, room * 0.55);
  const party = Math.min(names, Math.max(names * 0.72, 35, room - need(lines.map((l) => l.purpose))));
  return {
    columns: [date, court, party, room - party, date],
    sizes: lines.map((l) => ({
      court: shrink(measure(l.court), court),
      party: shrink(measure(l.party, true), party),
      purpose: shrink(measure(l.purpose), room - party),
    })),
  };
}

/** Rows for a list by court: a heading for each court, again on the next page when the court goes on there */
export function courtPages<G extends { list: unknown[] }>(groups: G[]) {
  type Row = { group: G; at: number; more: boolean };
  const out: Row[][] = [[]];
  const heads = groups.length > 1;
  for (const group of groups) {
    // A heading never stands alone at the foot of a page
    if (heads && out.at(-1)!.length > ROWS - 2) out.push([]);
    if (heads) out.at(-1)!.push({ group, at: -1, more: false });
    group.list.forEach((_, at) => {
      if (out.at(-1)!.length === ROWS) out.push(heads ? [{ group, at: -1, more: true }] : []);
      out.at(-1)!.push({ group, at, more: false });
    });
  }
  return out;
}

/** Pages of 45, the last one filled up with nulls */
export function pages<T>(list: T[]) {
  const out: (T | null)[][] = [];
  for (let i = 0; i < list.length; i += ROWS) out.push(Array.from({ length: ROWS }, (_, n) => list[i + n] ?? null));
  return out;
}
