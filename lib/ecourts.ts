import { daysBetween, niceDate } from './format.ts';
import type { Case } from './types';

/** Official "case status by SMS" service, as shown on services.ecourts.gov.in */
export const smsLink = (cnr: string) => `sms:9766899899?&body=${encodeURIComponent(`ECOURTS ${cnr}`)}`;

export const ECOURTS_SITE = 'https://services.ecourts.gov.in/ecourtindia_v6/';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/**
 * Finds the next court date in a pasted eCourts message. A date written after the word
 * "next" wins, then the latest one. Days already past are never offered.
 */
export function findNextDate(text: string, now: string): string | null {
  const found: { day: string; at: number }[] = [];
  const pattern = /\b(\d{1,2})(?:st|nd|rd|th)?[\s\-/.,]+(\d{1,2}|[a-z]{3,9})[\s\-/.,]+(\d{4})\b/gi;
  for (const m of text.matchAll(pattern)) {
    const month = /^\d/.test(m[2]) ? Number(m[2]) : MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
    const day = `${m[3]}-${String(month).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    const real = month >= 1 && month <= 12 && new Date(day + 'T00:00:00Z').toJSON()?.startsWith(day);
    if (real && day >= now) found.push({ day, at: m.index });
  }
  if (!found.length) return null;
  const next = text.search(/next/i);
  const after = next < 0 ? undefined : found.find((f) => f.at > next);
  return after?.day ?? found.map((f) => f.day).sort().at(-1)!;
}

/** One line of a search answer */
export type FoundCase = { cnr: string; name: string; caseNo: string; next: string | null; over: boolean; /** Its full name, or only the code when no name is given */ court: string };

/** What a new case can be filled in with */
export type CourtDetails = CourtAnswer & {
  parties: [string, string];
  /** The advocates of each side */
  advocates: [string[], string[]];
  /** The rest, as lines of text for the description */
  details: string;
};

export type SearchBy = 'party' | 'advocate' | 'number';

export type CourtAnswer = {
  /** The coming date, today or later. Null when none is given or the case is over. */
  next: string | null;
  purpose: string;
  status: string;
  court: string;
  caseNo: string;
  /** What the court did, by day. Blank when it was heard but nothing was written. */
  business: Record<string, string>;
};

export const words = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().replace(/^-+$/, '').slice(0, max) : '';

const list = (v: unknown) => (Array.isArray(v) ? v : [v]).map((x) => words(x, 200)).filter(Boolean);

/** "MR.ARUN JAITLEY" -> "Mr.Arun Jaitley". A name that already has small letters is kept. */
export const calm = (name: string) =>
  /[a-z]/.test(name) ? name : name.toLowerCase().replace(/(^|[\s.(&-])([a-z])/g, (_, before, letter) => before + letter.toUpperCase());

/** The first name of one side, and "& Anr." or "& Ors." for the rest */
function side(v: unknown) {
  const names = list(v);
  const rest = names.length > 2 ? ' & Ors.' : names.length === 2 ? ' & Anr.' : '';
  return names.length ? calm(names[0]).slice(0, 90).trim() + rest : '';
}

const DAY = /^\d{4}-\d\d-\d\d/;

/** The date if it is today or later and the case is not over */
const coming = (v: unknown, status: string, now: string) => {
  const day = String(v ?? '').slice(0, 10);
  return status !== 'DISPOSED' && DAY.test(day) && day >= now ? day : null;
};

/** Reads the results of a search on ecourtsindia.com. */
export function readFound(data: any, now: string): FoundCase[] {
  const courts = data?.enumDescriptions?.enumLookup?.courtCode ?? {};
  return (Array.isArray(data?.results) ? data.results : [])
    .filter((r: any) => typeof r?.cnr === 'string' && r.cnr)
    .map((r: any) => {
      const status = words(r.caseStatus, 40).toUpperCase();
      return {
        cnr: r.cnr,
        name: [side(r.petitioners), side(r.respondents)].filter(Boolean).join(' V/S ') || 'Names not given',
        caseNo: `${words(r.caseType, 30).replace(/_/g, ' ')} ${words(r.registrationNumber, 60)}`.trim(),
        next: coming(r.nextHearingDate, status, now),
        over: status === 'DISPOSED',
        court: words(r.courtName, 200) || words(courts[r.courtCode], 200) || words(r.courtCode, 40),
      };
    });
}

/** Everything a new case can be filled in with. Null when the answer is for another case. */
export function readDetails(data: any, cnr: string, now: string): CourtDetails | null {
  const answer = readCourtAnswer(data, cnr, now);
  if (!answer) return null;
  const c = data.courtCaseData;
  const advocates: [string[], string[]] = [list(c.petitionerAdvocates), list(c.respondentAdvocates)];
  const day = (v: unknown) => (DAY.test(String(v ?? '')) ? niceDate(String(v).slice(0, 10)) : '');
  const lines: [string, string][] = [
    ['Court', answer.court],
    ['Judge', list(c.judges).join(', ')],
    ['Status', answer.status && answer.status[0] + answer.status.slice(1).toLowerCase()],
    ['Filed on', day(c.filingDate)],
    ['Last hearing', day(c.lastHearingDate)],
    ['Acts', list(c.actsAndSections).join(', ')],
    ['First party advocate', advocates[0].join(', ')],
    ['Second party advocate', advocates[1].join(', ')],
  ];
  return {
    ...answer,
    parties: [side(c.petitioners), side(c.respondents)],
    advocates,
    details: lines.filter(([, text]) => text).map(([label, text]) => `${label}: ${text}`).join('\n').slice(0, 3000),
  };
}

/** Reads the case detail answer of ecourtsindia.com. Null when it is for another case or unreadable. */
export function readCourtAnswer(data: any, cnr: string, now: string): CourtAnswer | null {
  const c = data?.courtCaseData;
  if (!c || c.cnr !== cnr) return null;
  const status = words(c.caseStatus, 40).toUpperCase();
  // A finished case may still carry its last date here, so only today or later counts.
  const next = coming(c.nextHearingDate ?? data.entityInfo?.nextDateOfHearing, status, now);
  const number = words(c.registrationNumber, 60) || words(c.filingNumber, 60);
  const business: Record<string, string> = {};
  for (const e of Array.isArray(c.businessOnDateEntries) ? c.businessOnDateEntries : []) {
    if (typeof e?.date === 'string') business[e.date.slice(0, 10)] = words(e.business, 500);
  }
  return {
    next,
    purpose: words(c.purpose, 200),
    status,
    court: words(c.courtName, 200),
    caseNo: number && `${words(c.caseTypeRaw, 30) || words(c.caseType, 30)} ${number}`.trim(),
    business,
  };
}

/** Whether tonight's run should pay for a check of this case. */
export function needsCheck(c: Pick<Case, 'cnr' | 'ecourtsOn' | 'ecourtsStatus' | 'hearings'>, now: string) {
  if (!c.cnr || c.ecourtsStatus === 'DISPOSED' || c.ecourtsOn === now) return false;
  const open = c.hearings.filter((h) => !h.closed).map((h) => h.date).sort();
  const since = c.ecourtsOn ? daysBetween(c.ecourtsOn, now) : Infinity;
  const passed = open.filter((d) => d < now).at(-1);
  // Every evening for five days after court, because eCourts can take a few days. Then weekly.
  if (passed) return daysBetween(passed, now) <= 5 || since >= 7;
  // With no date to follow, once and then monthly.
  return !open.length && since >= 30;
}
