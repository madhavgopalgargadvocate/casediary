'use client';

import { useContext, useState } from 'react';
import { niceDate, promiseWhen, today } from '@/lib/format';
import type { Case } from '@/lib/types';
import { Icon, Money, Staff } from './ui';

export function CasesTab({ cases, onOpen, onAdd }: { cases: Case[]; onOpen: (id: number) => void; onAdd: () => void }) {
  const staff = useContext(Staff);
  const [search, setSearch] = useState('');
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = cases.filter((c) => {
    const text = `${c.id} ${c.name} ${c.description} ${c.clientName} ${c.mobile} ${c.mobile2} ${c.mobile3} ${c.caseNo} ${c.cnr}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });

  if (!cases.length)
    return (
      <div className="empty">
        <h2>Add your first case</h2>
        <p>{staff ? 'Enter the case name and date.' : 'Enter the name. The amount and payments can be added later.'}</p>
        <button className="button" onClick={onAdd}>New case</button>
      </div>
    );

  return (
    <>
      <div className="search">
        <Icon name="search" size={20} />
        <input type="search" placeholder="Search name, mobile, case no." aria-label="Search cases" value={search}
          onChange={(e) => setSearch(e.target.value)} enterKeyHint="search" autoComplete="off" />
      </div>
      <ul className="ledger">
        {shown.map((c) => (
          // Red while even one rupee is pending, green once all of it has come
          <li key={c.id} className={!c.total ? undefined : c.pending > 0 ? 'owed' : 'paid'}>
            <button onClick={() => onOpen(c.id)}>
              <span className="serial"><span className="sr">Serial no. </span>{c.id}</span>
              <span className="entry">
                <strong>{c.name}</strong>
                <small>{niceDate(c.date)}{c.description && ` · ${c.description}`}</small>
                {c.promised && c.pending > 0 && (
                  <small className={c.promised < today() ? 'warn' : undefined}>
                    {c.promised < today() ? `Promised payment ${promiseWhen(c.promised, today())}` : `Promised ${niceDate(c.promised)}`}
                  </small>
                )}
                {staff ? <small>{[c.caseNo, c.clientName].filter(Boolean).join(' · ')}</small> : <span className="figures">
                  {c.total ? <span><small>Total</small><Money value={c.total} /></span> : <span className="enter">Enter the amount</span>}
                  {(!!c.total || c.received > 0) && <span className={c.received ? 'got' : undefined}><small>Received</small><Money value={c.received} /></span>}
                  {!c.total ? null : c.pending > 0 ? (
                    <span className="due"><small>Pending</small><Money value={c.pending} /></span>
                  ) : (
                    <span className="got"><small>Pending</small><span className="cleared"><Icon name="check" size={16} />Cleared</span></span>
                  )}
                </span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!shown.length && <p className="nothing">No case matches “{search}”.</p>}
    </>
  );
}
