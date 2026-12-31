'use client';

import { own } from '@/lib/names';
import { tr } from '@/lib/i18n';
import { useContext, useEffect, useRef, useState } from 'react';
import { addDays, fullDate, lastMonths, longDate, monthName, promiseWhen, showMobile, today, weekday } from '@/lib/format';
import { dayListLink } from '@/lib/share';
import type { Case, Hearing, Result } from '@/lib/types';
import { FULL, isStar, loadOf } from '@/lib/load';
import { type Paper, PAPERS } from '@/lib/paper';
import { DaySheet, type Entry } from './DaySheet';
import { NextForm } from './Forms';
import { Printout } from './Printout';
import { courtNow, CourtPick, inCourt, Pick, useCourtOrder } from './Filters';
import { Courts, Icon, Room } from './ui';

/** The case's next court date after this one */
const after = (c: Case, h: Hearing) =>
  c.hearings.filter((x) => x.date > h.date).sort((a, b) => a.date.localeCompare(b.date))[0];

/** The case's last court date before this one */
const before = (c: Case, h: Hearing) =>
  c.hearings.filter((x) => x.date < h.date).sort((a, b) => b.date.localeCompare(a.date))[0];

/** Saved as a PDF, the file gets the page title as its name. */
function print(day: string) {
  const title = document.title;
  document.title = tr('Case Diary {0}', longDate(day));
  window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
  window.print();
}

export type DiaryFilter = { court: string; sort: string };

