import { isSignedIn } from '@/lib/auth';
import { getCases } from '@/lib/data';
import { today } from '@/lib/format';

// Quotes every cell, and stops Excel from running text that looks like a formula.
const cell = (v: string | number) =>
  typeof v === 'number' ? String(v) : `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;

export async function GET(request: Request) {
  if (!(await isSignedIn())) return Response.redirect(new URL('/login', request.url));
  const rows: (string | number)[][] = [
    ['Serial no.', 'Case name', 'Case date', 'Total amount', 'Received', 'Pending', 'Description', 'Promised date', 'Payment date', 'Payment amount', 'Payment note'],
  ];
  for (const c of (await getCases()).reverse()) {
    const start = [c.id, c.name, c.date, c.total, c.received, c.pending, c.description, c.promised ?? ''];
    const payments = [...c.payments].reverse();
    if (!payments.length) rows.push([...start, '', '', '']);
    // Case totals sit on the first line only, so adding up a column in Excel stays correct.
    payments.forEach((p, i) =>
      rows.push([...(i ? [c.id, c.name, '', '', '', '', '', ''] : start), p.date, p.amount, p.note]),
    );
  }
  return new Response('\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="cases-${today()}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
