import type { Case, Hearing } from './types';

/** Court dates with a starred purpose on one day: up to three are fine, four are orange, five are red. */
export const NEARLY = 4;
export const FULL = 5;

export const isStar = (stars: string[], purpose: string) => {
  const p = purpose.trim().toLowerCase();
  return !!p && stars.some((s) => s.toLowerCase() === p);
};

/** The important court dates of a day, leaving out one that is being changed */
export const important = (cases: Case[], stars: string[], day: string, except?: number) =>
  cases.flatMap((c) => c.hearings.filter((h) => h.date === day && h.id !== except && isStar(stars, h.purpose)).map((h) => ({ c, h })));

export const loadOf = (n: number): '' | 'nearly' | 'full' => (n >= FULL ? 'full' : n >= NEARLY ? 'nearly' : '');

/**
 * Whether to ask before a court date is saved: when the day is full with it.
 * One that is there already asks only when it becomes important.
 */
export function overfills(cases: Case[], stars: string[], day: string, purpose: string, old?: Pick<Hearing, 'id' | 'date' | 'purpose'>) {
  const star = isStar(stars, purpose);
  if (old?.date === day && (!star || isStar(stars, old.purpose))) return false;
  return important(cases, stars, day, old?.id).length + (star ? 1 : 0) >= FULL;
}

/** The due list: dates that have passed, still open, with no later date for the case. The oldest first. */
export const dueDates = (cases: Case[], now: string) =>
  cases
    .flatMap((c) => c.hearings.filter((h) => h.date < now && !h.closed && !c.hearings.some((x) => x.date > h.date)).map((h) => ({ c, h })))
    .sort((a, b) => a.h.date.localeCompare(b.h.date) || a.h.id - b.h.id);
