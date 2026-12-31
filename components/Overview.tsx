'use client';

import { own } from '@/lib/names';
import { tr, trn } from '@/lib/i18n';
import { useContext, useState } from 'react';
import { addDays, daysBetween, inWords, lastMonths, monthName, niceDate, promiseWhen, rupees, shortRupees, today } from '@/lib/format';
import { reminderLink } from '@/lib/share';
import type { Case } from '@/lib/types';
import { courtNow, CourtPick, inCourt } from './Filters';
import { Courts, HeroAmount, HideAmounts, Icon, Meter, Money, ReceivedOf } from './ui';

const days = (n: number) => (n <= 0 ? tr('today') : trn(n, '1 day', '{0} days'));

function waitingText(c: Case, now: string) {
  const last = c.payments[0]?.date;
  const n = daysBetween(last ?? c.date, now);
  if (last) return n <= 0 ? tr('Last payment today') : tr('{0} since last payment', days(n));
  return n <= 0 ? tr('No payment yet, added today') : tr('No payment in {0}', days(n));
}

function CaseRows({ cases, owner, upi, onOpen, line }: {
  cases: Case[];
  owner: string;
  upi: string;
  onOpen: (id: number) => void;
  line: (c: Case) => React.ReactNode;
}) {
  return (
    <ul className="rows split">
      {cases.map((c) => (
        <li key={c.id}>
          <button onClick={() => onOpen(c.id)}>
            <span><b>{own(c.name)}</b>{line(c)}<Money value={c.pending} /></span>
          </button>
          <a className="chip" href={reminderLink(c, owner, upi)} target="_blank" rel="noreferrer"
            aria-label={tr('Remind about {0} on WhatsApp', own(c.name))}>
            <Icon name="chat" size={18} />{tr('Remind')}
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Overview({ cases: all, court: picking, onCourt, owner, upi, onOpen }: { cases: Case[]; court: string; onCourt: (court: string) => void; owner: string; upi: string; onOpen: (id: number) => void }) {
  const hidden = useContext(HideAmounts);
  const court = courtNow(picking, useContext(Courts));
  const cases = all.filter((c) => inCourt(c.court, court));
  const now = today();
  const months = lastMonths(now, 6);
  const [picked, setPicked] = useState<string | null>(null);

  const sum = (list: number[]) => Math.round(list.reduce((a, b) => a + b, 0) * 100) / 100;
  const total = sum(cases.map((c) => c.total));
  // Money on a case without an amount would make this look like more than the total.
  const received = sum(cases.filter((c) => c.total).map((c) => c.received));
  const pending = sum(cases.map((c) => c.pending));
  const open = cases.filter((c) => c.pending > 0);
  const blank = cases.filter((c) => !c.total);

  const payments = cases
    .flatMap((c) => c.payments.map((p) => ({ ...p, name: c.name })))
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  const byMonth = months.map((m) => sum(payments.filter((p) => p.date.startsWith(m)).map((p) => p.amount)));
  const highest = Math.max(...byMonth);
  const selected = picked && months.includes(picked) ? picked : months[5];

  const change = byMonth[5] - byMonth[4];
  const lastMonth = monthName(months[4]);

  // Each pending case appears once: late, promised soon, or waiting.
  const weekEnd = addDays(now, 7);
  const promised = open.filter((c) => c.promised && c.promised <= weekEnd)
    .sort((a, b) => a.promised!.localeCompare(b.promised!));
  const late = promised.filter((c) => c.promised! < now);
  const soon = promised.filter((c) => c.promised! >= now);

  const waiting = open.filter((c) => !promised.includes(c))
    .sort((a, b) => (a.payments[0]?.date ?? a.date).localeCompare(b.payments[0]?.date ?? b.date))
    .slice(0, 5);

  return (
    <>
      <section className="hero">
        <p className="hero-label">{tr('Still to receive')}</p>
        <HeroAmount value={pending} />
        <p className="soft">
          {!hidden && inWords(pending)
            ? trn(open.length, '{1} from {0} case', '{1} from {0} cases', inWords(pending))
            : trn(open.length, 'From {0} case', 'From {0} cases')}
        </p>
        <Meter received={received} total={total} />
        <p className="soft"><ReceivedOf received={received} total={total} /></p>
      </section>

      {all.length > 0 && <div className="filters"><CourtPick value={court} onChange={onCourt} /></div>}
      <div className="columns">
      {blank.length > 0 && (
        <section className="block">
          <h2>{tr('Amount not entered')}</h2>
          <ul className="rows">
            {blank.map((c) => (
              <li key={c.id}>
                <button onClick={() => onOpen(c.id)}>
                  <span><b>{own(c.name)}</b><small>{niceDate(c.date)}</small></span>
                  <span className="enter">{tr('Enter the amount')}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {late.length > 0 && (
        <section className="block">
          <h2>{tr('Promised but late')}</h2>
          <CaseRows cases={late} owner={owner} upi={upi} onOpen={onOpen}
            line={(c) => <small><span className="warn">{promiseWhen(c.promised!, now)}</span> · {niceDate(c.promised!)}</small>} />
        </section>
      )}
      {soon.length > 0 && (
        <section className="block">
          <h2>{tr('Promised in the next 7 days')}</h2>
          <CaseRows cases={soon} owner={owner} upi={upi} onOpen={onOpen}
            line={(c) => <small>{promiseWhen(c.promised!, now)} · {niceDate(c.promised!)}</small>} />
        </section>
      )}

      <section className="block">
        <h2>{tr('Received this month')}</h2>
        <p className="big got"><Money value={byMonth[5]} /></p>
        {!hidden && (
          <p className="soft">
            {change === 0 ? tr('Same as {0}', lastMonth) : tr(change > 0 ? tr('{0} more than {1}') : tr('{0} less than {1}'), rupees(Math.abs(change)), lastMonth)}
          </p>
        )}
        <div className="chart" role="group" aria-label={tr('Received in the last six months')}>
          {months.map((m, i) => (
            <button key={m} aria-pressed={m === selected} onClick={() => setPicked(m)} onPointerEnter={() => setPicked(m)}
              aria-label={`${monthName(m)} ${m.slice(0, 4)}: ${hidden ? tr('amount hidden') : rupees(byMonth[i])}`}>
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
        <h2>{tr('Waiting longest')}</h2>
        {waiting.length ? (
          <CaseRows cases={waiting} owner={owner} upi={upi} onOpen={onOpen}
            line={(c) => <small>{waitingText(c, now)}{c.promised && ` · ${tr('Promised {0}', niceDate(c.promised))}`}</small>} />
        ) : (
          <p className="nothing">{!cases.length ? tr('Cases you add will show here.') : open.length ? tr('All pending cases are promised above.') : tr('Nothing is pending.')}</p>
        )}
      </section>

      {payments.length > 0 && (
        <section className="block">
          <h2>{tr('Latest payments')}</h2>
          <ul className="rows">
            {payments.slice(0, 5).map((p) => (
              <li key={p.id}>
                <button onClick={() => onOpen(p.caseId)}>
                  <span><b>{own(p.name)}</b><small>{niceDate(p.date)}{p.note && ` · ${own(p.note)}`}</small></span>
                  <span className="got"><Money value={p.amount} /></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      </div>
    </>
  );
}
