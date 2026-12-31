import 'server-only';
import { generateRequestDetails } from 'web-push';
import { query } from './db';
import { addDays } from './format';
import { getSpellings } from './data';
import { own, setSpellings } from './names';
import { setLang, tr, trn } from './i18n';
import type { Case } from './types';

export type Alert = { title: string; body: string };

const names = (list: Case[]) => {
  const shown = list.slice(0, 4).map((c) => own(c.name)).join(', ');
  return list.length > 4 ? tr('{0} and {1} more', shown, list.length - 4) : shown;
};

/** What the evening alert says, or null when there is nothing to say. Never shows amounts. */
export function tomorrowAlert(cases: Case[], now: string, news: () => string[] = () => []): Alert | null {
  const day = addDays(now, 1);
  const court = cases.filter((c) => c.hearings.some((h) => h.date === day && !h.closed));
  const promised = cases.filter((c) => c.pending > 0 && c.promised === day);
  const missed = cases.flatMap((c) => c.hearings).filter((h) => h.date <= now && !h.closed).length;
  if (!court.length && !promised.length && !missed && !news().length) return null;
  return {
    title: court.length ? tr('Tomorrow: {0} in court', court.length) : tr('Tomorrow: no court'),
    body: [
      names(court),
      promised.length ? tr('Payment promised: {0}', names(promised)) : '',
      missed ? trn(missed, 'Next date not entered for {0} court date', 'Next date not entered for {0} court dates') : '',
      ...news(),
    ].filter(Boolean).join('\n'),
  };
}

/** Sends to every phone with alerts on. Returns how many accepted it. */
export async function sendAlert(make: () => Alert | null) {
  // Each phone gets it in its own language
  setSpellings(await getSpellings());
  const texts = { en: '', hi: '' };
  for (const l of ['en', 'hi'] as const) {
    setLang(l);
    const alert = make();
    texts[l] = alert ? JSON.stringify(alert) : '';
  }
  setLang('en');
  if (!texts.en) return 0;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return 0;
  const subs = await query('select endpoint, p256dh, auth, lang from push_subscriptions');
  const results = await Promise.all(
    subs.map(async (s) => {
      try {
        const r = generateRequestDetails(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          texts[s.lang === 'hi' ? 'hi' : 'en'],
          {
            TTL: 6 * 3600,
            urgency: 'high',
            vapidDetails: { subject: 'https://mscasediary.vercel.app', publicKey, privateKey },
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
