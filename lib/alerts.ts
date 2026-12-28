import 'server-only';
import { generateRequestDetails } from 'web-push';
import { query } from './db';
import { addDays } from './format';
import type { Case } from './types';

export type Alert = { title: string; body: string };

const names = (list: Case[]) => {
  const shown = list.slice(0, 4).map((c) => c.name).join(', ');
  return list.length > 4 ? `${shown} and ${list.length - 4} more` : shown;
};

/** What the evening alert says, or null when there is nothing to say. Never shows amounts. */
export function tomorrowAlert(cases: Case[], now: string, news: string[] = []): Alert | null {
  const day = addDays(now, 1);
  const court = cases.filter((c) => c.hearings.some((h) => h.date === day && !h.closed));
  const promised = cases.filter((c) => c.pending > 0 && c.promised === day);
  const missed = cases.flatMap((c) => c.hearings).filter((h) => h.date <= now && !h.closed).length;
  if (!court.length && !promised.length && !missed && !news.length) return null;
  return {
    title: court.length ? `Tomorrow: ${court.length} in court` : 'Tomorrow: no court',
    body: [
      names(court),
      promised.length ? `Payment promised: ${names(promised)}` : '',
      missed ? `Next date not entered for ${missed} court ${missed === 1 ? 'date' : 'dates'}` : '',
      ...news,
    ].filter(Boolean).join('\n'),
  };
}

/** Sends to every phone with alerts on. Returns how many accepted it. */
export async function sendAlert(alert: Alert) {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return 0;
  const subs = await query('select endpoint, p256dh, auth from push_subscriptions');
  const results = await Promise.all(
    subs.map(async (s) => {
      try {
        const r = generateRequestDetails(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(alert),
          {
            TTL: 6 * 3600,
            urgency: 'high',
            vapidDetails: { subject: 'https://ankurcaseledger.vercel.app', publicKey, privateKey },
          },
        );
        const res = await fetch(r.endpoint, {
          method: r.method,
          headers: r.headers as Record<string, string>,
          body: new Uint8Array(r.body as Buffer),
          signal: AbortSignal.timeout(10000),
        });
        // The phone has turned alerts off or removed the app.
        if (res.status === 404 || res.status === 410)
          await query('delete from push_subscriptions where endpoint=$1', [s.endpoint]);
        else if (!res.ok) console.error('Alert refused', res.status, (await res.text()).slice(0, 200));
        return res.ok;
      } catch (error) {
        console.error('Alert failed', error);
        return false;
      }
    }),
  );
  return results.filter(Boolean).length;
}