export function Diary({ cases, filter, onFilter, picked, send, onPick, onOpen, onAdd, onClose, onNext, say }: {
  cases: Case[];
  filter: DiaryFilter;
  onFilter: (filter: DiaryFilter) => void;
  picked: string | null;
  send: (change: () => Promise<Result>, done: (id?: number) => void) => Promise<string | null>;
  onPick: (day: string) => void;
  onOpen: (id: number) => void;
  onAdd: () => void;
  onClose: (c: Case, h: Hearing) => void;
  onNext: (day: string) => void;
  say: (text: string) => void;
}) {
  const now = today();
  const day = picked ?? now;
  const [month, setMonth] = useState(day.slice(0, 7));

  // Loaded after the screen, as only the printed page needs it
  const [hindu, setHindu] = useState<typeof import('@/lib/panchang').hinduDate | null>(null);
  useEffect(() => { import('@/lib/panchang').then((m) => setHindu(() => m.hinduDate), () => {}); }, []);

  const [paper, setPaper] = useState<Paper>('legal');
  useEffect(() => { if (localStorage.getItem('paper') === 'a4') setPaper('a4'); }, []);

  const { stars } = useContext(Room);
  // Counted over all courts, also while one court is shown
  const starred = new Map<string, number>();
  for (const c of cases) for (const h of c.hearings) if (isStar(stars, h.purpose)) starred.set(h.date, (starred.get(h.date) ?? 0) + 1);
  const heavy = starred.get(day) ?? 0;

  const court = courtNow(filter.court, useContext(Courts));
  const every: Entry[] = cases
    .flatMap((c) => c.hearings.map((h) => ({ c, h, next: after(c, h), last: before(c, h) })))
    .sort((a, b) => a.h.date.localeCompare(b.h.date) || a.h.id - b.h.id);
  const all = every.filter((e) => inCourt(e.h.court, court));
  const on = (d: string) => all.filter((e) => e.h.date === d);
  const todays = every.filter((e) => e.h.date === now);
  const missed = all.filter((e) => e.h.date < now && !e.h.closed && !e.next);
  const coming = all.filter((e) => e.h.date > now && !e.h.closed);
  const next = every.find((e) => e.h.date > now && !e.h.closed);

  // Weeks start on Sunday, as on printed diaries here.
  const first = `${month}-01`;
  const length = Number(addDays(shift(month, 1) + '-01', -1).slice(8));
  const dates = Array.from({ length }, (_, i) => addDays(first, i));

  // Only for dates still open
  const row = ({ c, h }: Entry) => {
    return (
    <li key={h.id}>
      <button onClick={() => onOpen(c.id)}>
        <span>
          <b>{own(c.name)}</b>
          <small><span className={h.date < now ? 'warn' : undefined}>{h.date < now ? '' : `${promiseWhen(h.date, now)} · `}{longDate(h.date)}</span></small>
          <small>{[own(h.court), isStar(stars, h.purpose) ? `★ ${own(h.purpose)}` : own(h.purpose)].filter(Boolean).join(' · ')}</small>
          {h.source === 'ecourts' && <small>{tr('From eCourts')}</small>}
        </span>
        {h.date > now && <span className="end"><Icon name="forward" size={18} /></span>}
      </button>
      {h.date <= now && <button className="chip" onClick={() => onClose(c, h)} aria-label={tr('After court: {0}', own(c.name))}>{tr('After court')}</button>}
      {h.date <= now && <NextForm cases={cases} of={c} item={h} send={send} onSaved={onNext} />}
    </li>
    );
  };

  const courtOrder = useCourtOrder();
  // The screen, the paper and the WhatsApp list all stand in this order.
  const byText = (a: string, b: string) => (a && b ? a.localeCompare(b) : a ? -1 : b ? 1 : 0);
  const byName = (a: Entry, b: Entry) => a.c.name.localeCompare(b.c.name, undefined, { numeric: true, sensitivity: 'base' });
  const list = on(day).sort((a, b) =>
    filter.sort === 'az' ? byName(a, b)
      : filter.sort === 'za' ? byName(b, a)
        : filter.sort === 'purpose' ? byText(a.h.purpose, b.h.purpose) || byName(a, b)
          : courtOrder.compare(a.h.court, b.h.court) || byName(a, b));
  // On the screen a row stays where it is while he changes its court or purpose. The paper is always in order.
  const order = useRef({ of: '', ids: [] as number[] });
  const of = [day, filter.sort, court].join('|');
  if (order.current.of !== of) order.current = { of, ids: list.map((e) => e.h.id) };
  const place = (e: Entry) => { const i = order.current.ids.indexOf(e.h.id); return i < 0 ? 1e6 : i; };
  const steady = [...list].sort((a, b) => place(a) - place(b));
  const samvat = hindu && list.length > 0 ? hindu(day) : null;
  return (
    <>
      <section className="hero">
        <p className="hero-label">{tr('Today, {0}', longDate(now))}</p>
        <p className="hero-number" style={{ '--chars': 12 } as React.CSSProperties}>
          {todays.length ? tr('{0} in court', todays.length) : tr('No court')}
        </p>
        <p className="soft">
          {next ? tr('Next: {0}, {1}', own(next.c.name), promiseWhen(next.h.date, now).toLowerCase()) : tr('No later date is entered.')}
        </p>
      </section>

      {every.length > 0 && (
        <div className="filters">
          <CourtPick value={court} onChange={(c) => onFilter({ ...filter, court: c })} />
          <Pick label={tr('Order')} value={filter.sort} onChange={(sort) => onFilter({ ...filter, sort })}
            options={[['', courtOrder.label], ['az', tr('Name A to Z')], ['za', tr('Name Z to A')], ['purpose', tr('Purpose A to Z')]]} />
        </div>
      )}
      <div className="diary">
      {missed.length > 0 && (
        <section className="block beside">
          <h2>{tr('Next date not entered')}</h2>
          <ul className="rows split">{missed.map(row)}</ul>
        </section>
      )}

      <section className="block calendar">
        <div className="month-head">
          <h2>{monthName(month)} {month.slice(0, 4)}</h2>
          <span>
            <button onClick={() => setMonth(shift(month, -1))} aria-label={tr('Previous month')}><Icon name="back" /></button>
            <button onClick={() => setMonth(shift(month, 1))} aria-label={tr('Next month')}><Icon name="forward" /></button>
          </span>
        </div>
        <div className="days">
          {[tr('Sun'), tr('Mon'), tr('Tue'), tr('Wed'), tr('Thu'), tr('Fri'), tr('Sat')].map((d) => <abbr key={d}>{d}</abbr>)}
          {dates.map((d, i) => {
            const n = on(d).length;
            const key = starred.get(d) ?? 0;
            const load = loadOf(key);
            return (
              <button key={d} className={d === now ? 'now' : undefined} aria-pressed={d === day} onClick={() => onPick(d)}
                style={i ? undefined : { gridColumnStart: weekday(d) + 1 }}
                aria-label={tr('{0}, {1} in court', longDate(d), n) + (load && tr(load === 'full' ? tr(', {0} important, full') : tr(', {0} important, nearly full'), key))}>
                {Number(d.slice(8))}
                {(n > 0 || load) && <i className={load || undefined}>{n}</i>}
              </button>
            );
          })}
        </div>
      </section>

      <section className="block day">
        <div className="heading">
          <div>
            <h2>{fullDate(day)}</h2>
            {samvat && <p className="words"><span lang="hi">{samvat.hindi}</span></p>}
          </div>
          {list.length > 0 && (
            <span className="chips">
              <button className="chip" onClick={() => print(day)}><Icon name="print" size={18} />{tr('Print')}</button>
              <select className="chip" aria-label={tr('Paper size')} value={paper} onChange={(e) => { setPaper(e.target.value as Paper); localStorage.setItem('paper', e.target.value); }}>
                {Object.entries(PAPERS).map(([id, p]) => <option key={id} value={id}>{tr('{0} paper', p.name)}</option>)}
              </select>
              <a className="chip" href={dayListLink(day, list)} target="_blank" rel="noreferrer"><Icon name="chat" size={18} />{tr('Send list')}</a>
            </span>
          )}
        </div>
        {loadOf(heavy) && (
          <p className={`load ${loadOf(heavy)}`}>{tr('{0} important cases on this day.', heavy)} {heavy >= FULL ? tr('The diary is full.') : tr('Nearly full.')}</p>
        )}
        {list.length ? (
          <DaySheet list={steady} cases={cases} send={send} say={say} onOpen={onOpen} onClose={onClose} />
        ) : (
          <p className="nothing">
            {court ? tr('No case of this court on this day.') : tr('No court this day.')} <button className="when" onClick={onAdd}>{cases.length ? tr('Add court date') : tr('Add a case first')}</button>
          </p>
        )}
      </section>

      {coming.length > 0 && (
        <section className={missed.length ? 'block' : 'block beside'}>
          <h2>{tr('Coming up')}</h2>
          <ul className="rows split">{coming.slice(0, 10).map(row)}</ul>
        </section>
      )}
      </div>

      {/* Only on paper */}
      {list.length > 0 && <Printout title={fullDate(day)} samvat={samvat} list={list} paper={paper} />}
    </>
  );
}

/** "2026-12" and 1 -> "2027-01" */
const shift = (month: string, n: number) =>
  n > 0 ? addDays(`${month}-28`, 5).slice(0, 7) : lastMonths(`${month}-01`, 2)[0];
