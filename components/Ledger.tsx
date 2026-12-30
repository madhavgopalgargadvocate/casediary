'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { calendarLink, checkEcourts, refresh, removeCourt, removePurpose, starPurpose, setDeleted, useEcourtsDate as takeEcourtsDate } from '@/app/actions';
import { hourNow, longDate, niceDate, rupees, today } from '@/lib/format';
import type { Case, CaseFile, Hearing, Kind, Payment, Result, Role } from '@/lib/types';
import { important, overfills } from '@/lib/load';
import { CaseDetail } from './CaseDetail';
import { CasesTab } from './CasesTab';
import { prepareFile } from '@/lib/compress';
import { receiptLink } from '@/lib/share';
import { CaseSheet, CloseSheet, CollectSheet, CourtSheet, FileSheet, HearingSheet, NameSheet, newKey, PaymentSheet, PinSheet, PromiseSheet, PurposeSheet, StaffPinSheet, UpiSheet } from './Forms';
import { ImportSheet } from './ImportSheet';
import { Diary, type DiaryFilter } from './Diary';
import { Overview } from './Overview';
import { datesFor, keepAlerts, Settings, usedBy } from './Settings';
import { Confirm, Courts, HideAmounts, Icon, Purposes, Room, Staff } from './ui';

type Open =
  | { sheet: 'case'; item?: Case; more?: boolean }
  | { sheet: 'payment'; of: Case; item?: Payment; start?: number }
  | { sheet: 'promise'; of: Case }
  | { sheet: 'hearing'; of?: Case; item?: Hearing; day?: string }
  | { sheet: 'close'; of: Case; item: Hearing }
  | { sheet: 'file'; file: CaseFile }
  | { sheet: 'collect'; of: Case }
  | { sheet: 'court'; court: string | null }
  | { sheet: 'purpose'; purpose: string | null }
  | { sheet: 'import' }
  | { sheet: 'upi' }
  | { sheet: 'name' }
  | { sheet: 'pin' }
  | { sheet: 'staff' }
  | null;

type Ask = { title: string; text: string; action: string; onYes: () => void; onNo?: () => void } | null;

const TABS = { cases: 'Cases', diary: 'Diary', overview: 'Overview', settings: 'Settings' };
type Tab = keyof typeof TABS;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Something is typed in the diary list and not saved yet */
const typing = () => !!document.querySelector('.next-form[data-typed]');

type Toast = { text: string; undo?: () => void; link?: { label: string; href: string }; n: number } | null;

