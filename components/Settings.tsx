'use client';

import { own } from '@/lib/names';
import { latinDigits } from '@/lib/speech';
import { tr, trn, type Lang, type Theme } from '@/lib/i18n';
import { useContext, useEffect, useState } from 'react';
import { endOtherSessions, logout, placeCourt, saveLook, setAutoCheck, setDeleted, setShown, settingsInfo, staffAccess } from '@/app/actions';
import { fileSize, niceDate, rupees } from '@/lib/format';
import { FULL, NEARLY } from '@/lib/load';
import type { Case, Deleted, Result } from '@/lib/types';
import { Alerts, keepAlerts } from './Alerts';
import { useCourtOrder } from './Filters';
import { CourtNos, Courts, Purposes, Room, Icon, Staff } from './ui';

export { keepAlerts };

const NAMES = { case: 'Case', payment: 'Payment', hearing: 'Court date', file: 'File', ruling: 'Rulings', note: 'Note' };

/** How many cases stand in this court or had a date there */
export const usedBy = (cases: Case[], court: string) =>
  cases.filter((c) => [c, ...c.hearings].some((x) => x.court.toLowerCase() === court.toLowerCase())).length;

/** How many court dates have this purpose */
export const datesFor = (cases: Case[], purpose: string) =>
  cases.flatMap((c) => c.hearings).filter((h) => h.purpose.toLowerCase() === purpose.toLowerCase()).length;

/** The language and the colours, for this phone only */
function Look({ lang, theme, say }: { lang: Lang; theme: Theme; say: (text: string) => void }) {
  const [now, setNow] = useState(theme);
  const [busy, setBusy] = useState(false);
  async function language(l: Lang) {
    if (l === lang || busy) return;
    setBusy(true);
    try {
      await saveLook({ lang: l });
      await keepAlerts();
      window.location.reload();
    } catch {
      setBusy(false);
      say(tr('Not saved. Check the internet connection.'));
    }
  }
  async function colours(t: Theme) {
    const before = now;
    const show = (x: Theme) => { setNow(x); if (x) document.documentElement.dataset.theme = x; else delete document.documentElement.dataset.theme; };
    show(t);
    try {
      await saveLook({ theme: t });
    } catch {
      show(before);
      say(tr('Not saved. Check the internet connection.'));
    }
  }
  const themes: [Theme, string][] = [['', tr('Automatic')], ['light', tr('Light')], ['dark', tr('Dark')]];
  return (
    <section className="block">
      <h2>{tr('Language and colours')}</h2>
      <div className="look">
        <div className="segments" role="group" aria-label={tr('Language')}>
          <button lang="en" aria-pressed={lang === 'en'} disabled={busy} onClick={() => language('en')}>English</button>
          <button lang="hi" aria-pressed={lang === 'hi'} disabled={busy} onClick={() => language('hi')}>हिन्दी</button>
        </div>
        <div className="segments" role="group" aria-label={tr('Colours')}>
          {themes.map(([t, name]) => <button key={t} aria-pressed={now === t} onClick={() => colours(t)}>{name}</button>)}
        </div>
        <p className="soft">{tr('Automatic follows the setting of this phone or computer.')}</p>
      </div>
    </section>
  );
}

