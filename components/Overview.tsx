'use client';

import { useContext, useState } from 'react';
import { logout } from '@/app/actions';
import { daysBetween, inWords, lastMonths, monthName, niceDate, rupees, shortRupees, today } from '@/lib/format';
import { reminderLink } from '@/lib/share';
import type { Case } from '@/lib/types';
import { HeroAmount, HideAmounts, Icon, Meter, Money } from './ui';

const days = (n: number) => (n <= 0 ? 'today' : n === 1 ? '1 day' : `${n} days`);

function waitingText(c: Case, now: string) {
  const last = c.payments[0]?.date;
  const n = daysBetween(last ?? c.date, now);
  if (last) return n <= 0 ? 'Last payment today' : `${days(n)} since last payment`;
  return n <= 0 ? 'No payment yet, added today' : `No payment in ${days(n)}`;
}

export function Overview({ cases, owner, onOpen }: { cases: Case[]; owner: string; onOpen: (id: number) => void }) {
  const hidden = useContext(HideAmounts);
  const now = today();
  const months = lastMonths(now, 6);
  const [picked, setPicked] = useState<string | null>(null);

  const sum = (list: number[]) => Math.round(list.reduce((a, b) => a + b, 0) * 100) / 100;
  const total = sum(cases.map((c) => c.total));
  const received = sum(cases.map((c) => c.received));
  const pending = sum(cases.map((c) => c.pending));
  const open = cases.filter((c) => c.pending > 0);

  const payments = cases
    .flatMap((c) => c.payments.map((p) => ({ ...p, name: c.name })))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const byMonth = months.map((m) => sum(payments.filter((p) => p.date.startsWith(m)).map((p) => p.amount)));
  const highest = Math.max(...byMonth);
  const selected = picked && months.includes(picked) ? picked : months[5];

  const change = byMonth[5] - byMonth[4];
  const lastMonth = monthName(months[4]);

  const waiting = [...open]
    .sort((a, b) => (a.payments[0]?.date ?? a.date).localeCompare(b.payments[0]?.date ?? b.date))
    .slice(0, 5);

  return (
    <>
      <section className="hero">
        <p className="hero-label">Still to receive</p>
        <HeroAmount value={pending} />
        <p className="soft">
          {!hidden && inWords(pending) ? `${inWords(pending)} from ` : 'From '}
          {open.length} {open.length === 1 ? 'case' : 'cases'}
        </p>
        <Meter received={received} total={total} />
        <p className="soft"><Money value={received} /> received of <Money value={total} /></p>
      </section>

      <section className="block">
        <h2>Received this month</h2>
        <p className="big got"><Money value={byMonth[5]} /></p>
        {!hidden && (
          <p className="soft">
            {change === 0 ? `Same as ${lastMonth}` : `${rupees(Math.abs(change))} ${change > 0 ? 'more' : 'less'} than ${lastMonth}`}
          </p>
        )}
        <div className="chart" role="group" aria-label="Received in the last six months">
          {months.map((m, i) => (
            <button key={m} aria-pressed={m === selected} onClick={() => setPicked(m)} onPointerEnter={() => setPicked(m)}
              aria-label={`${monthName(m)} ${m.slice(0, 4)}: ${hidden ? 'amount hidden' : rupees(byMonth[i])}`}>
              <span className="plot">
                {m === selected && !hidden && <em>{shortRupees(byMonth[i])}</em>}
                <i style={{ height: highest ? `${(byMonth[i] / highest) * 100}%` : 0 }} />
              </span>
              <span className="month">{monthName(m)}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="block">
        <h2>Waiting longest</h2>
        {waiting.length ? (
          <ul className="rows split">
            {waiting.map((c) => (
              <li key={c.id}>
                <button onClick={() => onOpen(c.id)}>
                  <span><b>{c.name}</b><small>{waitingText(c, now)}</small><Money value={c.pending} /></span>
                </button>
                <a className="chip" href={reminderLink(c, owner)} target="_blank" rel="noreferrer"
                  aria-label={`Remind about ${c.name} on WhatsApp`}>
                  <Icon name="chat" size={18} />Remind
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="nothing">{cases.length ? 'Nothing is pending.' : 'Cases you add will show here.'}</p>
        )}
      </section>

      {payments.length > 0 && (
        <section className="block">
          <h2>Latest payments</h2>
          <ul className="rows">
            {payments.slice(0, 5).map((p) => (
              <li key={p.id}>
                <button onClick={() => onOpen(p.caseId)}>
                  <span><b>{p.name}</b><small>{niceDate(p.date)}{p.note && ` · ${p.note}`}</small></span>
                  <span className="got"><Money value={p.amount} /></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="actions">
        <a className="button quiet" href="/api/export" download><Icon name="download" size={20} />Download for Excel</a>
        <button className="button quiet" onClick={() => logout()}>Lock</button>
      </div>
    </>
  );
}
