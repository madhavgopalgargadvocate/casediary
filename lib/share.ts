import { niceDate, rupees } from './format';
import type { Case } from './types';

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
