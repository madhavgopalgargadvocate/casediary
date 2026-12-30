import { calm, words } from './ecourts.ts';
import { cleanCnr, isDay } from './format.ts';
import type { Case } from './types';

/** One case from the file that the official eCourts app makes with Export (myCases.txt) */
export type MyCase = {
  cnr: string;
  name: string;
  caseNo: string;
  /** The coming date, today or later */
  next: string | null;
  /** The latest date that has passed */
  last: string | null;
  purpose: string;
  over: boolean;
  /** The judge's court, and the building it sits in */
  court: string;
};

const MAX_CASES = 3000;

/** The file holds a list, and each case in it may again be written as text. */
function open(text: string): unknown[] {
  const parse = (t: string): unknown => { try { return JSON.parse(t); } catch { return undefined; } };
  const all = parse(text.replace(/^\uFEFF/, '').trim());
  const items = Array.isArray(all) ? all : all && typeof all === 'object' ? [all] : text.split('\n').map((l) => parse(l.trim()));
  return items.map((x) => (typeof x === 'string' ? parse(x) : x));
}

/** Reads the exported file. Empty when it is some other file. */
export function readMyCases(text: string, now: string): MyCase[] {
  const found = new Map<string, MyCase>();
  for (const item of open(text)) {
    const e = item as Record<string, unknown> | null;
    const cnr = typeof e?.cino === 'string' ? cleanCnr(e.cino) : '';
    if (!e || !cnr) continue;
    const t = (key: string, max = 200) => words(typeof e[key] === 'number' ? String(e[key]) : e[key], max);
    const day = (key: string) => { const d = t(key).slice(0, 10); return isDay(d) && d > '1900' ? d : null; };
    const over = !!day('date_of_decision') || !!t('disp_name');
    const given = day('date_next_list');
    const number = Number(t('reg_no')) ? `${t('reg_no')}/${t('reg_year')}` : Number(t('fil_no')) ? `${t('fil_no')}/${t('fil_year')}` : '';
    found.set(cnr, {
      cnr,
      name: [t('petparty_name', 95), t('resparty_name', 95)].filter(Boolean).map(calm).join(' V/S ') || cnr,
      caseNo: number && `${t('type_name', 60)} ${number}`.trim(),
      next: !over && given && given >= now ? given : null,
      // In a file that is a few days old, the "next" date may have passed as well.
      last: [day('date_last_list'), given].filter((d): d is string => !!d && d < now).sort().at(-1) ?? null,
      purpose: t('purpose_name'),
      over,
      court: [t('court_no_desg_name'), t('establishment_name')].map((x) => x.replace(/[\s,]+$/, '')).filter(Boolean).join(', '),
    });
  }
  return [...found.values()].slice(0, MAX_CASES);
}

const plain = (name: string) =>
  name.toLowerCase().replace(/\s(v\/s\.?|v(ersu)?s\.?|v\.)\s/g, '|').replace(/[^\p{L}\p{N}|]/gu, '');

/** The case already in the app: the same CNR, or the same names on one that has no CNR yet. */
export function sameCase(row: Pick<MyCase, 'cnr' | 'name'>, cases: Case[]): Case | undefined {
  const known = cases.find((c) => c.cnr === row.cnr);
  if (known) return known;
  const alike = cases.filter((c) => !c.cnr && plain(c.name) === plain(row.name));
  return alike.length === 1 ? alike[0] : undefined;
}
