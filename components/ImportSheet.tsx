'use client';

import { useContext, useState } from 'react';
import { importCases } from '@/app/actions';
import { longDate, today } from '@/lib/format';
import { readMyCases, sameCase, type MyCase } from '@/lib/mycases';
import type { Case, Result } from '@/lib/types';
import { Courts, Field, Sheet } from './ui';

/** Sent in parts, so that a long list does not run out of time */
const PART = 40;

const count = (n: number) => `${n} ${n === 1 ? 'case' : 'cases'}`;

/** Brings in the file made by the official eCourts app. Doing it again later brings the new dates. */
export function ImportSheet({ cases, send, onClose, onSaved }: {
  cases: Case[];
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

  async function read(file?: File) {
    if (!file) return;
    setProblem('');
    setRows(null);
    const all = file.size > 10 * 1048576 ? [] : readMyCases(await file.text().catch(() => ''), today());
    if (!all.length) return setProblem('No cases were found in this file. Choose the file made by Export in the eCourts app. Its name is usually myCases.txt.');
    const fresh = all.filter((r) => !sameCase(r, cases));
    setRows({ fresh, known: all.filter((r) => !fresh.includes(r)) });
    // Finished cases stay out unless he ticks them.
    setSkip(new Set(fresh.filter((r) => r.over).map((r) => r.cnr)));
  }

  const adding = rows?.fresh.filter((r) => !skip.has(r.cnr)) ?? [];
  const names = [...new Set(adding.map((r) => r.court).filter(Boolean))].sort();

  async function save() {
    if (!rows) return 'Choose the file first.';
    const todo = [...adding, ...rows.known];
    if (!todo.length) return 'Tick at least one case.';
    for (let i = 0; i < todo.length; i += PART) {
      if (todo.length > PART) setProgress(`${i} of ${todo.length} done…`);
      const part = todo.slice(i, i + PART).map((r) => ({ ...r, short: short[r.court] ?? '' }));
      const error = await send(() => importCases(part), () => {});
      if (error) {
        setProgress('');
        return i ? `${error} ${count(i)} were saved. Tap Import again for the rest.` : error;
      }
    }
    onSaved([adding.length && `${count(adding.length)} added`, rows.known.length && `${count(rows.known.length)} checked for new dates`].filter(Boolean).join(', '));
    return null;
  }

  return (
    <Sheet title="Import from eCourts" saveLabel="Import" onClose={onClose} onSave={save}>
      <ol className="steps">
        <li>Open the official <b>eCourts Services</b> app. It is free.</li>
        <li>In Case Status, search by <b>Advocate</b> name or bar number. Open each case and tap <b>Add to My Cases</b>. This is needed only once.</li>
        <li>In My Cases, tap <b>Refresh</b>. Then open the side menu and tap <b>Export</b>.</li>
        <li>Choose that file here.</li>
      </ol>
      <label className="button quiet pick-file">
        {rows ? 'Choose another file' : 'Choose the file'}
        <input type="file" aria-label="eCourts file" onChange={(e) => { read(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {problem && <p className="warn" role="alert">{problem}</p>}
      {progress && <p className="soft" role="status">{progress}</p>}
      {rows && (
        <>
          {!!rows.known.length && <p>{count(rows.known.length)} already in the app will get new dates. Dates you typed are not changed.</p>}
          {rows.fresh.length ? (
            <section>
              <h3>New: {adding.length} of {rows.fresh.length} chosen</h3>
              <ul className="found-cases">
                {rows.fresh.map((r) => (
                  <li key={r.cnr}>
                    <label className="tick">
                      <input type="checkbox" checked={!skip.has(r.cnr)} onChange={(e) => {
                        const next = new Set(skip);
                        if (e.target.checked) next.delete(r.cnr); else next.add(r.cnr);
                        setSkip(next);
                      }} />
                      <span><b>{r.name}</b><small>{[r.caseNo, r.over ? 'Disposed' : r.next ? `Next ${longDate(r.next)}` : 'No coming date'].filter(Boolean).join(' · ')}</small></span>
                    </label>
                  </li>
                ))}
              </ul>
            </section>
          ) : <p>No new cases in this file.</p>}
          {!!names.length && (
            <section className="short-courts">
              <h3>Your short court names (optional)</h3>
              <p className="soft">For example MJM. They are used in the Diary and the print.</p>
              {names.map((n) => (
                <Field key={n} label={n}>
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
