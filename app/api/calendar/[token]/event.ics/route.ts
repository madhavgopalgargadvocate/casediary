import { readCalendarToken } from '@/lib/auth';
import { getCases } from '@/lib/data';
import { rupees } from '@/lib/format';

const escape = (text: string) =>
  text.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');

/** Calendar files allow 75 bytes a line. Longer lines continue after a space. */
function fold(line: string) {
  let out = '';
  let size = 0;
  for (const char of line) {
    const bytes = Buffer.byteLength(char);
    if (size + bytes > 75) {
      out += '\r\n ';
      size = 1;
    }
    out += char;
    size += bytes;
  }
  return out;
}

/** An event from 10:00 to 10:30 am in India, with alerts */
function event(e: { uid: string; day: string; title: string; place?: string; notes: string[]; alerts: string[] }) {
  const day = e.day.replaceAll('-', '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Case Ledger//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.uid}-${day}@case-ledger`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART:${day}T043000Z`,
    `DTEND:${day}T050000Z`,
    `SUMMARY:${escape(e.title)}`,
    ...(e.place ? [`LOCATION:${escape(e.place)}`] : []),
    `DESCRIPTION:${escape(e.notes.filter(Boolean).join('\n'))}`,
    'TRANSP:TRANSPARENT',
    ...e.alerts.flatMap((before) => [
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escape(e.title)}`,
      `TRIGGER:${before}`,
      'END:VALARM',
    ]),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
}

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const target = await readCalendarToken((await params).token);
  const cases = target ? await getCases() : [];
  const link = (id: number) => `${new URL(request.url).origin}/?case=${id}`;
  let lines: string[] | undefined;

  if (target?.kind === 'p') {
    const c = cases.find((x) => x.id === target.id);
    if (c?.promised)
      lines = event({
        uid: `case-${c.id}`,
        day: c.promised,
        // The amount stays out of the title, which shows on the lock screen.
        title: `Payment promised: ${c.name}`,
        notes: [`Pending ${rupees(c.pending)}`, link(c.id)],
        alerts: ['PT0S'],
      });
  } else if (target?.kind === 'h') {
    const c = cases.find((x) => x.hearings.some((h) => h.id === target.id));
    const h = c?.hearings.find((x) => x.id === target.id);
    if (c && h)
      lines = event({
        uid: `hearing-${h.id}`,
        day: h.date,
        title: `Court: ${c.name}`,
        place: h.court,
        notes: [h.purpose, link(c.id)],
        // 8 pm the evening before, and 8 am on the day
        alerts: ['-PT14H', '-PT2H'],
      });
  }
  if (!lines) return new Response('This calendar link has expired. Please open it again from the app.', { status: 404 });

  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="event.ics"',
      'Cache-Control': 'no-store',
    },
  });
}
