'use client';

import { longDate, niceDate, promiseWhen, today } from '@/lib/format';
import { hearingLink, statementLink } from '@/lib/share';
import type { Case, Hearing, Payment } from '@/lib/types';
import { HeroAmount, Icon, Meter, Money } from './ui';

export function CaseDetail({ item: c, owner, ...on }: {
  item: Case;
  owner: string;
  onAddPayment: () => void;
  onEditPayment: (p: Payment) => void;
  onPromise: () => void;
  onCalendar: (kind: 'promise' | 'hearing', id: number) => void;
  onAddHearing: () => void;
  onEditHearing: (h: Hearing) => void;
  onCloseHearing: (h: Hearing) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const now = today();
  return (
    <>
      <section className="hero">
        <h1>{c.name}</h1>
        <p className="soft">No. {c.id} · {niceDate(c.date)}</p>
        <p className="hero-label">{c.pending > 0 ? 'Pending' : 'Fully received'}</p>
        <HeroAmount value={c.pending > 0 ? c.pending : c.received} />
        <Meter received={c.received} total={c.total} />
        <p className="soft"><Money value={c.received} /> received of <Money value={c.total} /></p>
      </section>
      <div className="actions">
        <button className="button" onClick={on.onAddPayment}><Icon name="plus" size={20} />Add payment</button>
        <a className="button quiet" href={statementLink(c)} target="_blank" rel="noreferrer">
          <Icon name="chat" size={20} />WhatsApp
        </a>
      </div>
      {c.pending > 0 && (
        <section className="block">
          <ul className="rows">
            <li>
              <button onClick={on.onPromise}>
                <span>
                  <b>Promised payment date</b>
                  <small>{c.promised ? niceDate(c.promised) : 'Not set'}</small>
                </span>
                {c.promised ? (
                  <span className={c.promised < today() ? 'warn' : 'when'}>{promiseWhen(c.promised, today())}</span>
                ) : (
                  <span className="when">Set date</span>
                )}
              </button>
            </li>
            {c.promised && c.promised > today() && (
              <li>
                <button onClick={() => on.onCalendar('promise', c.id)}>
                  <span className="when">Add to iPhone Calendar</span>
                  <span className="when"><Icon name="calendar" size={22} /></span>
                </button>
              </li>
            )}
          </ul>
        </section>
      )}
      {c.description && (
        <section className="block">
          <h2>Description</h2>
          <p className="description">{c.description}</p>
        </section>
      )}
      <section className="block">
        <h2>Payments received</h2>
        {c.payments.length ? (
          <ul className="rows">
            {c.payments.map((p) => (
              <li key={p.id}>
                <button onClick={() => on.onEditPayment(p)}>
                  <span><b>{niceDate(p.date)}</b><small>{p.note}</small></span>
                  <span className="end"><span className="got"><Money value={p.amount} /></span><Icon name="edit" size={18} /></span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="nothing">No payment yet.</p>
        )}
      </section>

      <section className="block">
        <div className="heading">
          <h2>Court dates</h2>
          <button className="chip" onClick={on.onAddHearing}><Icon name="plus" size={18} />Add date</button>
        </div>
        {c.hearings.length ? (
          <ul className="rows">
            {c.hearings.map((h) => (
              <li key={h.id}>
                <button onClick={() => on.onEditHearing(h)}>
                  <span>
                    <b>{longDate(h.date)}</b>
                    <small>{[h.court, h.purpose].filter(Boolean).join(' · ')}</small>
                    {h.outcome && <small className="outcome">{h.outcome}</small>}
                  </span>
                  <span className="end">
                    {!h.closed && <span className={h.date < now ? 'warn' : 'when'}>{h.date < now ? 'Not updated' : promiseWhen(h.date, now)}</span>}
                    <Icon name="edit" size={18} />
                  </span>
                </button>
                {!h.closed && (
                  <div className="chips row-chips">
                    {h.date <= now && <button className="chip" onClick={() => on.onCloseHearing(h)}><Icon name="check" size={18} />After court</button>}
                    {h.date >= now && <a className="chip" href={hearingLink(c, h, owner)} target="_blank" rel="noreferrer"><Icon name="chat" size={18} />Tell client</a>}
                    {h.date > now && <button className="chip" onClick={() => on.onCalendar('hearing', h.id)}><Icon name="calendar" size={18} />Calendar</button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="nothing">No court date yet.</p>
        )}
      </section>

      <div className="actions">
        <button className="button quiet" onClick={on.onEdit}><Icon name="edit" size={20} />Edit case</button>
        <button className="button quiet danger" onClick={on.onDelete}><Icon name="trash" size={20} />Delete case</button>
      </div>
    </>
  );
}
