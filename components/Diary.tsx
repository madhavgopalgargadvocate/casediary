'use client';

import { useContext, useEffect, useState } from 'react';
import { addDays, dayName, lastMonths, longDate, monthName, promiseWhen, showMobile, today, weekday } from '@/lib/format';
import { dayListLink } from '@/lib/share';
import type { Case, Hearing, Result } from '@/lib/types';
import { FULL, isStar, loadOf } from '@/lib/load';
import { DateForm, NextForm } from './Forms';
import { courtNow, CourtPick, inCourt, Pick } from './Filters';
import { Courts, Icon, Room } from './ui';

type Entry = { c: Case; h: Hearing };

/** The case's next court date after this one */
const after = ({ c, h }: Entry) =>
  c.hearings.filter((x) => x.date > h.date).sort((a, b) => a.date.localeCompare(b.date))[0];

/** The case's last court date before this one */
const before = ({ c, h }: Entry) =>
  c.hearings.filter((x) => x.date < h.date).sort((a, b) => b.date.localeCompare(a.date))[0];

/** "2026-12-29" -> "29/12" */
const dayMonth = (h?: Hearing) => h && `${h.date.slice(8)}/${h.date.slice(5, 7)}`;

/** "Tuesday, 29 December 2026" */
const fullDate = (day: string) =>
  `${dayName(day)}, ${Number(day.slice(8))} ${new Date(`${day}T00:00Z`).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })} ${day.slice(0, 4)}`;

/** Saved as a PDF, the file gets the page title as its name. */
function print(day: string) {
  const title = document.title;
  document.title = `Case Diary ${longDate(day)}`;
  window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
  window.print();
}

export type DiaryFilter = { court: string; sort: string };

