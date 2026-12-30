'use client';

import { tr } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { saveAlerts, stopAlerts, testAlert } from '@/app/actions';
import { Icon } from './ui';

type State = 'checking' | 'unsupported' | 'blocked' | 'off' | 'on';

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const current = async () => (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription() ?? null;

/** Changing the PIN stops alerts on every phone. This one asks for them again. */
export async function keepAlerts() {
  if (!supported()) return;
  const sub = await current().catch(() => null);
  if (sub) await saveAlerts(sub.toJSON()).catch(() => {});
}

export function Alerts({ alertKey, say }: { alertKey: string; say: (text: string) => void }) {
  const [state, setState] = useState<State>('checking');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!alertKey || !supported()) return setState('unsupported');
    // Ready before he taps, because the iPhone asks for permission only right after a tap.
    navigator.serviceWorker.register('/sw.js')
      .then(current)
      .then((sub) => setState(Notification.permission === 'denied' ? 'blocked' : sub ? 'on' : 'off'))
      .catch(() => setState('unsupported'));
  }, [alertKey]);

  async function turnOn() {
    const allowed = await Notification.requestPermission();
    if (allowed !== 'granted') return setState(allowed === 'denied' ? 'blocked' : 'off');
    const ready = await navigator.serviceWorker.ready;
    const sub = await ready.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: alertKey });
    const r = await saveAlerts(sub.toJSON());
    if (!r.ok) throw new Error(tr(r.error));
    setState('on');
    say(tr('Evening alert is on'));
  }

  async function turnOff() {
    const sub = await current();
    if (sub) {
      await stopAlerts(sub.endpoint);
      await sub.unsubscribe();
    }
    setState('off');
    say(tr('Evening alert is off'));
  }

  async function test() {
    const r = await testAlert();
    say(r.ok ? tr('Sent. It should appear in a few seconds.') : tr(r.error));
  }

  const run = (job: () => Promise<void>) => async () => {
    setBusy(true);
    await job().catch((e) => say(e instanceof Error && e.message ? e.message : tr('Not done. Check the internet connection.')));
    setBusy(false);
  };

  const text = {
    checking: tr('Checking…'),
    unsupported: tr('On iPhone, open the app from its Home Screen icon to turn this on.'),
    blocked: tr('Alerts are blocked. Allow them for Case Diary in the phone’s Settings, under Notifications.'),
    off: tr('Tomorrow’s court list and promised payments, every evening around 8 pm.'),
    on: tr('On. Comes every evening around 8 pm.'),
  }[state];

  return (
    <section className="block">
      <h2>{tr('Evening alert')}</h2>
      <ul className="rows split">
        <li>
          <div className="info"><b>{tr('Tomorrow’s list')}</b><small>{text}</small></div>
          {state === 'off' && <button className="chip" disabled={busy} onClick={run(turnOn)}>{tr('Turn on')}</button>}
          {state === 'on' && <button className="chip" disabled={busy} onClick={run(turnOff)}>{tr('Turn off')}</button>}
        </li>
        {state === 'on' && (
          <li><button disabled={busy} onClick={run(test)}><b>{tr('Send tonight’s alert now')}</b><Icon name="forward" size={18} /></button></li>
        )}
      </ul>
    </section>
  );
}
