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
    const text = `${c.id} ${c.name} ${c.description} ${c.clientName} ${c.mobile} ${c.caseNo} ${c.cnr}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });

  if (!cases.length && staff) return <div className="empty"><h2>No cases yet</h2><p>Cases appear here once they are added.</p></div>;
  if (!cases.length)
    return (
      <div className="empty">
        <h2>Add your first case</h2>
        <p>Enter the name and total amount. Payments can be added as they arrive.</p>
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
          <li key={c.id}>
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
                  <span><small>Total</small><Money value={c.total} /></span>
                  <span className={c.received ? 'got' : undefined}><small>Received</small><Money value={c.received} /></span>
                  {c.pending > 0 ? (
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
