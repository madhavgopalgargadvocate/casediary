'use client';

import { useContext, useEffect, useState } from 'react';
import { endOtherSessions, logout, setAutoCheck, setDeleted, settingsInfo, staffAccess } from '@/app/actions';
import { fileSize } from '@/lib/format';
import { FULL, NEARLY } from '@/lib/load';
import type { Case, Deleted, Result } from '@/lib/types';
import { Alerts, keepAlerts } from './Alerts';
import { Courts, Purposes, Room, Icon, Staff } from './ui';

export { keepAlerts };

/** How many cases stand in this court or had a date there */
export const usedBy = (cases: Case[], court: string) =>
  cases.filter((c) => [c, ...c.hearings].some((x) => x.court.toLowerCase() === court.toLowerCase())).length;

/** How many court dates have this purpose */
export const datesFor = (cases: Case[], purpose: string) =>
  cases.flatMap((c) => c.hearings).filter((h) => h.purpose.toLowerCase() === purpose.toLowerCase()).length;

export function Settings({ cases, onCourt, onPurpose, onStar, staffOn, onStaffOn, owner, upi, autoCheck, onAutoCheck, alertKey, send, say, onOpen, onAsk, onAsked }: {
  cases: Case[];
  /** Opens one court of the list, or a new one */
  onCourt: (court: string | null) => void;
  onPurpose: (purpose: string | null) => void;
  onStar: (purpose: string, on: boolean) => void;
  /** Null until there is a staff PIN */
  staffOn: boolean | null;
  onStaffOn: (on: boolean) => void;
  owner: string;
  upi: string;
  /** Null when the ecourtsindia.com key is missing */
  autoCheck: boolean | null;
  onAutoCheck: (on: boolean) => void;
  alertKey: string;
  send: (change: () => Promise<Result>, done: () => void) => Promise<string | null>;
  say: (text: string) => void;
  onOpen: (sheet: 'name' | 'pin' | 'upi' | 'staff' | 'import') => void;
  onAsk: (ask: { title: string; text: string; action: string; onYes: () => void }) => void;
  onAsked: () => void;
}) {
  const staff = useContext(Staff);
  const courts = useContext(Courts);
  const purposes = useContext(Purposes);
  const { stars } = useContext(Room);
  const [leaving, setLeaving] = useState(false);
  const [info, setInfo] = useState<{ deleted: Deleted[]; bytes: number; files: number; limit: number; checks: number; checkNote: string } | null>(null);
  const deleted = info?.deleted;
  const [failed, setFailed] = useState(false);
  const load = () => settingsInfo().then((i) => i && setInfo(i), () => setFailed(true));
  useEffect(() => { if (!staff) load(); }, [staff]);

  async function restore(d: Deleted) {
    const problem = await send(() => setDeleted(d.kind, d.id, false), () => say('Restored'));
    if (problem) say(problem);
    else load();
  }

  async function switchCheck() {
    try {
      await setAutoCheck(!autoCheck);
      onAutoCheck(!autoCheck);
      say(autoCheck ? 'Automatic court dates are off' : 'Automatic court dates are on');
    } catch {
      say('Not saved. Check the internet connection.');
    }
  }

  const askSwitch = () =>
    autoCheck
      ? switchCheck()
      : onAsk({
          title: 'Get court dates automatically?',
          text: 'CNR numbers are sent to ecourtsindia.com, a private company, and each check uses its credit. Dates can be wrong or late, so keep checking with the court.',
          action: 'Turn on',
          onYes: () => { onAsked(); switchCheck(); },
        });

  async function switchStaff(on: boolean) {
    onAsked();
    try {
      await staffAccess(on);
      onStaffOn(on);
      say(on ? 'Staff can open the app' : 'Staff are signed out');
    } catch {
      say('Not saved. Check the internet connection.');
    }
  }

  const askStaff = () =>
    staffOn
      ? onAsk({
          title: 'Turn off the staff login?',
          text: 'Staff phones are signed out at once. Nothing they entered is lost.',
          action: 'Turn off',
          onYes: () => switchStaff(false),
        })
      : switchStaff(true);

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

  const logOut = (
    <section className="block logout">
      <button className="button quiet danger" disabled={leaving} onClick={() => {
        setLeaving(true);
        logout().catch((e) => {
          // Next also reports the move to the PIN screen this way.
          if (String(e?.digest).startsWith('NEXT_REDIRECT')) return;
          setLeaving(false);
          say('Not logged out. Check the internet connection.');
        });
      }}>{leaving ? 'Logging out…' : 'Log out'}</button>
      <p className="soft">You will need the PIN to open the app again.</p>
    </section>
  );

  if (staff)
    return (
      <div className="settings">
        <section className="block">
          <h2>Staff login</h2>
          <p className="soft">You can add and update cases, court dates and papers.</p>
        </section>
        {logOut}
      </div>
    );

  return (
    <div className="settings columns">
      <section className="block">
        <h2>You</h2>
        <ul className="rows">
          <li><button onClick={() => onOpen('name')}><span><b>Name</b><small>{owner || 'Not set'}</small></span><Icon name="edit" size={18} /></button></li>
          <li><button onClick={() => onOpen('upi')}><span><b>UPI ID</b><small>{upi || 'Add it to show a payment QR code'}</small></span><Icon name="edit" size={18} /></button></li>
        </ul>
      </section>

      <section className="block">
        <div className="heading">
          <h2>Courts</h2>
          <button className="chip" onClick={() => onCourt(null)}><Icon name="plus" size={18} />Add court</button>
        </div>
        {courts.length ? (
          <ul className="rows">
            {courts.map((c) => {
              const n = usedBy(cases, c);
              return <li key={c}><button onClick={() => onCourt(c)}><span><b>{c}</b><small>{n ? `${n} ${n === 1 ? 'case' : 'cases'}` : 'No case yet'}</small></span><Icon name="edit" size={18} /></button></li>;
            })}
          </ul>
        ) : (
          <p className="soft">Add your courts once. Then choose one from the list in every case and court date.</p>
        )}
      </section>

      <section className="block">
        <div className="heading">
          <h2>Purposes</h2>
          <button className="chip" onClick={() => onPurpose(null)}><Icon name="plus" size={18} />Add purpose</button>
        </div>
        {purposes.length > 0 && <p className="soft purposes-note">Tap the star on the important ones. In the Diary, a day with {NEARLY} of them turns orange and with {FULL} red.</p>}
        {purposes.length ? (
          <ul className="rows split">
            {purposes.map((p) => {
              const n = datesFor(cases, p);
              return <li key={p}><button onClick={() => onPurpose(p)}><span><b>{p}</b>{n > 0 && <small>{n} court {n === 1 ? 'date' : 'dates'}</small>}</span><Icon name="edit" size={18} /></button>
                <button className="chip star" aria-pressed={stars.includes(p)} aria-label={`${p} is important`} onClick={() => onStar(p, !stars.includes(p))}><Icon name="star" size={20} /></button></li>;
            })}
          </ul>
        ) : (
          <p className="soft">Add your usual purposes once. Then choose one from the list in every case and court date.</p>
        )}
      </section>

      <section className="block">
        <h2>Import from eCourts</h2>
        <ul className="rows">
          <li><button onClick={() => onOpen('import')}><span><b>Bring in all your cases</b><small>With CNR, case no. and next date. Do it again any time for new dates.</small></span><Icon name="download" size={20} /></button></li>
        </ul>
      </section>

      <Alerts alertKey={alertKey} say={say} />

      <section className="block">
        <h2>Automatic court dates</h2>
        <ul className="rows split">
          <li>
            <div className="info">
              <b>Next dates from eCourts</b>
              <small>
                {autoCheck === null
                  ? 'Needs a key from ecourtsindia.com, added in Vercel. The same key finds all your cases by your name.'
                  : autoCheck
                    ? 'On. Cases with a CNR are checked at 8 pm after their court date.'
                    : 'Looks up the next date at 8 pm after each court date.'}
              </small>
              {autoCheck !== null && !!info?.checks && <small>{info.checks} {info.checks === 1 ? 'check' : 'checks'} used so far</small>}
              {info?.checkNote && <small className="warn">{info.checkNote}</small>}
            </div>
            {autoCheck !== null && <button className="chip" onClick={askSwitch}>{autoCheck ? 'Turn off' : 'Turn on'}</button>}
          </li>
        </ul>
      </section>

      <section className="block">
        <h2>Security</h2>
        <ul className="rows">
          <li><button onClick={() => onOpen('pin')}><b>Change PIN</b><Icon name="forward" size={18} /></button></li>
          <li><button onClick={endOthers}><b>Sign out other devices</b><Icon name="forward" size={18} /></button></li>
        </ul>
      </section>

      <section className="block">
        <h2>Staff login</h2>
        <ul className="rows split">
          {staffOn !== null && (
            <li>
              <div className="info">
                <b>{staffOn ? 'Staff can open the app' : 'Staff login is off'}</b>
                <small>Staff see cases, court dates and papers. They never see amounts or descriptions, and cannot delete.</small>
              </div>
              <button className="chip" onClick={askStaff}>{staffOn ? 'Turn off' : 'Turn on'}</button>
            </li>
          )}
          <li><button onClick={() => onOpen('staff')}><b>{staffOn === null ? 'Set a staff PIN' : 'Change staff PIN'}</b><Icon name="forward" size={18} /></button></li>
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

      {logOut}
    </div>
  );
}
