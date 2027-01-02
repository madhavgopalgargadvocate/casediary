'use client';

import { own } from '@/lib/names';
import { tr } from '@/lib/i18n';
import { useContext, useId, useRef, useState } from 'react';
import { closeHearing, saveHearing, saveMobile } from '@/app/actions';
import { addDays, longDate, niceDate, showMobile, today } from '@/lib/format';
import type { Case, Hearing, Result } from '@/lib/types';
import { DayHint, newKey, PurposeField } from './Forms';
import { Courts, Field, Icon, Purposes, Room } from './ui';

/** A court date, with the case's dates before and after it */
export type Entry = { c: Case; h: Hearing; next?: Hearing; last?: Hearing };

/** "2026-12-29" -> "29/12" */
export const dayMonth = (h?: Hearing) => h && `${h.date.slice(8)}/${h.date.slice(5, 7)}`;

type Send = (change: () => Promise<Result>, done: (id?: number) => void) => Promise<string | null>;

/** Typed text, saved on Enter or when he goes on to something else. Resolves to true when it was saved. */
function TextCell({ label, value, tel, autoFocus, save, onLeave }: {
  label: string; value: string; tel?: boolean; autoFocus?: boolean; save: (text: string) => Promise<boolean>; onLeave?: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const leave = async () => {
    if (draft === null || draft.trim() === value || (await save(draft))) { setDraft(null); onLeave?.(); }
  };
  return (
    <input value={draft ?? value} aria-label={label} data-typed={draft === null ? undefined : ''} type={tel ? 'tel' : 'text'} autoFocus={autoFocus}
      maxLength={tel ? 30 : 200} autoComplete="off" enterKeyHint="done" onChange={(e) => setDraft(e.target.value)} onBlur={leave}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
  );
}

/** A choice from the list, saved at once */
function ListCell({ label, value, options, starred = [], add, save }: {
  label: string; value: string; options: string[]; starred?: string[]; add: string; save: (value: string) => Promise<boolean>;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [typed, setTyped] = useState(false);
  if (typed) return <TextCell label={label} value="" autoFocus save={save} onLeave={() => setTyped(false)} />;
  const shown = chosen ?? value;
  return (
    <select value={shown} aria-label={label} aria-busy={chosen !== null} className={shown ? undefined : 'none'} onChange={async (e) => {
      if (e.target.value === '+') return setTyped(true);
      setChosen(e.target.value);
      await save(e.target.value);
      setChosen(null);
    }}>
      <option value="">{tr('Not chosen')}</option>
      {shown && !options.includes(shown) && <option value={shown}>{own(shown)}</option>}
      {options.map((o) => <option key={o} value={o}>{starred.includes(o) ? `★ ${own(o)}` : own(o)}</option>)}
      <option value="+">{add}</option>
    </select>
  );
}

type RowProps = {
  cases: Case[];
  send: Send;
  say: (text: string) => void;
  onOpen: (id: number) => void;
  onClose: (c: Case, h: Hearing) => void;
};

function Row({ e: { c, h, next, last }, cases, send, say, onOpen, onClose }: RowProps & { e: Entry }) {
  const courts = useContext(Courts);
  const purposes = useContext(Purposes);
  const { stars, ask } = useContext(Room);
  const form = useId();
  const [key, setKey] = useState(newKey);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Null while nothing is typed
  const [nextDay, setNextDay] = useState<string | null>(null);
  const [nextPurpose, setNextPurpose] = useState('');
  const [moved, setMoved] = useState<string | null>(null);
  const now = today();

  // Court and purpose are saved together, so one changed right after the other must know of it.
  const latest = useRef<{ court?: string; purpose?: string }>({});
  const waiting = useRef(0);
  async function put(change: { court?: string; purpose?: string }) {
    setError('');
    if (change.purpose !== undefined && !(await ask(h.date, change.purpose, h))) return false;
    latest.current = { ...latest.current, ...change };
    const { court = h.court, purpose = h.purpose } = latest.current;
    waiting.current++;
    const problem = await send(() => saveHearing({ id: h.id, key, caseId: c.id, date: h.date, court, purpose, outcome: h.outcome }), () => say(tr('Saved')));
    if (!--waiting.current) latest.current = {};
    if (problem) setError(problem);
    return !problem;
  }

  async function mobile(text: string) {
    setError('');
    const problem = await send(() => saveMobile(c.id, text), () => say(tr('Saved')));
    if (problem) setError(problem);
    return !problem;
  }

  function pickNext(day: string) {
    setError('');
    if (nextDay === null) setNextPurpose(next?.purpose ?? '');
    setNextDay(day);
  }

  async function submitNext(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const day = nextDay ?? '';
    if (!day) return setError(next ? tr('Choose the next date. To remove it, open the case.') : tr('Choose the next date.'));
    if (day <= h.date) return setError(tr('The next date must be after this one.'));
    // With a keyboard, go straight on to the following case.
    const boxes = [...document.querySelectorAll<HTMLInputElement>('.day-sheet .c-next input')];
    const following = matchMedia('(hover: hover)').matches ? boxes[boxes.findIndex((b) => b.form === e.currentTarget) + 1] : undefined;
    setBusy(true);
    if (!(await ask(day, nextPurpose, next))) return setBusy(false);
    const problem = await send(
      () => next
        ? saveHearing({ id: next.id, key, caseId: c.id, date: day, court: next.court, purpose: nextPurpose, outcome: next.outcome })
        : h.closed || h.date > now
          ? saveHearing({ key, caseId: c.id, date: day, court: h.court, purpose: nextPurpose, outcome: '' })
          : closeHearing({ id: h.id, key, outcome: h.outcome, next: day, purpose: nextPurpose }),
      () => { say(tr('Next date {0}', longDate(day))); setNextDay(null); setKey(newKey()); following?.focus(); },
    );
    setBusy(false);
    if (problem) setError(problem);
  }

  async function submitMove(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!moved) return setError(tr('Choose the date of hearing.'));
    setBusy(true);
    if (!(await ask(moved, h.purpose, h))) return setBusy(false);
    const problem = await send(() => saveHearing({ id: h.id, key, caseId: c.id, date: moved, court: h.court, purpose: h.purpose, outcome: h.outcome }),
      () => say(tr('Moved to {0}', longDate(moved))));
    setBusy(false);
    if (problem) setError(problem);
  }

  return (
    <li>
      <div className="cell c-next">
        <span className="cap">{tr('Next date')}</span>
        {next?.closed ? <span>{dayMonth(next)}</span> : (
          <input type="date" form={form} aria-label={tr('Next date: {0}', own(c.name))} value={nextDay ?? next?.date ?? ''} min={addDays(h.date, 1)}
            className={nextDay ?? next ? undefined : 'none'} onChange={(e) => pickNext(e.target.value)} />
        )}
      </div>
      <div className="cell c-court">
        <span className="cap">{tr('Court')}</span>
        <ListCell label={tr('Court: {0}', own(c.name))} value={h.court} options={courts} add={tr('Add a new court…')} save={(court) => put({ court })} />
      </div>
      <div className="cell c-party">
        <button onClick={() => onOpen(c.id)}>
          <b>{own(c.name)}</b>
          {c.caseNo && <small>{c.caseNo}</small>}
          {h.source === 'ecourts' && !h.closed && <small>{tr('From eCourts')}</small>}
          {h.closed && <small className="outcome"><Icon name="check" size={14} /> {own(h.outcome) || tr('Done')}</small>}
        </button>
        {!h.closed && (h.date <= now
          ? <button className="chip" onClick={() => onClose(c, h)} aria-label={tr('After court: {0}', own(c.name))}>{tr('After court')}</button>
          : moved === null && <button className="chip" onClick={() => { setError(''); setMoved(h.date); }} aria-label={tr('Change date: {0}', own(c.name))}>{tr('Change date')}</button>)}
      </div>
      <div className="cell c-purpose">
        <span className="cap">{tr('Purpose')}</span>
        <ListCell label={tr('Purpose: {0}', own(c.name))} value={h.purpose} options={purposes} starred={stars} add={tr('Add a new purpose…')} save={(purpose) => put({ purpose })} />
      </div>
      <div className="cell c-last"><span className="cap">{tr('Last date')}</span><span>{dayMonth(last) ?? '–'}</span></div>
      <div className="cell c-contact">
        <span className="cap">{tr('Contact no.')}{c.mobileNames[0] && ` (${own(c.mobileNames[0])})`}</span>
        <TextCell label={tr('Contact no.: {0}', own(c.name))} value={showMobile(c.mobile)} tel save={mobile} />
      </div>

      {/* The next date is typed in its own column. This opens below it. */}
      <form id={form} className="next-form" hidden={nextDay === null} data-typed={nextDay === null ? undefined : ''} onSubmit={submitNext} noValidate aria-label={tr('Next date: {0}', own(c.name))}>
        {nextDay !== null && <>
          <PurposeField label={nextDay ? tr('Purpose on {0}', niceDate(nextDay)) : tr('Purpose')} value={nextPurpose} onChange={setNextPurpose} />
          <button className="button" disabled={busy}>{busy ? tr('Saving…') : tr('Save')}</button>
          <button type="button" className="chip" onClick={() => { setNextDay(null); setError(''); }}>{tr('Cancel')}</button>
          {nextDay && !error && <p><DayHint day={nextDay} cases={cases} except={next?.id} /></p>}
        </>}
      </form>
      {moved !== null && (
        <form className="next-form" data-typed="" onSubmit={submitMove} noValidate aria-label={tr('Court date: {0}', own(c.name))}>
          <Field label={tr('Date of hearing')}><input type="date" value={moved} onChange={(e) => { setError(''); setMoved(e.target.value); }} /></Field>
          <button className="button" disabled={busy}>{busy ? tr('Saving…') : tr('Save')}</button>
          <button type="button" className="chip" onClick={() => { setMoved(null); setError(''); }}>{tr('Cancel')}</button>
        </form>
      )}
      {error && <p className="problem warn" role="alert">{error}</p>}
    </li>
  );
}

/** The day as it stands on paper, with the same columns, and every box can be changed. */
export function DaySheet({ list, ...p }: RowProps & { list: Entry[] }) {
  return (
    <div className="day-sheet">
      <div className="sheet-head" aria-hidden="true">
        {[tr('Next date'), tr('Court'), tr('Party Name'), tr('Purpose'), tr('Last date'), tr('Contact no.')].map((t) => <span key={t}>{t}</span>)}
      </div>
      <ul>{list.map((e) => <Row key={`${e.h.id}|${e.h.date}`} e={e} {...p} />)}</ul>
    </div>
  );
}
