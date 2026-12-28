import { longDate, niceDate, rupees } from './format';
import type { Case, Hearing } from './types';

const link = (lines: string[]) => 'https://wa.me/?text=' + encodeURIComponent(lines.join('\n'));

/** Opens WhatsApp with the full statement. He picks the contact and presses send himself. */
export function statementLink(c: Case) {
  return link([
    `*${c.name}*`,
    `Date: ${niceDate(c.date)}`,
    `Total: ${rupees(c.total)}`,
    '',
    ...(c.payments.length
      ? ['Payments received:', ...[...c.payments].reverse().map((p) => `${niceDate(p.date)}: ${rupees(p.amount)}`), '']
      : []),
    `Received: ${rupees(c.received)}`,
    `*Pending: ${rupees(c.pending)}*`,
  ]);
}

/** Tells the client the court date. */
export function hearingLink(c: Case, h: Hearing, owner: string) {
  return link([
    'Hello,',
    `The next court date in ${c.name} is *${longDate(h.date)}*.`,
    ...(h.court ? [`Court: ${h.court}`] : []),
    ...(h.purpose ? [`For: ${h.purpose}`] : []),
    ...(owner ? ['', owner] : []),
  ]);
}

/** The whole day's list, for a junior or clerk. */
export function dayListLink(day: string, list: { c: Case; h: Hearing }[]) {
  return link([
    `*Court list, ${longDate(day)}*`,
    ...list.flatMap(({ c, h }, i) => ['', `${i + 1}. *${c.name}*`, ...[h.court, h.purpose].filter(Boolean)]),
  ]);
}

export function reminderLink(c: Case, owner: string) {
  return link([
    'Hello,',
    `This is a gentle reminder about ${c.name}.`,
    '',
    `Total: ${rupees(c.total)}`,
    `Received: ${rupees(c.received)}`,
    `*Pending: ${rupees(c.pending)}*`,
    ...(c.promised ? [`Promised date: ${niceDate(c.promised)}`] : []),
    '',
    'Kindly arrange the payment. Thank you.',
    ...(owner ? [owner] : []),
  ]);
}
