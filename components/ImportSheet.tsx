'use client';

import { own } from '@/lib/names';
import { tr, trn } from '@/lib/i18n';
import { useContext, useRef, useState } from 'react';
import { findCases, importCases } from '@/app/actions';
import { longDate, today } from '@/lib/format';
import { readMyCases, sameCase, type MyCase } from '@/lib/mycases';
import { usePlace } from './Finder';
import { Pick } from './Filters';
import type { Case, Result } from '@/lib/types';
import { Courts, Field, Rich, Sheet } from './ui';

/** Sent in parts, so that a long list does not run out of time */
const PART = 40;

/** The provider's price for one search, in rupees with GST */
const PRICE = 0.71;
const PAGE = 100;
/** The most to bring in at once */
const MOST = 3000;

const count = (n: number) => trn(n, '{0} case', '{0} cases');

/** All cases of one advocate, a hundred with each search */
function ByAdvocate({ owner, onFound }: { owner: string; onFound: (rows: MyCase[]) => void }) {
  const [name, setName] = useState(owner);
  const [running, setRunning] = useState(true);
  const [got, setGot] = useState<{ rows: MyCase[]; total: number; more: boolean; page: number } | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const working = useRef(false);
  const { place, remember, fields } = usePlace(true, setError);

  /** Reads one page after another, and keeps what came if one fails */
  async function load(all: boolean) {
    if (working.current) return;
    working.current = true;
    setError('');
    let now = all && got ? got : { rows: [], total: 0, more: true, page: 0 };
    do {
      setBusy(now.page ? tr('{0} of {1} found…', now.rows.length, now.total) : tr('Searching…'));
      const r = await findCases({ by: 'advocate', text: name, ...place, running, page: now.page + 1, many: true })
        .catch(() => ({ ok: false as const, error: tr('Check the internet connection and try again.') }));
      if (!r) break;
      if (!r.ok) { setError(tr(r.error)); break; }
      const seen = new Set(now.rows.map((x) => x.cnr));
      const rows = r.data.cases.filter((c) => !seen.has(c.cnr)).map((c): MyCase => ({ ...c, last: null, purpose: '' }));
      now = { rows: [...now.rows, ...rows], total: Math.max(r.data.total, now.rows.length + rows.length), more: r.data.more && r.data.cases.length > 0, page: now.page + 1 };
      setGot(now);
      remember();
    } while (all && now.more && now.rows.length < MOST);
    working.current = false;
    setBusy('');
    if (now.page) onFound(now.rows);
  }

  const left = got?.more ? Math.min(got.total, MOST) - got.rows.length : 0;
  return (
    <section className="finder" aria-label={tr('All cases of an advocate')} onKeyDown={(e) => {
      if (e.key !== 'Enter' || (e.target as HTMLElement).tagName !== 'INPUT') return;
      e.preventDefault();
      if (!e.nativeEvent.isComposing) load(false);
    }}>
      <h3>{tr('All cases at once')}</h3>
      <Field label={tr('Advocate name, as in the court record')}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoComplete="off" autoCapitalize="words" enterKeyHint="search" />
      </Field>
      {fields}
      <label className="tick"><input type="checkbox" checked={running} onChange={(e) => setRunning(e.target.checked)} />{tr('Running cases only')}</label>
      <button type="button" className={got ? 'button quiet' : 'button'} disabled={!!busy || !name.trim()} onClick={() => load(false)}>{busy || (got ? tr('Search again') : tr('Find my cases'))}</button>
      {error && <p className="warn" role="alert">{error}</p>}
      {got && !busy && <p role="status">{got.rows.length ? tr('{0} found.', count(got.total)) : tr('No case found. Try the name as it is written in an order sheet.')}{got.total > MOST && ` ${tr('Choose a state and district, as other advocates can have the same name.')}`}</p>}
      {left > 0 && !busy && (
        <button type="button" className="button" onClick={() => load(true)}>{tr('Get the other {0} (about ₹{1})', left.toLocaleString('en-IN'), Math.max(1, Math.round(Math.ceil(left / PAGE) * PRICE)))}</button>
      )}
      <p className="soft">{tr('Searches ecourtsindia.com, a private company. Every 100 cases use about ₹{0} of your credit there.', PRICE.toFixed(2))}</p>
    </section>
  );
}

