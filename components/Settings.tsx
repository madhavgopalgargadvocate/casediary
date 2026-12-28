'use client';

import { useEffect, useState } from 'react';
import { endOtherSessions, logout, setDeleted, settingsInfo } from '@/app/actions';
import { fileSize } from '@/lib/format';
import type { Deleted, Result } from '@/lib/types';
import { Alerts, keepAlerts } from './Alerts';
import { Icon } from './ui';

export { keepAlerts };

export function Settings({ owner, upi, alertKey, send, say, onOpen, onAsk, onAsked }: {
  owner: string;
  upi: string;
  alertKey: string;
  send: (change: () => Promise<Result>, done: () => void) => Promise<string | null>;
  say: (text: string) => void;
  onOpen: (sheet: 'name' | 'pin' | 'upi') => void;
  onAsk: (ask: { title: string; text: string; action: string; onYes: () => void }) => void;
  onAsked: () => void;
}) {
  const [info, setInfo] = useState<{ deleted: Deleted[]; bytes: number; files: number; limit: number } | null>(null);
  const deleted = info?.deleted;
  const [failed, setFailed] = useState(false);
  const load = () => settingsInfo().then((i) => i && setInfo(i), () => setFailed(true));
  useEffect(() => { load(); }, []);

  async function restore(d: Deleted) {
    const problem = await send(() => setDeleted(d.kind, d.id, false), () => say('Restored'));
    if (problem) say(problem);
    else load();
  }

  const endOthers = () =>
    onAsk({
      title: 'Sign out other devices?',
      text: 'Every other phone and computer will need the PIN again. This one stays signed in.',
      action: 'Sign out others',
      onYes: async () => {
        onAsked();
        try {
          await endOtherSessions();
          await keepAlerts();
          say('Other devices are signed out');
        } catch {
          say('Not done. Check the internet connection.');
        }
      },
    });

  return (
    <div className="settings">
      <section className="block">
        <h2>You</h2>
        <ul className="rows">
          <li><button onClick={() => onOpen('name')}><span><b>Name</b><small>{owner || 'Not set'}</small></span><Icon name="edit" size={18} /></button></li>
          <li><button onClick={() => onOpen('upi')}><span><b>UPI ID</b><small>{upi || 'Add it to show a payment QR code'}</small></span><Icon name="edit" size={18} /></button></li>
        </ul>
      </section>

      <Alerts alertKey={alertKey} say={say} />

      <section className="block">
        <h2>Security</h2>
        <ul className="rows">
          <li><button onClick={() => onOpen('pin')}><b>Change PIN</b><Icon name="forward" size={18} /></button></li>
          <li><button onClick={endOthers}><b>Sign out other devices</b><Icon name="forward" size={18} /></button></li>
          <li><button onClick={() => logout()}><b>Lock the app</b><Icon name="forward" size={18} /></button></li>
        </ul>
      </section>

      <section className="block">
        <h2>Download for Excel</h2>
        <ul className="rows">
          <li><a href="/api/export" download><b>Cases and payments</b><Icon name="download" size={20} /></a></li>
          <li><a href="/api/export?what=dates" download><b>Court dates</b><Icon name="download" size={20} /></a></li>
        </ul>
      </section>

      {info && (
        <section className="block">
          <h2>File storage</h2>
          <p className="soft">{info.files ? `${info.files} ${info.files === 1 ? 'file' : 'files'}, ${fileSize(info.bytes)}` : 'Nothing'} used of {Math.round(info.limit / 1048576)} MB. Deleted files free their space after 30 days.</p>
        </section>
      )}

      <section className="block">
        <h2>Recently deleted</h2>
        {deleted?.length ? (
          <ul className="rows split">
            {deleted.map((d) => (
              <li key={d.kind + d.id}>
                <div className="info"><b>{d.title}</b><small>{d.detail}</small></div>
                <button className="chip" onClick={() => restore(d)} aria-label={`Restore ${d.title}`}>Restore</button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="nothing">{failed ? 'Could not load. Check the internet connection.' : deleted ? 'Nothing deleted.' : 'Loading…'}</p>
        )}
      </section>
    </div>
  );
}
