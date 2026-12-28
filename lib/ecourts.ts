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