export function Diary({ cases, filter, onFilter, picked, send, onPick, onOpen, onAdd, onClose, onNext, onChanged }: {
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
  /** A coming date was changed. The new day when it moved, else null. */
  onChanged: (moved: string | null) => void;
}) {
  const now = today();
  const day = picked ?? now;
  const [month, setMonth] = useState(day.slice(0, 7));

  // Loaded after the screen, as only the printed page needs it
  const [hindu, setHindu] = useState<typeof import('@/lib/panchang').hinduDate | null>(null);
  useEffect(() => { import('@/lib/panchang').then((m) => setHindu(() => m.hinduDate), () => {}); }, []);

  const { stars } = useContext(Room);
  // Counted over all courts, also while one court is shown
  const starred = new Map<string, number>();
  for (const c of cases) for (const h of c.hearings) if (isStar(stars, h.purpose)) starred.set(h.date, (starred.get(h.date) ?? 0) + 1);
  const heavy = starred.get(day) ?? 0;

  const court = courtNow(filter.court, useContext(Courts));
  const every: Entry[] = cases
    .flatMap((c) => c.hearings.map((h) => ({ c, h })))
    .sort((a, b) => a.h.date.localeCompare(b.h.date) || a.h.id - b.h.id);
  const all = every.filter((e) => inCourt(e.h.court, court));
  const on = (d: string) => all.filter((e) => e.h.date === d);
  const todays = every.filter((e) => e.h.date === now);
  const missed = all.filter((e) => e.h.date < now && !e.h.closed);
  const coming = all.filter((e) => e.h.date > now && !e.h.closed);
  const next = every.find((e) => e.h.date > now && !e.h.closed);

  // Weeks start on Sunday, as on printed diaries here.
  const first = `${month}-01`;
  const length = Number(addDays(shift(month, 1) + '-01', -1).slice(8));
  const dates = Array.from({ length }, (_, i) => addDays(first, i));

  const row = (e: Entry, withDate: boolean) => {
    const { c, h } = e;
    const following = h.closed || h.date <= now ? after(e) : undefined;
    return (
    <li key={h.id}>
      <button onClick={() => onOpen(c.id)}>
        <span>
          <b>{c.name}</b>
          {withDate && <small><span className={h.date < now ? 'warn' : undefined}>{h.date < now ? '' : `${promiseWhen(h.date, now)} · `}{longDate(h.date)}</span></small>}
          <small>{[h.court, isStar(stars, h.purpose) ? `★ ${h.purpose}` : h.purpose].filter(Boolean).join(' · ')}</small>
          {h.source === 'ecourts' && !h.closed && <small>From eCourts</small>}
          {h.outcome && <small className="outcome">{h.outcome}</small>}
          {following && <small className="outcome">Next: {[longDate(following.date), following.purpose].filter(Boolean).join(' · ')}</small>}
        </span>
        {(h.closed || h.date > now) && <span className="end"><Icon name={h.closed ? 'check' : 'forward'} size={18} /></span>}
      </button>
      {!h.closed && h.date <= now && <button className="chip" onClick={() => onClose(c, h)} aria-label={`After court: ${c.name}`}>After court</button>}
      {!h.closed && h.date <= now && <NextForm cases={cases} of={c} item={h} send={send} onSaved={onNext} />}
      {/* Only in the day's own list. "Coming up" stays short. */}
      {!h.closed && h.date > now && !withDate && <DateForm key={`${h.date}|${h.court}|${h.purpose}`} of={c} item={h} send={send} onSaved={onChanged} />}
    </li>
    );
  };

  // The screen, the paper and the WhatsApp list all stand in this order.
  const byText = (a: string, b: string) => (a && b ? a.localeCompare(b) : a ? -1 : b ? 1 : 0);
  const byName = (a: Entry, b: Entry) => a.c.name.localeCompare(b.c.name, undefined, { numeric: true, sensitivity: 'base' });
  const list = on(day).sort((a, b) =>
    filter.sort === 'az' ? byName(a, b)
      : filter.sort === 'za' ? byName(b, a)
        : filter.sort === 'purpose' ? byText(a.h.purpose, b.h.purpose) || byName(a, b)
          : byText(a.h.court, b.h.court) || byName(a, b));
  const samvat = hindu && list.length > 0 ? hindu(day) : null;
  return (
    <>
      <section className="hero">
        <p className="hero-label">Today, {longDate(now)}</p>
        <p className="hero-number" style={{ '--chars': 12 } as React.CSSProperties}>
          {todays.length ? `${todays.length} in court` : 'No court'}
        </p>
        <p className="soft">
          {next ? `Next: ${next.c.name}, ${promiseWhen(next.h.date, now).toLowerCase()}` : 'No later date is entered.'}
        </p>
      </section>

      {every.length > 0 && (
        <div className="filters">
          <CourtPick value={court} onChange={(c) => onFilter({ ...filter, court: c })} />
          <Pick label="Order" value={filter.sort} onChange={(sort) => onFilter({ ...filter, sort })}
            options={[['', 'Court A to Z'], ['az', 'Name A to Z'], ['za', 'Name Z to A'], ['purpose', 'Purpose A to Z']]} />
        </div>
      )}
      <div className="columns">
      {missed.length > 0 && (
        <section className="block">
          <h2>Next date not entered</h2>
          <ul className="rows split">{missed.map((e) => row(e, true))}</ul>
        </section>
      )}

      <section className="block">
        <div className="month-head">
          <h2>{monthName(month)} {month.slice(0, 4)}</h2>
          <span>
            <button onClick={() => setMonth(shift(month, -1))} aria-label="Previous month"><Icon name="back" /></button>
            <button onClick={() => setMonth(shift(month, 1))} aria-label="Next month"><Icon name="forward" /></button>
          </span>
        </div>
        <div className="days">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <abbr key={d}>{d}</abbr>)}
          {dates.map((d, i) => {
            const n = on(d).length;
            const key = starred.get(d) ?? 0;
            const load = loadOf(key);
            return (
              <button key={d} className={d === now ? 'now' : undefined} aria-pressed={d === day} onClick={() => onPick(d)}
                style={i ? undefined : { gridColumnStart: weekday(d) + 1 }}
                aria-label={`${longDate(d)}, ${n} in court${load && `, ${key} important, ${load === 'full' ? 'full' : 'nearly full'}`}`}>
                {Number(d.slice(8))}
                {(n > 0 || load) && <i className={load || undefined}>{n}</i>}
              </button>
            );
          })}
        </div>

        <div className="heading diary-day">
          <h2>{longDate(day)}</h2>
          {list.length > 0 && (
            <span className="chips">
              <button className="chip" onClick={() => print(day)}><Icon name="print" size={18} />Print</button>
              <a className="chip" href={dayListLink(day, list)} target="_blank" rel="noreferrer"><Icon name="chat" size={18} />Send list</a>
            </span>
          )}
        </div>
        {loadOf(heavy) && (
          <p className={`load ${loadOf(heavy)}`}>{heavy} important cases on this day. {heavy >= FULL ? 'The diary is full.' : 'Nearly full.'}</p>
        )}
        {list.length ? (
          <ul className="rows split">{list.map((e) => row(e, false))}</ul>
        ) : (
          <p className="nothing">
            {court ? 'No case of this court on this day.' : 'No court this day.'} <button className="when" onClick={onAdd}>{cases.length ? 'Add court date' : 'Add a case first'}</button>
          </p>
        )}
      </section>

      {coming.length > 0 && (
        <section className="block">
          <h2>Coming up</h2>
          <ul className="rows split">{coming.slice(0, 10).map((e) => row(e, true))}</ul>
        </section>
      )}
      </div>

      {/* Only on paper */}
      {list.length > 0 && (
        <section className="printout">
          <header>
            <h1>{fullDate(day)}</h1>
            {samvat && (
              <p>
                <b lang="hi">{samvat.hindi}</b>
                <span>{samvat.english}</span>
                <span>Vikram Samvat {samvat.samvat}</span>
              </p>
            )}
          </header>
          <table>
            <thead>
              <tr><th>Next date</th><th>Court</th><th>Party Name</th><th>Purpose</th><th>Last date</th><th>Contact no.</th></tr>
            </thead>
            <tbody>
              {list.map((e) => (
                <tr key={e.h.id}>
                    {/* Empty until the next date is entered, to write in by hand */}
                    <td className="short">{dayMonth(after(e))}</td>
                    <td>{e.h.court}</td>
                    <td><b>{e.c.name}</b>{e.c.caseNo && <> <small>{e.c.caseNo}</small></>}</td>
                    <td className="purpose">{e.h.purpose}</td>
                    <td className="short">{dayMonth(before(e))}</td>
                    <td className="contact">{showMobile(e.c.mobile)}</td>
                  </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}

/** "2026-12" and 1 -> "2027-01" */
const shift = (month: string, n: number) =>
  n > 0 ? addDays(`${month}-28`, 5).slice(0, 7) : lastMonths(`${month}-01`, 2)[0];
