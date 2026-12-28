import { sendAlert, tomorrowAlert } from '@/lib/alerts';
import { getCases } from '@/lib/data';
import { query } from '@/lib/db';
import { clearOldFiles } from '@/lib/files';
import { today } from '@/lib/format';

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
    const alert = tomorrowAlert(await getCases(), now);
    // The scheduler may start a run twice. Only the first of the day sends.
    const first = await query(
      'update settings set last_alert_on=$1::date where id=1 and last_alert_on is distinct from $1::date returning id',
      [now],
    );
    if (alert && first.length) sent = await sendAlert(alert);
  }
  const cleared = await clearOldFiles();
  console.log(`Evening run: ${sent} alerts sent, ${cleared} old files cleared`);
  return Response.json({ sent, cleared });
}
