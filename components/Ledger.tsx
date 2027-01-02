'use client';

import { own } from '@/lib/names';
import { setLang, tr, trn, type Lang, type Theme } from '@/lib/i18n';
import { useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { calendarLink, checkEcourts, refresh, removeCourt, removePurpose, starPurpose, setShown, setDeleted, useEcourtsDate as takeEcourtsDate } from '@/app/actions';
import { hourNow, longDate, niceDate, rupees, today } from '@/lib/format';
import type { Case, CaseFile, Hearing, Kind, Note, Payment, Result, Role } from '@/lib/types';
import { setSpellings } from '@/lib/names';
import { dueDates, important, overfills } from '@/lib/load';
import { CaseDetail } from './CaseDetail';
import { CasesTab } from './CasesTab';
import { prepareFile } from '@/lib/compress';
import { receiptLink } from '@/lib/share';
import { CaseSheet, CloseSheet, CollectSheet, CourtSheet, FileSheet, HearingSheet, NameSheet, newKey, PaymentSheet, PinSheet, PromiseSheet, PurposeSheet, SpellingSheet, StaffPinSheet, UpiSheet } from './Forms';
import { ImportSheet } from './ImportSheet';
import { Diary, type DiaryFilter } from './Diary';
import { Overview } from './Overview';
import { DueList } from './DueList';
import { Kacha, NoteSheet } from './Kacha';
import { CaseRulings, Rulings } from './Rulings';
import { datesFor, keepAlerts, Settings, usedBy } from './Settings';
import { Confirm, CourtNos, Courts, HideAmounts, Icon, Purposes, Room, Staff } from './ui';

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
  | { sheet: 'spelling'; word: string }
  | { sheet: 'note'; note?: Note }
  | { sheet: 'import' }
  | { sheet: 'upi' }
  | { sheet: 'name' }
  | { sheet: 'pin' }
  | { sheet: 'staff' }
  | null;

type Ask = { title: string; text: string; action: string; onYes: () => void; onNo?: () => void } | null;

const TABS = { cases: 'Cases', diary: 'Diary', rulings: 'Rulings', overview: 'Overview', settings: 'Settings' };
type Tab = keyof typeof TABS;

/** Something is typed in the diary list and not saved yet */
const typing = () => !!document.querySelector('main [data-typed]');

type Toast = { text: string; undo?: () => void; link?: { label: string; href: string }; n: number } | null;

const greeting = () => {
  const h = hourNow();
  return h < 12 ? tr('Good morning') : h < 17 ? tr('Good afternoon') : tr('Good evening');
};

export function Ledger({ lang, theme, initialSpellings, initial, initialCourts, initialCourtNos, initialPurposes, initialStars, initialNotes, profile, alertKey, left, version }: {
  lang: Lang;
  theme: Theme;
  initialSpellings: [string, string][];
  initial: Case[];
  initialCourts: string[];
  initialCourtNos: Record<string, number>;
  initialPurposes: string[];
  initialStars: string[];
  initialNotes: Note[];
  profile: { role: Role; name: string; upi: string; autoCheck: boolean | null; staffOn: boolean | null; showSerial: boolean; showRulings: boolean; showNotes: boolean; ai: boolean };
  alertKey: string;
  /** Milliseconds until the login ends at midnight, by the server's clock */
  left: number;
  /** Changes with every update of the app */
  version: string;
}) {
  setLang(lang);
  const [spellings, setSpellingList] = useState(initialSpellings);
  setSpellings(spellings);
  const [allCases, setCases] = useState(initial);
  const [showSerial, setShowSerial] = useState(profile.showSerial);
  const [showRulings, setShowRulings] = useState(profile.showRulings);
  const [showNotes, setShowNotes] = useState(profile.showNotes);
  const [notes, setNotes] = useState(initialNotes);
  const [diaryView, setDiaryView] = useState<'diary' | 'due' | 'kacha'>('diary');
  const view = diaryView === 'kacha' && !showNotes ? 'diary' : diaryView;
  // Without its number a case looks as it does for staff, on every screen and in the search
  const cases = useMemo(() => (showSerial ? allCases : allCases.map((c) => ({ ...c, no: 0 }))), [allCases, showSerial]);
  const [courts, setCourts] = useState(initialCourts);
  const [courtNos, setCourtNos] = useState(initialCourtNos);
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
  const tab: Tab = Object.hasOwn(TABS, asked) && !(staff && asked === 'overview') && (showRulings || asked !== 'rulings') ? (asked as Tab) : 'cases';
  const current = cases.find((c) => c.id === Number(params.get('case')));
  const reading = !current && tab === 'rulings' ? Number(params.get('doc')) || 0 : 0;
  const [rulingsChanged, setRulingsChanged] = useState(0);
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
  /** Opens a file of rulings at one place. Moving on inside it keeps the way back to the results. */
  function read(doc: number, at?: number) {
    if (!reading) { listScroll.current = window.scrollY; pushed.current = true; }
    go(reading ? 'replaceState' : 'pushState', `/?tab=rulings&doc=${doc}${at === undefined ? '' : `&at=${at}`}`);
  }
  function showTab(next: Tab) {
    pushed.current = false;
    listScroll.current = 0;
    go('replaceState', urlOf(next));
    window.scrollTo(0, 0);
  }

  const currentId = current?.id ?? (reading ? `doc${reading}` : undefined);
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
      refresh().then((r) => { if (r?.ok) { setCases(r.cases); if (r.courts) setCourts(r.courts); if (r.courtNos) setCourtNos(r.courtNos); if (r.purposes) setPurposes(r.purposes); if (r.stars) setStars(r.stars); if (r.notes) setNotes(r.notes); } }).catch(() => {});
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

  // At midnight the cases leave the screen and the PIN is asked again.
  useEffect(() => {
    const end = Date.now() + left;
    const leave = () => { if (Date.now() >= end) window.location.reload(); };
    const t = setTimeout(() => window.location.reload(), left + 1000);
    // A phone that slept through midnight
    document.addEventListener('visibilitychange', leave);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', leave); };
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
      if (!r.ok) return tr(r.error);
      setCases(r.cases);
      if (r.courts) setCourts(r.courts);
      if (r.courtNos) setCourtNos(r.courtNos);
      if (r.purposes) setPurposes(r.purposes);
      if (r.stars) setStars(r.stars);
      if (r.notes) setNotes(r.notes);
      done(r.id);
      return null;
    } catch {
      return tr('Not saved. Check the internet connection and try again.');
    }
  }

  function askDelete(kind: Kind, id: number) {
    const c = cases.find((x) => (kind === 'case' ? x.id === id : [...x.payments, ...x.hearings].some((y) => y.id === id)));
    const p = kind === 'payment' ? cases.flatMap((x) => x.payments).find((x) => x.id === id) : undefined;
    const h = kind === 'hearing' ? cases.flatMap((x) => x.hearings).find((x) => x.id === id) : undefined;
    const f = kind === 'file' ? cases.flatMap((x) => x.files).find((x) => x.id === id) : undefined;
    const back = tr('You can bring it back from Settings.');
    setAsk({
      action: tr('Delete'),
      onYes: () => remove(kind, id),
      ...(kind === 'case'
        ? {
            title: tr('Delete {0}?', own(c?.name ?? '')),
            text: `${tr('This also removes its payments ({0}), court dates ({1}) and files ({2}).', c?.payments.length, c?.hearings.length, c?.files.length)} ${back}`,
          }
        : p
          ? { title: tr('Delete this payment?'), text: `${tr('{0} received on {1}.', hidden ? tr('The payment') : rupees(p.amount), niceDate(p.date))} ${back}` }
          : f
            ? { title: tr('Delete {0}?', own(f.name)), text: tr('You can bring it back from Settings for 30 days. After that it is erased.') }
          : { title: tr('Delete this court date?'), text: `${h ? longDate(h.date) : ''}. ${back}` }),
    });
  }

  async function remove(kind: Kind, id: number) {
    setAsk(null);
    setOpen(null);
    const error = await send(() => setDeleted(kind, id, true), () => {
      if (kind === 'case') closeCase();
      say({ case: tr('Case deleted'), payment: tr('Payment deleted'), hearing: tr('Court date deleted'), file: tr('File deleted'), ruling: tr('File deleted'), note: tr('Note deleted') }[kind], async () => {
        const problem = await send(() => setDeleted(kind, id, false), () => { say(tr('Restored')); setRulingsChanged((n) => n + 1); });
        if (problem) say(problem);
      });
      if (kind === 'ruling') { if (reading) closeCase(); setRulingsChanged((n) => n + 1); }
    });
    if (error) say(error);
  }

  /** Shows or hides the kacha diary. While hidden its notes are not on this phone either. */
  async function showKacha(on: boolean) {
    try {
      await setShown('notes', on);
      if (on) await send(() => refresh(), () => {});
      else setNotes([]);
      setShowNotes(on);
      if (on) say(tr('Kacha diary is shown'));
      else { setDiaryView('diary'); say(tr('Kacha diary is hidden. Show it again in Settings.'), () => showKacha(true)); }
    } catch {
      say(tr('Not saved. Check the internet connection.'));
    }
  }

  async function dropCourt(court: string) {
    setOpen(null);
    const problem = await send(() => removeCourt(court), () => say(tr('Court removed')));
    if (problem) say(problem);
  }

  /** Asks before a day gets too many important cases. */
  const askRoom: React.ContextType<typeof Room>['ask'] = (day, purpose, old) => {
    if (day < today() || !overfills(cases, stars, day, purpose, old)) return Promise.resolve(true);
    const there = important(cases, stars, day, old?.id);
    const names = there.slice(0, 5).map((e) => own(e.c.name)).join(', ');
    return new Promise((answer) => {
      const end = (yes: boolean) => () => { setAsk(null); answer(yes); };
      setAsk({
        title: tr('Your diary is full'),
        text: tr('{0} already has {1} important cases: {2}. Do you really want to add this one?', longDate(day), there.length, names + (there.length > 5 ? tr(' and more') : '')),
        action: tr('Add anyway'),
        onYes: end(true),
        onNo: end(false),
      });
    });
  };

  async function star(purpose: string, on: boolean) {
    const problem = await send(() => starPurpose(purpose, on), () => say(on ? tr('{0} is marked important', own(purpose)) : tr('{0} is not marked now', own(purpose))));
    if (problem) say(problem);
  }

  async function dropPurpose(purpose: string) {
    setOpen(null);
    const problem = await send(() => removePurpose(purpose), () => say(tr('Purpose removed')));
    if (problem) say(problem);
  }

  async function addFiles(caseId: number, files: File[]) {
    let saved = 0;
    for (const file of files) {
      try {
        const body = await prepareFile(file);
        const photo = body !== file;
        const name = photo ? tr('Photo {0}', niceDate(today())) + (files.length > 1 ? ` (${saved + 1})` : '') : file.name.replace(/\.pdf$/i, '');
        const key = newKey();
        const upload = () =>
          fetch(`/api/files?${new URLSearchParams({ case: String(caseId), key, name })}`, { method: 'POST', body })
            .then((r) => r.json() as Promise<Result>);
        const problem = await send(upload, () => { saved++; });
        if (problem) return say(problem);
      } catch (error) {
        return say(error instanceof Error ? error.message : tr('This file could not be added.'));
      }
    }
    say(trn(saved, '{0} file added', '{0} files added'));
  }

  async function addToCalendar(kind: 'promise' | 'hearing', id: number) {
    try {
      const link = await calendarLink(kind, id);
      if (link) window.location.assign(link);
    } catch {
      say(tr('Could not open the calendar. Check the internet connection.'));
    }
  }

  // The plus button adds what the screen is about.
  function add() {
    if (tab === 'rulings') document.getElementById('word-file')?.click();
    else if (tab === 'diary' && view === 'kacha' && !staff) setOpen({ sheet: 'note' });
    else if (tab === 'diary' && cases.length) setOpen({ sheet: 'hearing', day: diaryDay ?? undefined });
    else setOpen({ sheet: 'case' });
  }

  const due = tab === 'diary' ? dueDates(cases, today()).length : 0;

  const toggleHidden = () => {
    localStorage.setItem('hide-amounts', hidden ? '0' : '1');
    setHidden(!hidden);
  };

  const close = () => setOpen(null);

  return (
    <Staff value={staff}>
    <Courts value={courts}>
    <CourtNos value={courtNos}>
    <Purposes value={purposes}>
    <Room value={{ stars, ask: askRoom }}>
    <HideAmounts value={hidden}>
      <header className="topbar">
        {current || reading ? (
          <button className="text-button" onClick={closeCase}><Icon name="back" />{tr(TABS[tab])}</button>
        ) : (
          <div>
            <p suppressHydrationWarning>{greeting()}{staff ? tr(', Staff') : owner && `, ${own(owner.split(' ')[0])}`}</p>
            <h1>{tr(TABS[tab])}</h1>
          </div>
        )}
        <span className="topbar-end">
          {!staff && <button className="icon-button" onClick={toggleHidden} aria-pressed={hidden} aria-label={tr('Hide amounts')}>
            <Icon name={hidden ? 'eyeOff' : 'eye'} />
          </button>}
          {current && <button className="text-button" onClick={() => setOpen({ sheet: 'case', item: current })}>{tr('Edit')}</button>}
        </span>
      </header>

      <main>
        {current ? (
          <CaseDetail rulings={profile.ai && showRulings && <CaseRulings item={current} changed={rulingsChanged} onRead={read} onAll={() => { listScroll.current = window.scrollY; pushed.current = true; go('pushState', '/?tab=rulings'); window.scrollTo(0, 0); }} />} canCheck={autoCheck !== null}
            onCheck={async () => {
              const problem = await send(() => checkEcourts(current.id), () => say(tr('eCourts checked')));
              if (problem) say(problem);
            }}
            onUseEcourts={async () => {
              const problem = await send(() => takeEcourtsDate(current.id), () => say(tr('Court date changed')));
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
          <>
          <div className="views segments on-cover">
            <button aria-pressed={view === 'diary'} onClick={() => setDiaryView('diary')}>{tr('Diary')}</button>
            <button aria-pressed={view === 'due'} onClick={() => setDiaryView('due')}>{tr('Due list')}{due > 0 && ` (${due})`}</button>
            {showNotes && <button aria-pressed={view === 'kacha'} onClick={() => setDiaryView('kacha')}>{tr('Kacha diary')}</button>}
          </div>
          {view === 'due' ? (
            <DueList cases={cases} send={send} onOpen={openCase} onNext={(next) => say(tr('Next date {0}', longDate(next)))} onClose={(of, item) => setOpen({ sheet: 'close', of, item })} />
          ) : view === 'kacha' ? (
            <Kacha notes={notes} staff={staff} onNote={(note) => setOpen({ sheet: 'note', note })} onHide={() => showKacha(false)} />
          ) : <Diary cases={cases} filter={diaryFilter} onFilter={setDiaryFilter} picked={diaryDay} send={send} onPick={setDiaryDay} onOpen={openCase} onAdd={add}
            say={say}
            onNext={(next) => say(tr('Next date {0}', longDate(next)))}
            onClose={(of, item) => setOpen({ sheet: 'close', of, item })} />}
          </>
        ) : tab === 'rulings' ? (
          <Rulings doc={reading} at={params.has('at') ? Number(params.get('at')) : null} changed={rulingsChanged} say={say} onRead={read} onAsk={setAsk} onAsked={() => setAsk(null)}
            onDelete={(file) => setAsk({ title: tr('Delete {0}?', own(file.name)), text: tr('Its rulings will no longer be found. You can bring it back from Settings, or add the new file.'), action: tr('Delete'), onYes: () => remove('ruling', file.id) })} />
        ) : tab === 'settings' ? (
          <Settings spellings={spellings} onSpelling={(word) => setOpen({ sheet: 'spelling', word })} lang={lang} theme={theme} showSerial={showSerial} onShowSerial={setShowSerial} showRulings={showRulings} onShowRulings={setShowRulings} showNotes={showNotes} onShowNotes={showKacha} cases={cases} onCourt={(court) => setOpen({ sheet: 'court', court })} onPurpose={(purpose) => setOpen({ sheet: 'purpose', purpose })} onStar={star} staffOn={staffOn} onStaffOn={setStaffOn} owner={owner} upi={upi} autoCheck={autoCheck} onAutoCheck={setAutoCheck} alertKey={alertKey} send={send} say={say} onOpen={(sheet) => setOpen({ sheet })} onAsk={setAsk} onAsked={() => setAsk(null)} />
        ) : null}
        {/* Stays mounted, so the search text survives opening a case */}
        <div hidden={!!current || tab !== 'cases'}>
          <CasesTab active={!current && tab === 'cases'} cases={cases} onOpen={openCase} onAdd={() => setOpen({ sheet: 'case' })} onImport={() => setOpen({ sheet: 'import' })} />
        </div>
      </main>

        {/* Inside a case a phone hides this. A laptop keeps it at the side. */}
        <nav className={`tabbar${staff ? ' staff' : showRulings ? '' : ' no-rulings'}${current || reading ? ' in-case' : ''}`} aria-label={tr('Main')}>
          <button aria-current={tab === 'cases' ? 'page' : undefined} onClick={() => showTab('cases')}>
            <Icon name="cases" />{tr('Cases')}
          </button>
          <button aria-current={tab === 'diary' ? 'page' : undefined} onClick={() => showTab('diary')}>
            <Icon name="diary" />{tr('Diary')}
          </button>
          <button className="add" onClick={add} aria-label={tab === 'rulings' ? tr('Add Word file') : tab === 'diary' && view === 'kacha' && !staff ? tr('New note') : tab === 'diary' && cases.length ? tr('New court date') : tr('New case')}><Icon name="plus" size={28} /></button>
          {showRulings && <button aria-current={tab === 'rulings' ? 'page' : undefined} onClick={() => showTab('rulings')}>
            <Icon name="book" />{tr('Rulings')}
          </button>}
          {!staff && <button aria-current={tab === 'overview' ? 'page' : undefined} onClick={() => showTab('overview')}>
            <Icon name="overview" />{tr('Overview')}
          </button>}
          <button aria-current={tab === 'settings' ? 'page' : undefined} onClick={() => showTab('settings')}>
            <Icon name="settings" />{tr('Settings')}
          </button>
        </nav>

      <div className={current || reading ? 'toast low' : 'toast'} role="status">
        {toast && (
          <div key={toast.n}>
            {toast.text}
            {toast.undo && <button onClick={() => { setToast(null); toast.undo?.(); }}>{tr('Undo')}</button>}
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
            say(tr('Case saved'));
            if (!open.item && id) openCase(id);
          }} />
      )}
      {open?.sheet === 'payment' && (
        <PaymentSheet of={open.of} item={open.item} start={open.start} owner={owner} send={send} onClose={close}
          onDelete={() => open.item && askDelete('payment', open.item.id)}
          onSaved={(paid, pending) => {
            close();
            say(tr('Payment saved'), undefined, { label: tr('Send receipt'), href: receiptLink(open.of, paid, pending, owner) });
          }} />
      )}
      {open?.sheet === 'promise' && (
        <PromiseSheet of={open.of} send={send} onClose={close}
          onSaved={() => { close(); say(tr('Promised date saved')); }} />
      )}
      {open?.sheet === 'hearing' && (
        <HearingSheet cases={cases} of={open.of} item={open.item} day={open.day} send={send} onClose={close}
          onDelete={() => open.item && askDelete('hearing', open.item.id)}
          onSaved={() => { close(); say(tr('Court date saved')); }} />
      )}
      {open?.sheet === 'close' && (
        <CloseSheet cases={cases} of={open.of} item={open.item} send={send} onClose={close}
          onSaved={(next) => { close(); say(next ? tr('Next date {0}', longDate(next)) : tr('Saved')); }} />
      )}
      {open?.sheet === 'file' && (
        <FileSheet file={open.file} send={send} onClose={close}
          onDelete={() => askDelete('file', open.file.id)}
          onSaved={() => { close(); say(tr('File saved')); }} />
      )}
      {open?.sheet === 'collect' && (
        <CollectSheet of={open.of} upi={upi} name={owner} onClose={close}
          onReceived={(start) => setOpen({ sheet: 'payment', of: open.of, start })} />
      )}
      {open?.sheet === 'court' && (
        <CourtSheet court={open.court} used={open.court ? usedBy(cases, open.court) : 0} send={send} onClose={close}
          onDelete={() => open.court && dropCourt(open.court)}
          onSaved={() => { close(); say(tr('Court saved')); }} />
      )}
      {open?.sheet === 'purpose' && (
        <PurposeSheet purpose={open.purpose} used={open.purpose ? datesFor(cases, open.purpose) : 0} send={send} onClose={close}
          onDelete={() => open.purpose && dropPurpose(open.purpose)}
          onSaved={() => { close(); say(tr('Purpose saved')); }} />
      )}
      {open?.sheet === 'spelling' && (
        <SpellingSheet word={open.word} onClose={close} onSaved={(list) => { setSpellingList(list); close(); say(tr('Spelling saved')); }} />
      )}
      {open?.sheet === 'note' && (
        <NoteSheet note={open.note} send={send} onClose={close} onDelete={() => open.note && remove('note', open.note.id)}
          onSaved={() => { close(); say(tr('Note saved')); }} />
      )}
      {open?.sheet === 'import' && (
        <ImportSheet cases={cases} owner={owner} canFind={autoCheck !== null} send={send} onClose={close} onSaved={(text) => { close(); say(text); }} />
      )}
      {open?.sheet === 'upi' && (
        <UpiSheet upi={upi} onClose={close} onSaved={(u) => { setUpi(u); close(); say(tr('UPI ID saved')); }} />
      )}
      {open?.sheet === 'name' && (
        <NameSheet name={owner} onClose={close} onSaved={(n) => { setOwner(n); close(); say(tr('Name saved')); }} />
      )}
      {open?.sheet === 'pin' && (
        <PinSheet onClose={close} onSaved={() => { close(); say(tr('PIN changed')); keepAlerts(); }} />
      )}
      {open?.sheet === 'staff' && (
        <StaffPinSheet onClose={close} onSaved={() => { setStaffOn(true); close(); say(tr('Staff PIN saved')); }} />
      )}
      {ask && <Confirm {...ask} onNo={ask.onNo ?? (() => setAsk(null))} />}
    </HideAmounts>
    </Room>
    </Purposes>
    </CourtNos>
    </Courts>
    </Staff>
  );
}
