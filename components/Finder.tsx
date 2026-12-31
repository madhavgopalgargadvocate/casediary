'use client';

import { own as shown } from '@/lib/names';
import { tr } from '@/lib/i18n';
import { useEffect, useRef, useState } from 'react';
import { findByCnr, findCases, findStates } from '@/app/actions';
import type { CourtDetails, FoundCase, SearchBy } from '@/lib/ecourts';
import { cleanCnr, longDate } from '@/lib/format';
import { Field, Icon } from './ui';

export type Filled = CourtDetails & { cnr: string; /** The party he appears for, when eCourts names him */ client: string };

type By = SearchBy | 'cnr';

const LABELS: Record<By, string> = { party: 'Party name', advocate: 'Advocate name', number: 'Case no.', cnr: 'CNR no.' };
const PLACE = 'court-place';

/** Every word of his name is among the words of one of the advocates. */
const names = (advocates: string[], owner: string) => {
  const words = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const own = words(owner);
  return own.length > 1 && advocates.some((a) => own.every((w) => words(a).includes(w)));
};

/** The state and district to search in. The last ones are remembered on this phone. */
export function usePlace(open: boolean, onError: (text: string) => void) {
  const [states, setStates] = useState<[string, string][]>([]);
  const [state, setState] = useState('');
  const [district, setDistrict] = useState('');
  useEffect(() => {
    if (!open || states.length) return;
    try {
      const place = JSON.parse(localStorage.getItem(PLACE) ?? '{}');
      setState(String(place.state ?? ''));
      setDistrict(String(place.district ?? ''));
    } catch { /* nothing remembered */ }
    findStates().then((r) => { if (r?.ok) setStates(r.data); else if (r) onError(tr(r.error)); }, () => {});
  }, [open]);
  const place = { state, district: state ? district.trim() : '' };
  return {
    place,
    remember: () => { try { localStorage.setItem(PLACE, JSON.stringify(place)); } catch { /* private browsing */ } },
    fields: (
      <>
        <Field label={tr('State')}>
          <select value={state} onChange={(e) => { setState(e.target.value); setDistrict(''); }}>
            <option value="">{tr('All India')}</option>
            {states.map(([code, name]) => <option key={code} value={code}>{shown(name)}</option>)}
          </select>
        </Field>
        {state && (
          <Field label={tr('District (optional)')}>
            <input value={district} onChange={(e) => setDistrict(e.target.value)} maxLength={60} autoComplete="off" autoCapitalize="words" enterKeyHint="search" />
          </Field>
        )}
      </>
    ),
  };
}