/** Brings in many cases, from a search by advocate or the file made by the official eCourts app. Doing it again later brings the new dates. */
export function ImportSheet({ cases, owner, canFind, send, onClose, onSaved }: {
  cases: Case[];
  owner: string;
  /** The ecourtsindia.com key is in place */
  canFind: boolean;
  send: (change: () => Promise<Result>, done: () => void) => Promise<string | null>;
  onClose: () => void;
  onSaved: (text: string) => void;
}) {
  const courts = useContext(Courts);
  // The cases as they were when the file was opened, so the counts stay put while it is saved
  const [rows, setRows] = useState<{ fresh: MyCase[]; known: MyCase[] } | null>(null);
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const [short, setShort] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState('');
  const [progress, setProgress] = useState('');
  const [shown, setShown] = useState('');

  async function read(file?: File) {
    if (!file) return;
    setProblem('');
    setRows(null);
    const all = file.size > 10 * 1048576 ? [] : readMyCases(await file.text().catch(() => ''), today());
    if (!all.length) return setProblem(tr('No cases were found in this file. Choose the file made by Export in the eCourts app. Its name is usually myCases.txt.'));
    take(all);
  }

  function take(all: MyCase[]) {
    if (!all.length) return setRows(null);
    const fresh = all.filter((r) => !sameCase(r, cases));
    setShown('');
    setRows({ fresh, known: all.filter((r) => !fresh.includes(r)) });
    // Finished cases stay out unless he ticks them.
    setSkip(new Set(fresh.filter((r) => r.over).map((r) => r.cnr)));
  }

  const adding = rows?.fresh.filter((r) => !skip.has(r.cnr)) ?? [];
  const places = [...new Set(rows?.fresh.map((r) => r.court).filter(Boolean))].sort();
  const listed = rows?.fresh.filter((r) => !shown || r.court === shown) ?? [];
  /** Ticks or unticks every case in the list as it is shown */
  const tickAll = (on: boolean) => {
    const next = new Set(skip);
    for (const r of listed) if (on) next.delete(r.cnr); else next.add(r.cnr);
    setSkip(next);
  };
  const names = [...new Set(adding.map((r) => r.court).filter(Boolean))].sort();

  async function save() {
    if (!rows) return canFind ? tr('Find your cases or choose the file first.') : tr('Choose the file first.');
    const todo = [...adding, ...rows.known];
    if (!todo.length) return tr('Tick at least one case.');
    for (let i = 0; i < todo.length; i += PART) {
      if (todo.length > PART) setProgress(tr('{0} of {1} done…', i, todo.length));
      const part = todo.slice(i, i + PART).map((r) => ({ ...r, short: short[r.court] ?? '' }));
      const error = await send(() => importCases(part), () => {});
      if (error) {
        setProgress('');
        return i ? `${error} ${tr('{0} were saved. Tap Import again for the rest.', count(i))}` : error;
      }
    }
    onSaved([adding.length && tr('{0} added', count(adding.length)), rows.known.length && tr('{0} checked for new dates', count(rows.known.length))].filter(Boolean).join(', '));
    return null;
  }

  return (
    <Sheet title={tr('Import from eCourts')} saveLabel="Import" onClose={onClose} onSave={save}>
      {canFind && <ByAdvocate owner={owner} onFound={take} />}
      <details open={!canFind}>
      <summary>{tr('From the eCourts app, free')}</summary>
      <ol className="steps">
        <li><Rich text={tr('Open the official **eCourts Services** app. It is free.')} /></li>
        <li><Rich text={tr('In Case Status, search by **Advocate** name or bar number. Open each case and tap **Add to My Cases**. This is needed only once.')} /></li>
        <li><Rich text={tr('In My Cases, tap **Refresh**. Then open the side menu and tap **Export**.')} /></li>
        <li>{tr('Choose that file here.')}</li>
      </ol>
      <label className="button quiet pick-file">
        {tr('Choose the file')}
        <input type="file" aria-label={tr('eCourts file')} onChange={(e) => { read(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      </details>
      {problem && <p className="warn" role="alert">{problem}</p>}
      {progress && <p className="soft" role="status">{progress}</p>}
      {rows && (
        <>
          {!!rows.known.length && <p>{tr('{0} already in the app will get new dates. Dates you typed are not changed.', count(rows.known.length))}</p>}
          {rows.fresh.length ? (
            <section className="import-list">
              <h3>{tr('New: {0} of {1} chosen', adding.length, rows.fresh.length)}</h3>
              {places.length > 1 && <Pick label={tr('Court')} value={shown} onChange={setShown} options={[['', tr('All courts')], ...places.map((p): [string, string] => [p, own(p)])]} />}
              <div className="chips">
                <button type="button" className="chip" onClick={() => tickAll(true)}>{tr('Tick all')}</button>
                <button type="button" className="chip" onClick={() => tickAll(false)}>{tr('Untick all')}</button>
              </div>
              <ul className="found-cases">
                {listed.map((r) => (
                  <li key={r.cnr}>
                    <label className="tick">
                      <input type="checkbox" checked={!skip.has(r.cnr)} onChange={(e) => {
                        const next = new Set(skip);
                        if (e.target.checked) next.delete(r.cnr); else next.add(r.cnr);
                        setSkip(next);
                      }} />
                      <span><b>{own(r.name)}</b><small>{[r.caseNo, r.over ? tr('Disposed') : r.next ? tr('Next {0}', longDate(r.next)) : tr('No coming date')].filter(Boolean).join(' · ')}</small>{r.court && <small>{own(r.court)}</small>}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          ) : <p>{tr('No new cases in this file.')}</p>}
          {!!names.length && (
            <section className="short-courts">
              <h3>{tr('Your short court names (optional)')}</h3>
              <p className="soft">{tr('For example MJM. They are used in the Diary and the print.')}</p>
              {names.map((n) => (
                <Field key={n} label={own(n)}>
                  <input value={short[n] ?? ''} list="own-courts" maxLength={200} autoComplete="off" enterKeyHint="next"
                    onChange={(e) => setShort({ ...short, [n]: e.target.value })} />
                </Field>
              ))}
              <datalist id="own-courts">{courts.map((c) => <option key={c} value={c} />)}</datalist>
            </section>
          )}
        </>
      )}
    </Sheet>
  );
}