/** The serial number of a court, saved on Enter or when he goes on */
function CourtNo({ court, no, holder, onAsk, onAsked, send, say }: { court: string; no?: number; /** The other court that has a number */ holder: (no: number) => string | undefined; onAsk: (ask: { title: string; text: string; action: string; onYes: () => void }) => void; onAsked: () => void; send: (change: () => Promise<Result>, done: () => void) => Promise<string | null>; say: (text: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  async function save() {
    if (draft === null) return;
    const next = draft ? Number(draft) : null;
    const put = async (swap: boolean) => {
      const problem = await send(() => placeCourt(court, next, swap), () => say(tr('Order of courts saved')));
      if (problem) say(problem);
    };
    const other = next === null ? undefined : holder(next);
    if (next !== (no ?? null) && other)
      onAsk({
        title: tr('Serial no. {0} is already used', next!),
        text: `${tr('It belongs to {0}. Two courts cannot have the same number.', own(other))} ${no ? tr('If you swap, {0} gets no. {1}.', own(other), no) : tr('If you use it here, {0} will have no number.', own(other))}`,
        action: no ? tr('Swap numbers') : tr('Use it here'),
        onYes: () => { onAsked(); put(true); },
      });
    else if (next !== (no ?? null)) await put(false);
    setDraft(null);
  }
  return (
    <input className="court-no" inputMode="numeric" enterKeyHint="done" autoComplete="off" maxLength={3} placeholder="–" aria-label={tr('Serial no. of {0}', own(court))} data-typed={draft === null ? undefined : ''}
      value={draft ?? no ?? ''} onFocus={(e) => e.target.select()} onChange={(e) => setDraft(latinDigits(e.target.value).replace(/\D/g, ''))} onBlur={save}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
  );
}

/** Only in the Hindi app: the spellings put right by hand */
function Spellings({ list, onOpen }: { list: [string, string][]; onOpen: (word: string) => void }) {
  return (
    <section className="block">
      <div className="heading">
        <h2>{tr('Hindi spelling of names')}</h2>
        <button className="chip" onClick={() => onOpen('')}><Icon name="plus" size={18} />{tr('Correct a name')}</button>
      </div>
      <p className="soft">{tr('Names typed in English are shown in Hindi. If one is spelled wrong, put it right here once.')}</p>
      {list.length > 0 && (
        <ul className="rows">
          {list.map(([word, hindi]) => <li key={word}><button onClick={() => onOpen(word)}><span><b>{hindi}</b><small lang="en">{word}</small></span><Icon name="edit" size={18} /></button></li>)}
        </ul>
      )}
    </section>
  );
}

export function Settings({ spellings, onSpelling, lang, theme, showSerial, onShowSerial, showRulings, onShowRulings, showNotes, onShowNotes, cases, onCourt, onPurpose, onStar, staffOn, onStaffOn, owner, upi, autoCheck, onAutoCheck, alertKey, send, say, onOpen, onAsk, onAsked }: {
  lang: Lang;
  theme: Theme;
  spellings: [string, string][];
  onSpelling: (word: string) => void;
  showSerial: boolean;
  onShowSerial: (on: boolean) => void;
  showRulings: boolean;
  onShowRulings: (on: boolean) => void;
  showNotes: boolean;
  onShowNotes: (on: boolean) => void;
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
  const nos = useContext(CourtNos);
  const { compare } = useCourtOrder();
  const sorted = [...courts].sort(compare);
  const purposes = useContext(Purposes);
  const { stars } = useContext(Room);
  const [leaving, setLeaving] = useState(false);
  const [info, setInfo] = useState<{ deleted: Deleted[]; bytes: number; files: number; limit: number; checks: number; checkNote: string } | null>(null);
  const deleted = info?.deleted.filter((d) => (showRulings || d.kind !== 'ruling') && (showNotes || d.kind !== 'note'));
  const [failed, setFailed] = useState(false);
  const load = () => settingsInfo().then((i) => i && setInfo(i), () => setFailed(true));
  useEffect(() => { if (!staff) load(); }, [staff]);

  async function restore(d: Deleted) {
    const problem = await send(() => setDeleted(d.kind, d.id, false), () => say(tr('Restored')));
    if (problem) say(problem);
    else load();
  }

  async function switchCheck() {
    try {
      await setAutoCheck(!autoCheck);
      onAutoCheck(!autoCheck);
      say(autoCheck ? tr('Automatic court dates are off') : tr('Automatic court dates are on'));
    } catch {
      say(tr('Not saved. Check the internet connection.'));
    }
  }

  async function show(what: 'serial' | 'rulings', on: boolean) {
    try {
      await setShown(what, on);
      if (what === 'serial') onShowSerial(on);
      else onShowRulings(on);
      say(what === 'serial' ? (on ? tr('Serial numbers are shown') : tr('Serial numbers are hidden')) : on ? tr('Rulings are shown') : tr('Rulings are hidden'));
    } catch {
      say(tr('Not saved. Check the internet connection.'));
    }
  }

  const askSwitch = () =>
    autoCheck
      ? switchCheck()
      : onAsk({
          title: tr('Get court dates automatically?'),
          text: tr('CNR numbers are sent to ecourtsindia.com, a private company, and each check uses its credit. Dates can be wrong or late, so keep checking with the court.'),
          action: tr('Turn on'),
          onYes: () => { onAsked(); switchCheck(); },
        });

  async function switchStaff(on: boolean) {
    onAsked();
    try {
      await staffAccess(on);
      onStaffOn(on);
      say(on ? tr('Staff can open the app') : tr('Staff are signed out'));
    } catch {
      say(tr('Not saved. Check the internet connection.'));
    }
  }

  const askStaff = () =>
    staffOn
      ? onAsk({
          title: tr('Turn off the staff login?'),
          text: tr('Staff phones are signed out at once. Nothing they entered is lost.'),
          action: tr('Turn off'),
          onYes: () => switchStaff(false),
        })
      : switchStaff(true);

  const endOthers = () =>
    onAsk({
      title: tr('Sign out other devices?'),
      text: tr('Every other phone and computer will need the PIN again. This one stays signed in.'),
      action: tr('Sign out others'),
      onYes: async () => {
        onAsked();
        try {
          await endOtherSessions();
          await keepAlerts();
          say(tr('Other devices are signed out'));
        } catch {
          say(tr('Not done. Check the internet connection.'));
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
          say(tr('Not logged out. Check the internet connection.'));
        });
      }}>{leaving ? tr('Logging out…') : tr('Log out')}</button>
      <p className="soft">{tr('You will need the PIN to open the app again.')} {tr('Every night at 12 the app logs out by itself on all phones and computers.')}</p>
    </section>
  );

  if (staff)
    return (
      <div className="settings">
        <section className="block">
          <h2>{tr('Staff login')}</h2>
          <p className="soft">{tr('You can add and update cases, court dates and papers.')}</p>
        </section>
        <Look lang={lang} theme={theme} say={say} />
        {lang === 'hi' && <Spellings list={spellings} onOpen={onSpelling} />}
        {logOut}
      </div>
    );

  return (
    <div className="settings columns">
      <section className="block">
        <h2>{tr('You')}</h2>
        <ul className="rows">
          <li><button onClick={() => onOpen('name')}><span><b>{tr('Name')}</b><small>{own(owner) || tr('Not set')}</small></span><Icon name="edit" size={18} /></button></li>
          <li><button onClick={() => onOpen('upi')}><span><b>UPI ID</b><small>{upi || tr('Add it to show a payment QR code')}</small></span><Icon name="edit" size={18} /></button></li>
        </ul>
      </section>

      <Look lang={lang} theme={theme} say={say} />

      {lang === 'hi' && <Spellings list={spellings} onOpen={onSpelling} />}

      <section className="block">
        <h2>{tr('Show or hide')}</h2>
        <ul className="rows split">
          <li>
            <div className="info">
              <b>{showSerial ? tr('Serial numbers are shown') : tr('Serial numbers are hidden')}</b>
              <small>{tr('The number beside each case. Staff never see it.')}</small>
            </div>
            <button className="chip" id="serial-switch" onClick={() => show('serial', !showSerial)}>{showSerial ? tr('Hide') : tr('Show')}</button>
          </li>
          <li>
            <div className="info">
              <b>{showRulings ? tr('Rulings are shown') : tr('Rulings are hidden')}</b>
              <small>{tr('The Rulings tab on your screens. Staff never see it. Hiding deletes nothing.')}</small>
            </div>
            <button className="chip" id="rulings-switch" onClick={() => show('rulings', !showRulings)}>{showRulings ? tr('Hide') : tr('Show')}</button>
          </li>
          <li>
            <div className="info">
              <b>{showNotes ? tr('Kacha diary is shown') : tr('Kacha diary is hidden')}</b>
              <small>{tr('Your rough notes in the Diary. Staff can read them, but not change them. Hiding hides them from staff too, and deletes nothing.')}</small>
            </div>
            <button className="chip" id="notes-switch" onClick={() => onShowNotes(!showNotes)}>{showNotes ? tr('Hide') : tr('Show')}</button>
          </li>
        </ul>
      </section>

      <section className="block">
        <div className="heading">
          <h2>{tr('Courts')}</h2>
          <button className="chip" onClick={() => onCourt(null)}><Icon name="plus" size={18} />{tr('Add court')}</button>
        </div>
        {courts.length ? (
          <>
            <p className="soft purposes-note">{tr('Give each court a serial no. The Diary and the print follow it: court 1 first, then 2. Courts without a number come after, A to Z.')}</p>
            <ul className="rows split">
              {sorted.map((c) => {
                const n = usedBy(cases, c);
                return <li key={c}><CourtNo court={c} no={nos[c.toLowerCase()]} holder={(no) => courts.find((o) => o.toLowerCase() !== c.toLowerCase() && nos[o.toLowerCase()] === no)} onAsk={onAsk} onAsked={onAsked} send={send} say={say} /><button onClick={() => onCourt(c)}><span><b>{own(c)}</b><small>{n ? trn(n, '{0} case', '{0} cases') : tr('No case yet')}</small></span><Icon name="edit" size={18} /></button></li>;
              })}
            </ul>
          </>
        ) : (
          <p className="soft">{tr('Add your courts once. Then choose one from the list in every case and court date.')}</p>
        )}
      </section>

      <section className="block">
        <div className="heading">
          <h2>{tr('Purposes')}</h2>
          <button className="chip" onClick={() => onPurpose(null)}><Icon name="plus" size={18} />{tr('Add purpose')}</button>
        </div>
        {purposes.length > 0 && <p className="soft purposes-note">{tr('Tap the star on the important ones. In the Diary, a day with {0} of them turns orange and with {1} red.', NEARLY, FULL)}</p>}
        {purposes.length ? (
          <ul className="rows split">
            {purposes.map((p) => {
              const n = datesFor(cases, p);
              return <li key={p}><button onClick={() => onPurpose(p)}><span><b>{own(p)}</b>{n > 0 && <small>{trn(n, '{0} court date', '{0} court dates')}</small>}</span><Icon name="edit" size={18} /></button>
                <button className="chip star" aria-pressed={stars.includes(p)} aria-label={tr('{0} is important', own(p))} onClick={() => onStar(p, !stars.includes(p))}><Icon name="star" size={20} /></button></li>;
            })}
          </ul>
        ) : (
          <p className="soft">{tr('Add your usual purposes once. Then choose one from the list in every case and court date.')}</p>
        )}
      </section>

      <section className="block">
        <h2>{tr('Import from eCourts')}</h2>
        <ul className="rows">
          <li><button onClick={() => onOpen('import')}><span><b>{tr('Bring in all your cases')}</b><small>{tr('With CNR, case no. and next date. Do it again any time for new dates.')}</small></span><Icon name="download" size={20} /></button></li>
        </ul>
      </section>

      <Alerts alertKey={alertKey} say={say} />

      <section className="block">
        <h2>{tr('Automatic court dates')}</h2>
        <ul className="rows split">
          <li>
            <div className="info">
              <b>{tr('Next dates from eCourts')}</b>
              <small>
                {autoCheck === null
                  ? tr('Needs a key from ecourtsindia.com, added in Vercel. The same key finds all your cases by your name.')
                  : autoCheck
                    ? tr('On. Cases with a CNR are checked at 8 pm after their court date.')
                    : tr('Looks up the next date at 8 pm after each court date.')}
              </small>
              {autoCheck !== null && !!info?.checks && <small>{trn(info.checks, '{0} check used so far', '{0} checks used so far')}</small>}
              {info?.checkNote && <small className="warn">{tr(info.checkNote)}</small>}
            </div>
            {autoCheck !== null && <button className="chip" onClick={askSwitch}>{autoCheck ? tr('Turn off') : tr('Turn on')}</button>}
          </li>
        </ul>
      </section>

      <section className="block">
        <h2>{tr('Security')}</h2>
        <ul className="rows">
          <li><button onClick={() => onOpen('pin')}><b>{tr('Change PIN')}</b><Icon name="forward" size={18} /></button></li>
          <li><button onClick={endOthers}><b>{tr('Sign out other devices')}</b><Icon name="forward" size={18} /></button></li>
        </ul>
      </section>

      <section className="block">
        <h2>{tr('Staff login')}</h2>
        <ul className="rows split">
          {staffOn !== null && (
            <li>
              <div className="info">
                <b>{staffOn ? tr('Staff can open the app') : tr('Staff login is off')}</b>
                <small>{tr('Staff see cases, court dates and papers. They never see amounts or descriptions, and cannot delete.')}</small>
              </div>
              <button className="chip" onClick={askStaff}>{staffOn ? tr('Turn off') : tr('Turn on')}</button>
            </li>
          )}
          <li><button onClick={() => onOpen('staff')}><b>{staffOn === null ? tr('Set a staff PIN') : tr('Change staff PIN')}</b><Icon name="forward" size={18} /></button></li>
        </ul>
      </section>

      <section className="block">
        <h2>{tr('Download for Excel')}</h2>
        <ul className="rows">
          <li><a href="/api/export" download><b>{tr('Cases and payments')}</b><Icon name="download" size={20} /></a></li>
          <li><a href="/api/export?what=dates" download><b>{tr('Court dates')}</b><Icon name="download" size={20} /></a></li>
        </ul>
      </section>

      {info && (
        <section className="block">
          <h2>{tr('File storage')}</h2>
          <p className="soft">{info.files ? trn(info.files, '{0} file, {1} used of {2} MB.', '{0} files, {1} used of {2} MB.', fileSize(info.bytes), Math.round(info.limit / 1048576)) : tr('Nothing used of {0} MB.', Math.round(info.limit / 1048576))} {tr('Deleted files free their space after 30 days.')}</p>
        </section>
      )}

      <section className="block">
        <h2>{tr('Recently deleted')}</h2>
        {deleted?.length ? (
          <ul className="rows split">
            {deleted.map((d) => (
              <li key={d.kind + d.id}>
                <div className="info"><b>{own(d.title)}</b><small>{[tr(NAMES[d.kind]), niceDate(d.date), !!d.amount && rupees(d.amount)].filter(Boolean).join(' · ')}</small></div>
                <button className="chip" onClick={() => restore(d)} aria-label={tr('Restore {0}', own(d.title))}>{tr('Restore')}</button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="nothing">{failed ? tr('Could not load. Check the internet connection.') : deleted ? tr('Nothing deleted.') : tr('Loading…')}</p>
        )}
      </section>

      {logOut}
    </div>
  );
}
