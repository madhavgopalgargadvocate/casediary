import { daysBetween } from './format.ts';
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

const words = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().replace(/^-+$/, '').slice(0, max) : '';

/** Reads the case detail answer of ecourtsindia.com. Null when it is for another case or unreadable. */
export function readCourtAnswer(data: any, cnr: string, now: string): CourtAnswer | null {
  const c = data?.courtCaseData;
  if (!c || c.cnr !== cnr) return null;
  const status = words(c.caseStatus, 40).toUpperCase();
  const given = String(c.nextHearingDate ?? data.entityInfo?.nextDateOfHearing ?? '').slice(0, 10);
  // A finished case may still carry its last date here, so only today or later counts.
  const next = status !== 'DISPOSED' && /^\d{4}-\d\d-\d\d$/.test(given) && given >= now ? given : null;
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
