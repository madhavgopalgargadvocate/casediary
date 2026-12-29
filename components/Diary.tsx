'use client';

import { useState } from 'react';
import { addDays, lastMonths, longDate, monthName, promiseWhen, today, weekday } from '@/lib/format';
import { dayListLink } from '@/lib/share';
import type { Case, Hearing } from '@/lib/types';
import { Icon } from './ui';

type Entry = { c: Case; h: Hearing };

export function Diary({ cases, picked, onPick, onOpen, onAdd, onClose }: {
  cases: Case[];
  picked: string | null;
  onPick: (day: string) => void;
  onOpen: (id: number) => void;
  onAdd: () => void;
  onClose: (c: Case, h: Hearing) => void;
}) {
  const now = today();
  const day = picked ?? now;
  const [month, setMonth] = useState(day.slice(0, 7));

  const all: Entry[] = cases
    .flatMap((c) => c.hearings.map((h) => ({ c, h })))
    .sort((a, b) => a.h.date.localeCompare(b.h.date) || a.h.id - b.h.id);
  const on = (d: string) => all.filter((e) => e.h.date === d);
  const todays = on(now);
  const missed = all.filter((e) => e.h.date < now && !e.h.closed);
  const coming = all.filter((e) => e.h.date > now && !e.h.closed);
  const next = coming[0];

  // Weeks start on Sunday, as on printed diaries here.
  const first = `${month}-01`;
  const length = Number(addDays(shift(month, 1) + '-01', -1).slice(8));
  const dates = Array.from({ length }, (_, i) => addDays(first, i));

  const row = ({ c, h }: Entry, withDate: boolean) => (
    <li key={h.id}>
      <button onClick={() => onOpen(c.id)}>
        <span>
          <b>{c.name}</b>
          {withDate && <small><span className={h.date < now ? 'warn' : undefined}>{h.date < now ? '' : `${promiseWhen(h.date, now)} · `}{longDate(h.date)}</span></small>}
          <small>{[h.court, h.purpose].filter(Boolean).join(' · ')}</small>
          {h.source === 'ecourts' && !h.closed && <small>From eCourts</small>}
          {h.outcome && <small className="outcome">{h.outcome}</small>}
        </span>
        {(h.closed || h.date > now) && <span className="end"><Icon name={h.closed ? 'check' : 'forward'} size={18} /></span>}
      </button>
      {!h.closed && h.date <= now && <button className="chip" onClick={() => onClose(c, h)} aria-label={`After court: ${c.name}`}>After court</button>}
    </li>
  );

  const list = on(day);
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
            return (
              <button key={d} className={d === now ? 'now' : undefined} aria-pressed={d === day} onClick={() => onPick(d)}
                style={i ? undefined : { gridColumnStart: weekday(d) + 1 }}
                aria-label={`${longDate(d)}, ${n} in court`}>
                {Number(d.slice(8))}
                {n > 0 && <i>{n}</i>}
              </button>
            );
          })}
        </div>

        <div className="heading diary-day">
          <h2>{longDate(day)}</h2>
          {list.length > 0 && (
            <a className="chip" href={dayListLink(day, list)} target="_blank" rel="noreferrer"><Icon name="chat" size={18} />Send list</a>
          )}
        </div>
        {list.length ? (
          <ul className="rows split">{list.map((e) => row(e, false))}</ul>
        ) : (
          <p className="nothing">
            No court this day. <button className="when" onClick={onAdd}>{cases.length ? 'Add court date' : 'Add a case first'}</button>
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
    </>
  );
}

/** "2026-12" and 1 -> "2027-01" */
const shift = (month: string, n: number) =>
  n > 0 ? addDays(`${month}-28`, 5).slice(0, 7) : lastMonths(`${month}-01`, 2)[0];
