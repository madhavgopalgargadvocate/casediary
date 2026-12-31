import { tr } from './i18n.ts';
import { own } from './names.ts';
import { longDate, niceDate, rupees } from './format';
import type { Case, Hearing } from './types';

// With a mobile number WhatsApp opens that chat. Without one he picks the contact.
const link = (lines: string[], mobile = '') => `https://wa.me/${mobile}?text=${encodeURIComponent(lines.join('\n'))}`;

/** A receipt for one payment. `pending` is what is left after it. */
export function receiptLink(c: Case, p: { amount: number; date: string; note: string }, pending: number, owner: string) {
  return link([
    tr('*Payment received*'),
    tr('{0} on {1}', rupees(p.amount), niceDate(p.date)),
    ...(p.note ? [own(p.note)] : []),
    tr('For: {0}', own(c.name)),
    ...(c.total ? [pending > 0 ? tr('Pending: {0}', rupees(pending)) : tr('Nothing is pending. Thank you.')] : []),
    ...(owner ? ['', own(owner)] : []),
  ], c.mobile);
}

/** Opens WhatsApp with the full statement. He picks the contact and presses send himself. */
export function statementLink(c: Case) {
  return link([
    `*${own(c.name)}*`,
    tr('Date: {0}', niceDate(c.date)),
    ...(c.total ? [tr('Total: {0}', rupees(c.total))] : []),
    '',
    ...(c.payments.length
      ? [tr('Payments received:'), ...[...c.payments].reverse().map((p) => `${niceDate(p.date)}: ${rupees(p.amount)}`), '']
      : []),
    tr('Received: {0}', rupees(c.received)),
    ...(c.total ? [tr('*Pending: {0}*', rupees(c.pending))] : []),
  ], c.mobile);
}

/** Tells the client the court date. */
export function hearingLink(c: Case, h: Hearing, owner: string) {
  return link([
    tr('Hello,'),
    tr('The next court date in {0} is *{1}*.', own(c.name), longDate(h.date)),
    ...(h.court ? [tr('Court: {0}', own(h.court))] : []),
    ...(h.purpose ? [tr('For: {0}', own(h.purpose))] : []),
    ...(owner ? ['', own(owner)] : []),
  ], c.mobile);
}

/** The whole day's list, for a junior or clerk. */
export function dayListLink(day: string, list: { c: Case; h: Hearing }[]) {
  return link([
    tr('*Court list, {0}*', longDate(day)),
    ...list.flatMap(({ c, h }, i) => ['', `${i + 1}. *${own(c.name)}*`, ...[h.court, h.purpose].filter(Boolean).map(own)]),
  ]);
}

export function reminderLink(c: Case, owner: string, upi: string) {
  return link([
    tr('Hello,'),
    tr('This is a gentle reminder about {0}.', own(c.name)),
    '',
    tr('Total: {0}', rupees(c.total)),
    tr('Received: {0}', rupees(c.received)),
    tr('*Pending: {0}*', rupees(c.pending)),
    ...(c.promised ? [tr('Promised date: {0}', niceDate(c.promised))] : []),
    '',
    ...(upi ? [tr('UPI ID: {0}', upi)] : []),
    tr('Kindly arrange the payment. Thank you.'),
    ...(owner ? [own(owner)] : []),
  ], c.mobile);
}
