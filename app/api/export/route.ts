import { isOwner } from '@/lib/auth';
import { getCases } from '@/lib/data';
import { showMobile, today } from '@/lib/format';
import type { Case } from '@/lib/types';

// Quotes every cell, and stops Excel from running text that looks like a formula.
const cell = (v: string | number) =>
  typeof v === 'number' ? String(v) : `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;

type Row = (string | number)[];

const courtDates = (cases: Case[]): Row[] => [
  ['Court date', 'Serial no.', 'Case name', 'Court', 'Purpose', 'What happened'],
  ...cases
    .flatMap((c) => c.hearings.map((h) => [h.date, c.id, c.name, h.court, h.purpose, h.outcome]))
    .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
];

function payments(cases: Case[]) {
  const rows: Row[] = [
    ['Serial no.', 'Case name', 'Case date', 'Total amount', 'Received', 'Pending', 'Description', 'Promised date', 'Payment date', 'Payment amount', 'Payment note', 'Client', 'Mobile', 'Mobile 2', 'Mobile 3', 'Case no.', 'CNR'],
  ];
  for (const c of [...cases].reverse()) {
    const start = [c.id, c.name, c.date, c.total || '', c.received, c.total ? c.pending : '', c.description, c.promised ?? ''];
    const payments = [...c.payments].reverse();
    const client = [c.clientName, showMobile(c.mobile), showMobile(c.mobile2), showMobile(c.mobile3), c.caseNo, c.cnr];
    if (!payments.length) rows.push([...start, '', '', '', ...client]);
    // Case totals sit on the first line only, so adding up a column in Excel stays correct.
    payments.forEach((p, i) =>
      rows.push([...(i ? [c.id, c.name, '', '', '', '', '', ''] : start), p.date, p.amount, p.note, ...(i ? client.map(() => '') : client)]),
    );
  }
  return rows;
}

export async function GET(request: Request) {
  if (!(await isOwner())) return Response.redirect(new URL('/login', request.url));
  const dates = new URL(request.url).searchParams.get('what') === 'dates';
  const rows = (dates ? courtDates : payments)(await getCases());
  return new Response('\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${dates ? 'court-dates' : 'cases'}-${today()}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
