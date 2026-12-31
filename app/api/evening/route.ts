import { sendAlert, tomorrowAlert } from '@/lib/alerts';
import { getCases } from '@/lib/data';
import { query } from '@/lib/db';
import { needsCheck } from '@/lib/ecourts';
import { checkCases } from '@/lib/ecourtsindia';
import { clearOldFiles } from '@/lib/files';
import { today } from '@/lib/format';
import { tr } from '@/lib/i18n';
import { own } from '@/lib/names';

export const maxDuration = 300;

/** At most this many paid eCourts checks in one evening */
const NIGHTLY = 20;

/** New dates from eCourts, if he has turned that on. Never stops the alert from going out. */
async function courtNews(now: string): Promise<() => string[]> {
  try {
    const [settings] = await query('select auto_check as on from settings where id=1');
    if (!settings?.on || !process.env.ECOURTS_API_KEY) return () => [];
    const due = (await getCases())
      .filter((c) => needsCheck(c, now))
      .sort((a, b) => (a.ecourtsOn ?? '').localeCompare(b.ecourtsOn ?? ''))
      .slice(0, NIGHTLY);
    if (!due.length) return () => [];
    const { added, stopped } = await checkCases(due, 90000);
    await query('update settings set ecourts_note=$1 where id=1', [stopped ?? '']);
    return () => [
      ...(added.length ? [tr('New date from eCourts: {0}', own(added.join(', ')))] : []),
      ...(stopped ? [tr('Automatic court dates: {0}', tr(stopped))] : []),
    ];
  } catch (error) {
    console.error(error);
    return () => [];
  }
}

/**
 * Runs at 8 pm India time (see vercel.json). On Vercel it has no public address:
 * only the scheduler can start it.
 */
export async function POST(request: Request) {
  const planned = Date.parse(request.headers.get('ce-vssscheduledat') ?? '');
  if (request.headers.get('ce-type') !== 'com.vercel.schedule.v1beta' || Number.isNaN(planned))
    return new Response('Not a schedule', { status: 400 });

  const now = today();
  let sent = 0;
  // Late by hours, "tomorrow" may no longer be true.
  if (Date.now() - planned < 3 * 3600000) {
    // The scheduler may start a run twice. Only the first of the day checks and sends.
    const first = await query(
      'update settings set last_alert_on=$1::date where id=1 and last_alert_on is distinct from $1::date returning id',
      [now],
    );
    if (first.length) {
      const news = await courtNews(now);
      const cases = await getCases();
      sent = await sendAlert(() => tomorrowAlert(cases, now, news));
    }
  }
  const cleared = await clearOldFiles();
  console.log(`Evening run: ${sent} alerts sent, ${cleared} old files cleared`);
  return Response.json({ sent, cleared });
}