const greeting = () => {
  const h = hourNow();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export function Ledger({ initial, initialCourts, initialPurposes, initialStars, profile, alertKey, version }: {
  initial: Case[];
  initialCourts: string[];
  initialPurposes: string[];
  initialStars: string[];
  profile: { role: Role; name: string; upi: string; autoCheck: boolean | null; staffOn: boolean | null };
  alertKey: string;
  /** Changes with every update of the app */
  version: string;
}) {
  const [cases, setCases] = useState(initial);
  const [courts, setCourts] = useState(initialCourts);
  const [purposes, setPurposes] = useState(initialPurposes);
  const [stars, setStars] = useState(initialStars);
  const [diaryFilter, setDiaryFilter] = useState<DiaryFilter>({ court: '', sort: '' });
  const [overviewCourt, setOverviewCourt] = useState('');
  const [owner, setOwner] = useState(profile.name);
  const [upi, setUpi] = useState(profile.upi);
  const staff = profile.role === 'staff';
  const [staffOn, setStaffOn] = useState(profile.staffOn);
  const [autoCheck, setAutoCheck] = useState(profile.autoCheck);
  const [ask, setAsk] = useState<Ask>(null);
  const [diaryDay, setDiaryDay] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [hidden, setHidden] = useState(false);

  // The address holds the current screen, so the iPhone's swipe-back works.
  // Kept here as well, because Next misses a change made in the first moment after opening.
  const [search, setSearch] = useState(useSearchParams().toString());
  const params = new URLSearchParams(search);
  const asked = params.get('tab') ?? '';
  const tab: Tab = Object.hasOwn(TABS, asked) && !(staff && asked === 'overview') ? (asked as Tab) : 'cases';
  const current = cases.find((c) => c.id === Number(params.get('case')));
  const listScroll = useRef(0);
  const pushed = useRef(false);

  const urlOf = (t: Tab) => (t === 'cases' ? '/' : `/?tab=${t}`);
  const tabUrl = urlOf(tab);
  function go(how: 'pushState' | 'replaceState', url: string) {
    window.history[how](null, '', url);
    setSearch(url.split('?')[1] ?? '');
  }
  function openCase(id: number) {
    listScroll.current = window.scrollY;
    pushed.current = true;
    go('pushState', `${tabUrl}${tab === 'cases' ? '?' : '&'}case=${id}`);
  }
  function closeCase() {
    if (pushed.current) window.history.back();
    else go('replaceState', tabUrl);
    pushed.current = false;
  }
  function showTab(next: Tab) {
    pushed.current = false;
    listScroll.current = 0;
    go('replaceState', urlOf(next));
    window.scrollTo(0, 0);
  }

  const currentId = current?.id;
  useLayoutEffect(() => {
    window.scrollTo(0, currentId ? 0 : listScroll.current);
  }, [currentId]);

  const busy = useRef(false);
  busy.current = !!(open || ask);

  useEffect(() => {
    setHidden(localStorage.getItem('hide-amounts') === '1');
    // An app left open for days must not show old figures.
    const onShow = () => {
      if (document.visibilityState !== 'visible') return;
      refresh().then((r) => { if (r?.ok) { setCases(r.cases); if (r.courts) setCourts(r.courts); if (r.purposes) setPurposes(r.purposes); if (r.stars) setStars(r.stars); } }).catch(() => {});
      // After an update the app loads itself again, but never while something is being typed.
      fetch('/api/version', { cache: 'no-store' })
        .then(async (r) => {
          const latest = r.ok ? await r.text() : '';
          if (latest && latest !== version && !busy.current && !typing()) window.location.reload();
        })
        .catch(() => {});
    };
    const onBack = () => setSearch(window.location.search);
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('popstate', onBack);
    return () => {
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('popstate', onBack);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo || toast.link ? 7000 : 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const say = (text: string, undo?: () => void, link?: { label: string; href: string }) => setToast({ text, undo, link, n: Date.now() });

  async function send(change: () => Promise<Result>, done: (id?: number) => void) {
    try {
      const r = await change();
      if (!r) return null; // signed out, the PIN screen is opening
      if (!r.ok) return r.error;
      setCases(r.cases);
      if (r.courts) setCourts(r.courts);
      if (r.purposes) setPurposes(r.purposes);
      if (r.stars) setStars(r.stars);
      done(r.id);
      return null;
    } catch {
      return 'Not saved. Check the internet connection and try again.';
    }
  }

  function askDelete(kind: Kind, id: number) {
    const c = cases.find((x) => (kind === 'case' ? x.id === id : [...x.payments, ...x.hearings].some((y) => y.id === id)));
    const p = kind === 'payment' ? cases.flatMap((x) => x.payments).find((x) => x.id === id) : undefined;
    const h = kind === 'hearing' ? cases.flatMap((x) => x.hearings).find((x) => x.id === id) : undefined;
    const f = kind === 'file' ? cases.flatMap((x) => x.files).find((x) => x.id === id) : undefined;
    const back = 'You can bring it back from Settings.';
    setAsk({
      action: 'Delete',
      onYes: () => remove(kind, id),
      ...(kind === 'case'
        ? {
            title: `Delete ${c?.name ?? 'this case'}?`,
            text: `This also removes its ${count(c?.payments.length ?? 0, 'payment', 'payments')}, ${count(c?.hearings.length ?? 0, 'court date', 'court dates')} and ${count(c?.files.length ?? 0, 'file', 'files')}. ${back}`,
          }
        : p
          ? { title: 'Delete this payment?', text: `${hidden ? 'The payment' : rupees(p.amount)} received on ${niceDate(p.date)}. ${back}` }
          : f
            ? { title: `Delete ${f.name}?`, text: 'You can bring it back from Settings for 30 days. After that it is erased.' }
          : { title: 'Delete this court date?', text: `${h ? longDate(h.date) : ''}. ${back}` }),
    });
  }

  async function remove(kind: Kind, id: number) {
    setAsk(null);
    setOpen(null);
    const error = await send(() => setDeleted(kind, id, true), () => {
      if (kind === 'case') closeCase();
      say({ case: 'Case deleted', payment: 'Payment deleted', hearing: 'Court date deleted', file: 'File deleted' }[kind], async () => {
        const problem = await send(() => setDeleted(kind, id, false), () => say('Restored'));
        if (problem) say(problem);
      });
    });
    if (error) say(error);
  }

  async function dropCourt(court: string) {
    setOpen(null);
    const problem = await send(() => removeCourt(court), () => say('Court removed'));
    if (problem) say(problem);
  }

  /** Asks before a day gets too many important cases. */
  const askRoom: React.ContextType<typeof Room>['ask'] = (day, purpose, old) => {
    if (day < today() || !overfills(cases, stars, day, purpose, old)) return Promise.resolve(true);
    const there = important(cases, stars, day, old?.id);
    const names = there.slice(0, 5).map((e) => e.c.name).join(', ');
    return new Promise((answer) => {
      const end = (yes: boolean) => () => { setAsk(null); answer(yes); };
      setAsk({
        title: 'Your diary is full',
        text: `${longDate(day)} already has ${there.length} important cases: ${names}${there.length > 5 ? ' and more' : ''}. Do you really want to add this one?`,
        action: 'Add anyway',
        onYes: end(true),
        onNo: end(false),
      });
    });
  };

  async function star(purpose: string, on: boolean) {
    const problem = await send(() => starPurpose(purpose, on), () => say(on ? `${purpose} is marked important` : `${purpose} is not marked now`));
    if (problem) say(problem);
  }

  async function dropPurpose(purpose: string) {
    setOpen(null);
    const problem = await send(() => removePurpose(purpose), () => say('Purpose removed'));
    if (problem) say(problem);
  }

  async function addFiles(caseId: number, files: File[]) {
    let saved = 0;
    for (const file of files) {
      try {
        const body = await prepareFile(file);
        const photo = body !== file;
        const name = photo ? `Photo ${niceDate(today())}${files.length > 1 ? ` (${saved + 1})` : ''}` : file.name.replace(/\.pdf$/i, '');
        const key = newKey();
        const upload = () =>
          fetch(`/api/files?${new URLSearchParams({ case: String(caseId), key, name })}`, { method: 'POST', body })
            .then((r) => r.json() as Promise<Result>);
        const problem = await send(upload, () => { saved++; });
        if (problem) return say(problem);
      } catch (error) {
        return say(error instanceof Error ? error.message : 'This file could not be added.');
      }
    }
    say(count(saved, 'file added', 'files added'));
  }

  async function addToCalendar(kind: 'promise' | 'hearing', id: number) {
    try {
      const link = await calendarLink(kind, id);
      if (link) window.location.assign(link);
    } catch {
      say('Could not open the calendar. Check the internet connection.');
    }
  }

  // The plus button adds what the screen is about.
  function add() {
    if (tab === 'diary' && cases.length) setOpen({ sheet: 'hearing', day: diaryDay ?? undefined });
    else setOpen({ sheet: 'case' });
  }

  const toggleHidden = () => {
    localStorage.setItem('hide-amounts', hidden ? '0' : '1');
    setHidden(!hidden);
  };

  const close = () => setOpen(null);

  return (
    <Staff value={staff}>
    <Courts value={courts}>
    <Purposes value={purposes}>
    <Room value={{ stars, ask: askRoom }}>
    <HideAmounts value={hidden}>
      <header className="topbar">
        {current ? (
          <button className="text-button" onClick={closeCase}><Icon name="back" />{TABS[tab]}</button>
        ) : (
          <div>
            <p suppressHydrationWarning>{greeting()}{staff ? ', Staff' : owner && `, ${owner.split(' ')[0]}`}</p>
            <h1>{TABS[tab]}</h1>
          </div>
        )}
        <span className="topbar-end">
          {!staff && <button className="icon-button" onClick={toggleHidden} aria-pressed={hidden} aria-label="Hide amounts">
            <Icon name={hidden ? 'eyeOff' : 'eye'} />
          </button>}
          {current && <button className="text-button" onClick={() => setOpen({ sheet: 'case', item: current })}>Edit</button>}
        </span>
      </header>

      <main>
        {current ? (
          <CaseDetail canCheck={autoCheck !== null}
            onCheck={async () => {
              const problem = await send(() => checkEcourts(current.id), () => say('eCourts checked'));
              if (problem) say(problem);
            }}
            onUseEcourts={async () => {
              const problem = await send(() => takeEcourtsDate(current.id), () => say('Court date changed'));
              if (problem) say(problem);
            }}
            key={current.id} item={current} owner={owner} say={say}
            onEditDetails={() => setOpen({ sheet: 'case', item: current, more: true })}
            onCollect={() => setOpen(upi ? { sheet: 'collect', of: current } : { sheet: 'upi' })}
            onAddFiles={(files) => addFiles(current.id, files)}
            onOpenFile={(file) => setOpen({ sheet: 'file', file })}
            onEdit={() => setOpen({ sheet: 'case', item: current })}
            onDelete={() => askDelete('case', current.id)}
            onAddHearing={() => setOpen({ sheet: 'hearing', of: current })}
            onEditHearing={(item) => setOpen({ sheet: 'hearing', of: current, item })}
            onCloseHearing={(item) => setOpen({ sheet: 'close', of: current, item })}
            onAddPayment={() => setOpen({ sheet: 'payment', of: current })}
            onPromise={() => setOpen({ sheet: 'promise', of: current })}
            onCalendar={addToCalendar}
            onEditPayment={(item) => setOpen({ sheet: 'payment', of: current, item })} />
        ) : tab === 'overview' ? (
          <Overview cases={cases} court={overviewCourt} onCourt={setOverviewCourt} owner={owner} upi={upi} onOpen={openCase} />
        ) : tab === 'diary' ? (
          <Diary cases={cases} filter={diaryFilter} onFilter={setDiaryFilter} picked={diaryDay} send={send} onPick={setDiaryDay} onOpen={openCase} onAdd={add}
            onChanged={(moved) => say(moved ? `Moved to ${longDate(moved)}` : 'Court date saved')}
            onNext={(next) => say(`Next date ${longDate(next)}`)}
            onClose={(of, item) => setOpen({ sheet: 'close', of, item })} />
        ) : tab === 'settings' ? (
          <Settings cases={cases} onCourt={(court) => setOpen({ sheet: 'court', court })} onPurpose={(purpose) => setOpen({ sheet: 'purpose', purpose })} onStar={star} staffOn={staffOn} onStaffOn={setStaffOn} owner={owner} upi={upi} autoCheck={autoCheck} onAutoCheck={setAutoCheck} alertKey={alertKey} send={send} say={say} onOpen={(sheet) => setOpen({ sheet })} onAsk={setAsk} onAsked={() => setAsk(null)} />
        ) : null}
        {/* Stays mounted, so the search text survives opening a case */}
        <div hidden={!!current || tab !== 'cases'}>
          <CasesTab cases={cases} onOpen={openCase} onAdd={() => setOpen({ sheet: 'case' })} onImport={() => setOpen({ sheet: 'import' })} />
        </div>
      </main>

        {/* Inside a case a phone hides this. A laptop keeps it at the side. */}
        <nav className={`tabbar${staff ? ' staff' : ''}${current ? ' in-case' : ''}`} aria-label="Main">
          <button aria-current={tab === 'cases' ? 'page' : undefined} onClick={() => showTab('cases')}>
            <Icon name="cases" />Cases
          </button>
          <button aria-current={tab === 'diary' ? 'page' : undefined} onClick={() => showTab('diary')}>
            <Icon name="diary" />Diary
          </button>
          <button className="add" onClick={add} aria-label={tab === 'diary' && cases.length ? 'New court date' : 'New case'}><Icon name="plus" size={28} /></button>
          {!staff && <button aria-current={tab === 'overview' ? 'page' : undefined} onClick={() => showTab('overview')}>
            <Icon name="overview" />Overview
          </button>}
          <button aria-current={tab === 'settings' ? 'page' : undefined} onClick={() => showTab('settings')}>
            <Icon name="settings" />Settings
          </button>
        </nav>

      <div className={current ? 'toast low' : 'toast'} role="status">
        {toast && (
          <div key={toast.n}>
            {toast.text}
            {toast.undo && <button onClick={() => { setToast(null); toast.undo?.(); }}>Undo</button>}
            {toast.link && <a href={toast.link.href} target="_blank" rel="noreferrer">{toast.link.label}</a>}
          </div>
        )}
      </div>

      {open?.sheet === 'case' && (
        <CaseSheet item={open.item} more={open.more} send={send}
          finder={autoCheck === null ? undefined : { owner, cnrs: cases.map((c) => c.cnr).filter(Boolean) }} onClose={close}
          onDelete={() => open.item && askDelete('case', open.item.id)}
          onSaved={(id) => {
            close();
            say('Case saved');
            if (!open.item && id) openCase(id);
          }} />
      )}
      {open?.sheet === 'payment' && (
        <PaymentSheet of={open.of} item={open.item} start={open.start} owner={owner} send={send} onClose={close}
          onDelete={() => open.item && askDelete('payment', open.item.id)}
          onSaved={(paid, pending) => {
            close();
            say('Payment saved', undefined, { label: 'Send receipt', href: receiptLink(open.of, paid, pending, owner) });
          }} />
      )}
      {open?.sheet === 'promise' && (
        <PromiseSheet of={open.of} send={send} onClose={close}
          onSaved={() => { close(); say('Promised date saved'); }} />
      )}
      {open?.sheet === 'hearing' && (
        <HearingSheet cases={cases} of={open.of} item={open.item} day={open.day} send={send} onClose={close}
          onDelete={() => open.item && askDelete('hearing', open.item.id)}
          onSaved={() => { close(); say('Court date saved'); }} />
      )}
      {open?.sheet === 'close' && (
        <CloseSheet cases={cases} of={open.of} item={open.item} send={send} onClose={close}
          onSaved={(next) => { close(); say(next ? `Next date ${longDate(next)}` : 'Saved'); }} />
      )}
      {open?.sheet === 'file' && (
        <FileSheet file={open.file} send={send} onClose={close}
          onDelete={() => askDelete('file', open.file.id)}
          onSaved={() => { close(); say('File saved'); }} />
      )}
      {open?.sheet === 'collect' && (
        <CollectSheet of={open.of} upi={upi} name={owner} onClose={close}
          onReceived={(start) => setOpen({ sheet: 'payment', of: open.of, start })} />
      )}
      {open?.sheet === 'court' && (
        <CourtSheet court={open.court} used={open.court ? usedBy(cases, open.court) : 0} send={send} onClose={close}
          onDelete={() => open.court && dropCourt(open.court)}
          onSaved={() => { close(); say('Court saved'); }} />
      )}
      {open?.sheet === 'purpose' && (
        <PurposeSheet purpose={open.purpose} used={open.purpose ? datesFor(cases, open.purpose) : 0} send={send} onClose={close}
          onDelete={() => open.purpose && dropPurpose(open.purpose)}
          onSaved={() => { close(); say('Purpose saved'); }} />
      )}
      {open?.sheet === 'import' && (
        <ImportSheet cases={cases} owner={owner} canFind={autoCheck !== null} send={send} onClose={close} onSaved={(text) => { close(); say(text); }} />
      )}
      {open?.sheet === 'upi' && (
        <UpiSheet upi={upi} onClose={close} onSaved={(u) => { setUpi(u); close(); say('UPI ID saved'); }} />
      )}
      {open?.sheet === 'name' && (
        <NameSheet name={owner} onClose={close} onSaved={(n) => { setOwner(n); close(); say('Name saved'); }} />
      )}
      {open?.sheet === 'pin' && (
        <PinSheet onClose={close} onSaved={() => { close(); say('PIN changed'); keepAlerts(); }} />
      )}
      {open?.sheet === 'staff' && (
        <StaffPinSheet onClose={close} onSaved={() => { setStaffOn(true); close(); say('Staff PIN saved'); }} />
      )}
      {ask && <Confirm {...ask} onNo={ask.onNo ?? (() => setAsk(null))} />}
    </HideAmounts>
    </Room>
    </Purposes>
    </Courts>
    </Staff>
  );
}