/** Finds a case on eCourts and hands over its details. Nothing is saved from here. */
export function Finder({ owner, cnrs, own, start, onFill }: {
  owner: string;
  /** Already in the app */
  cnrs: string[];
  /** The CNR of the case being edited */
  own?: string;
  /** A party already typed in the form */
  start: string;
  onFill: (f: Filled) => void;
}) {
  const [open, setOpen] = useState(false);
  const [by, setBy] = useState<By>('party');
  const [text, setText] = useState('');
  const [running, setRunning] = useState(true);
  const [found, setFound] = useState<{ cases: FoundCase[]; more: boolean; page: number } | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const working = useRef(false);

  const { place, remember, fields } = usePlace(open, setError);

  function choose(next: By) {
    // His own name is ready for finding all his cases.
    if (next === 'advocate' && (!text || text === start)) setText(owner);
    else if (by === 'advocate' && text === owner) setText('');
    setBy(next);
    setFound(null);
    setError('');
  }

  /** One request at a time, so a double tap is not paid for twice */
  async function work(what: string, job: () => Promise<string | null>) {
    if (working.current) return;
    working.current = true;
    setBusy(what);
    setError('');
    const problem = await job().catch(() => tr('Check the internet connection and try again.'));
    working.current = false;
    setBusy('');
    if (problem) setError(problem);
  }

  const take = (cnr: string) => work(cnr, async () => {
    const r = await findByCnr(cnr);
    if (!r) return null;
    if (!r.ok) return tr(r.error);
    const f = r.data;
    const client = names(f.advocates[0], owner) ? f.parties[0] : names(f.advocates[1], owner) ? f.parties[1] : '';
    onFill({ ...f, cnr: cleanCnr(cnr)!, client });
    setDone([tr('Filled in from eCourts.'), !f.next && tr('It gives no coming date.'), !f.fresh && tr('eCourts was slow, so this may be a few days old.'), tr('Check it, then tap Save.')].filter(Boolean).join(' '));
    setOpen(false);
    return null;
  });

  const search = (page: number) => work(page > 1 ? 'more' : 'search', async () => {
    if (page === 1) setFound(null);
    const r = await findCases({ by: by as SearchBy, text, ...place, running, page });
    if (!r) return null;
    if (!r.ok) return tr(r.error);
    remember();
    setFound((old) => ({ ...r.data, page, cases: page > 1 && old ? [...old.cases, ...r.data.cases] : r.data.cases }));
    return null;
  });

  const go = () => {
    // A CNR is known by its shape, wherever it is typed.
    const cnr = cleanCnr(text);
    if (by === 'cnr' || (cnr && /^[A-Z]{4}[A-Z0-9]{2}\d{10}$/.test(cnr))) take(text);
    else search(1);
  };

  if (!open)
    return (
      <div className="finder-top">
        {done && <p className="soft" role="status">{done}</p>}
        <button type="button" className="button quiet" onClick={() => { setOpen(true); setDone(''); if (!text) setText(start.trim()); }}>
          <Icon name="search" size={20} />{done ? tr('Find another on eCourts') : tr('Find on eCourts and fill in')}
        </button>
      </div>
    );

  return (
    <section className="finder" aria-label={tr('Find on eCourts')} onKeyDown={(e) => {
      // Enter searches. It must not save the case.
      if (e.key !== 'Enter' || (e.target as HTMLElement).tagName !== 'INPUT') return;
      e.preventDefault();
      if (!e.nativeEvent.isComposing) go();
    }}>
      <div className="chips">
        {(Object.keys(LABELS) as By[]).map((b) => (
          <button key={b} type="button" className="chip" aria-pressed={by === b} onClick={() => choose(b)}>{tr(LABELS[b])}</button>
        ))}
      </div>
      <Field label={tr('Search by {0}', tr(LABELS[by]).replace(/^[A-Z](?=[a-z])/, (l) => l.toLowerCase()))} hint={by === 'number' ? tr('Number and year, like 77/2026.') : undefined}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} autoComplete="off" autoCorrect="off" spellCheck={false}
          autoCapitalize={by === 'cnr' ? 'characters' : 'words'} enterKeyHint="search" />
      </Field>
      {by !== 'cnr' && (
        <>
          {fields}
          <label className="tick"><input type="checkbox" checked={running} onChange={(e) => setRunning(e.target.checked)} />{tr('Running cases only')}</label>
        </>
      )}
      <button type="button" className="button" disabled={!!busy || !text.trim()} onClick={go}>
        {busy === 'search' ? tr('Searching…') : busy && busy !== 'more' ? tr('Getting details, up to 40 seconds…') : by === 'cnr' ? tr('Get details') : tr('Search')}
      </button>
      {error && <p className="warn" role="alert">{error}</p>}
      {found && (
        <ul className="found-cases">
          {!found.cases.length && <li className="soft">{tr('No case found. Try another spelling, or fewer words.')}</li>}
          {found.cases.map((c) => {
            const have = c.cnr !== own && cnrs.includes(c.cnr);
            return (
              <li key={c.cnr}>
                <button type="button" disabled={have || !!busy} onClick={() => take(c.cnr)}>
                  <b>{shown(c.name)}</b>
                  <small>{[c.caseNo, c.over ? tr('Disposed') : c.next && tr('Next {0}', longDate(c.next))].filter(Boolean).join(' · ')}</small>
                  <small>{c.cnr}{have && tr(' · Already in your cases')}</small>
                  {busy === c.cnr && <small className="warn">{tr('Getting details, up to 40 seconds…')}</small>}
                </button>
              </li>
            );
          })}
          {found.more && <li><button type="button" className="chip" disabled={!!busy} onClick={() => search(found.page + 1)}>{busy === 'more' ? tr('Loading…') : tr('Show more')}</button></li>}
        </ul>
      )}
      <p className="soft">{tr('Searches ecourtsindia.com, a private company, and uses a little of your credit there.')}</p>
      <button type="button" className="chip plain" onClick={() => setOpen(false)}>{tr('Close search')}</button>
    </section>
  );
}
