'use client';

import { niceDate, promiseWhen, today } from '@/lib/format';
import { statementLink } from '@/lib/share';
import type { Case, Payment } from '@/lib/types';
import { HeroAmount, Icon, Meter, Money } from './ui';

export function CaseDetail({ item: c, onAddPayment, onEditPayment, onPromise, onCalendar }: {
  item: Case;
  onAddPayment: () => void;
  onEditPayment: (p: Payment) => void;
  onPromise: () => void;
  onCalendar: () => void;
}) {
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
        <button className="button" onClick={onAddPayment}><Icon name="plus" size={20} />Add payment</button>
        <a className="button quiet" href={statementLink(c)} target="_blank" rel="noreferrer">
          <Icon name="chat" size={20} />WhatsApp
        </a>
      </div>
      {c.pending > 0 && (
        <section className="block">
          <ul className="rows">
            <li>
              <button onClick={onPromise}>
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
                <button onClick={onCalendar}>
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
                <button onClick={() => onEditPayment(p)}>
                  <span><b>{niceDate(p.date)}</b><small>{p.note}</small></span>
                  <span className="got"><Money value={p.amount} /></span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="nothing">No payment yet.</p>
        )}
      </section>
    </>
  );
}
