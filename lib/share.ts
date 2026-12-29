import { longDate, niceDate, rupees } from './format';
import type { Case, Hearing } from './types';

// With a mobile number WhatsApp opens that chat. Without one he picks the contact.
const link = (lines: string[], mobile = '') => `https://wa.me/${mobile}?text=${encodeURIComponent(lines.join('\n'))}`;

/** A receipt for one payment. `pending` is what is left after it. */
export function receiptLink(c: Case, p: { amount: number; date: string; note: string }, pending: number, owner: string) {
  return link([
    '*Payment received*',
    `${rupees(p.amount)} on ${niceDate(p.date)}`,
    ...(p.note ? [p.note] : []),
    `For: ${c.name}`,
    ...(c.total ? [pending > 0 ? `Pending: ${rupees(pending)}` : 'Nothing is pending. Thank you.'] : []),
    ...(owner ? ['', owner] : []),
  ], c.mobile);
}

/** Opens WhatsApp with the full statement. He picks the contact and presses send himself. */
export function statementLink(c: Case) {
  return link([
    `*${c.name}*`,
    `Date: ${niceDate(c.date)}`,
    ...(c.total ? [`Total: ${rupees(c.total)}`] : []),
    '',
    ...(c.payments.length
      ? ['Payments received:', ...[...c.payments].reverse().map((p) => `${niceDate(p.date)}: ${rupees(p.amount)}`), '']
      : []),
    `Received: ${rupees(c.received)}`,
    ...(c.total ? [`*Pending: ${rupees(c.pending)}*`] : []),
  ], c.mobile);
}

/** Tells the client the court date. */
export function hearingLink(c: Case, h: Hearing, owner: string) {
  return link([
    'Hello,',
    `The next court date in ${c.name} is *${longDate(h.date)}*.`,
    ...(h.court ? [`Court: ${h.court}`] : []),
    ...(h.purpose ? [`For: ${h.purpose}`] : []),
    ...(owner ? ['', owner] : []),
  ], c.mobile);
}

/** The whole day's list, for a junior or clerk. */
export function dayListLink(day: string, list: { c: Case; h: Hearing }[]) {
  return link([
    `*Court list, ${longDate(day)}*`,
    ...list.flatMap(({ c, h }, i) => ['', `${i + 1}. *${c.name}*`, ...[h.court, h.purpose].filter(Boolean)]),
  ]);
}

export function reminderLink(c: Case, owner: string, upi: string) {
  return link([
    'Hello,',
    `This is a gentle reminder about ${c.name}.`,
    '',
    `Total: ${rupees(c.total)}`,
    `Received: ${rupees(c.received)}`,
    `*Pending: ${rupees(c.pending)}*`,
    ...(c.promised ? [`Promised date: ${niceDate(c.promised)}`] : []),
    '',
    ...(upi ? [`UPI ID: ${upi}`] : []),
    'Kindly arrange the payment. Thank you.',
    ...(owner ? [owner] : []),
  ], c.mobile);
}
