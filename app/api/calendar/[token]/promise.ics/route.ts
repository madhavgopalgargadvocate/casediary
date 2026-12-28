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

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const id = readCalendarToken((await params).token);
  const c = id === null ? undefined : (await getCases()).find((x) => x.id === id);
  if (!c?.promised) return new Response('This calendar link has expired. Please open it again from the app.', { status: 404 });

  const day = c.promised.replaceAll('-', '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Case Ledger//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:case-${c.id}-${day}@case-ledger`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    // 10:00 to 10:30 am in India
    `DTSTART:${day}T043000Z`,
    `DTEND:${day}T050000Z`,
    // The amount stays out of the title, which shows on the lock screen.
    `SUMMARY:${escape(`Payment promised: ${c.name}`)}`,
    `DESCRIPTION:${escape(`Pending ${rupees(c.pending)}\n${new URL(request.url).origin}/?case=${c.id}`)}`,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Payment promised today',
    'TRIGGER:PT0S',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return new Response(lines.map(fold).join('\r\n') + '\r\n', {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="promise.ics"',
      'Cache-Control': 'no-store',
    },
  });
}
