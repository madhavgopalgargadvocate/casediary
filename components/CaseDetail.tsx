'use client';

import { useContext, useState } from 'react';
import { ECOURTS_SITE, smsLink } from '@/lib/ecourts';
import { fileSize, longDate, niceDate, promiseWhen, showMobile, today } from '@/lib/format';
import { hearingLink, statementLink } from '@/lib/share';
import type { Case, CaseFile, Hearing, Payment } from '@/lib/types';
import { HeroAmount, Icon, Meter, Money, Staff } from './ui';

export function CaseDetail({ item: c, owner, canCheck, ...on }: {
  item: Case;
  /** The ecourtsindia.com key is in place */
  canCheck: boolean;
  owner: string;
  onAddPayment: () => void;
  onEditPayment: (p: Payment) => void;
  onPromise: () => void;
  onCalendar: (kind: 'promise' | 'hearing', id: number) => void;
  onAddHearing: () => void;
  onEditHearing: (h: Hearing) => void;
  onCloseHearing: (h: Hearing) => void;
  onEdit: () => void;
  onEditDetails: () => void;
  onCollect: () => void;
  onCheck: () => Promise<void>;
  onUseEcourts: () => void;
  onAddFiles: (files: File[]) => Promise<void>;
  onOpenFile: (f: CaseFile) => void;
  say: (text: string) => void;
  onDelete: () => void;
}) {
  const now = today();
  const staff = useContext(Staff);
  const [adding, setAdding] = useState(false);
  const [checking, setChecking] = useState(false);
  const other = c.ecourtsNext && c.ecourtsNext >= now && !c.hearings.some((h) => h.date === c.ecourtsNext) ? c.ecourtsNext : null;
  const mobiles = [c.mobile, c.mobile2, c.mobile3].filter(Boolean);
  const hasDetails = !!(c.clientName || c.mobile || c.caseNo || c.cnr);
  return (
    <>
      <section className="hero">
        <h1>{c.name}</h1>
        <p className="soft">{!!c.no && `No. ${c.no} · `}{niceDate(c.date)}{c.court && ` · ${c.court}`}</p>
        {!staff && !c.total && (
          <>
            <button className="button enter" onClick={on.onEdit}>Enter the amount</button>
            {c.received > 0 && <p className="soft"><Money value={c.received} /> received so far</p>}
          </>
        )}
        {!staff && c.total > 0 && <>
        <p className="hero-label">{c.pending > 0 ? 'Pending' : 'Fully received'}</p>
        <HeroAmount value={c.pending > 0 ? c.pending : c.received} />
        <Meter received={c.received} total={c.total} />
        <p className="soft"><Money value={c.received} /> received of <Money value={c.total} /></p>
        </>}
      </section>
      {!staff && <div className="actions">
        <button className="button" onClick={on.onAddPayment}><Icon name="plus" size={20} />Add payment</button>
        <a className="button quiet" href={statementLink(c)} target="_blank" rel="noreferrer">
          <Icon name="chat" size={20} />WhatsApp
        </a>
      </div>}
      <div className="columns">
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
      <section className="block">
        <h2>Client and court</h2>
        <ul className="rows">
          {hasDetails ? (
            <>
              {(c.clientName || c.mobile) && (
                <li>
                  <button onClick={on.onEditDetails}>
                    <span><b>{c.clientName || 'Client'}</b>{mobiles.length < 2 && <small>{showMobile(c.mobile) || 'Mobile not added'}</small>}</span>
                    <span className="end"><Icon name="edit" size={18} /></span>
                  </button>
                  {mobiles.map((m) => (
                    <div key={m} className="chips row-chips">
                      {mobiles.length > 1 && <span className="number">{showMobile(m)}</span>}
                      <a className="chip" href={`tel:+${m}`}><Icon name="phone" size={18} />Call</a>
                      <a className="chip" href={`https://wa.me/${m}`} target="_blank" rel="noreferrer"><Icon name="chat" size={18} />Chat</a>
                    </div>
                  ))}
                </li>
              )}
              {(c.caseNo || c.cnr) && (
                <li>
                  <button onClick={on.onEditDetails}>
                    <span><b>{c.caseNo || 'Court case'}</b><small>{c.cnr ? `CNR ${c.cnr}` : 'CNR not added'}</small>
                      {c.ecourtsOn && (
                        <small className={c.ecourtsNote ? 'warn' : undefined}>
                          {c.ecourtsNote || `${c.ecourtsStatus === 'DISPOSED' ? 'Disposed on eCourts' : c.ecourtsNext && c.ecourtsNext >= now ? `Next on eCourts: ${longDate(c.ecourtsNext)}` : 'No coming date on eCourts yet'} · Checked ${niceDate(c.ecourtsOn)}`}
                        </small>
                      )}
                    </span>
                    <span className="end"><Icon name="edit" size={18} /></span>
                  </button>
                  {c.cnr && (
                    <div className="chips row-chips">
                      {other && <button className="chip" aria-pressed="true" onClick={on.onUseEcourts}><Icon name="check" size={18} />Use {longDate(other)}</button>}
                      {canCheck && (
                        <button className={checking ? 'chip busy' : 'chip'} disabled={checking} onClick={async () => {
                          setChecking(true);
                          await on.onCheck();
                          setChecking(false);
                        }}><Icon name="download" size={18} />{checking ? 'Checking, up to 40 seconds…' : 'Get date from eCourts'}</button>
                      )}
                      <a className="chip" href={smsLink(c.cnr)}><Icon name="chat" size={18} />Status by SMS</a>
                      <a className="chip" href={ECOURTS_SITE} target="_blank" rel="noreferrer" onClick={() => {
                        navigator.clipboard?.writeText(c.cnr).then(() => on.say('CNR copied. Paste it on eCourts.'), () => {});
                      }}><Icon name="copy" size={18} />Copy and open eCourts</a>
                    </div>
                  )}
                </li>
              )}
            </>
          ) : (
            <li>
              <button onClick={on.onEditDetails}>
                <span className="when">Add client mobile and CNR</span>
                <span className="end"><Icon name="plus" size={20} /></span>
              </button>
            </li>
          )}
        </ul>
      </section>
      {c.description && (
        <section className="block">
          <h2>Description</h2>
          <p className="description">{c.description}</p>
        </section>
      )}
      {!staff && <section className="block">
        <div className="heading">
          <h2>Payments received</h2>
          {c.pending > 0 && <button className="chip" onClick={on.onCollect}><Icon name="qr" size={18} />UPI QR</button>}
        </div>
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
      </section>}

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
                    {h.source === 'ecourts' && <small>From eCourts</small>}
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

      <section className="block">
        <div className="heading">
          <h2>Photos and papers</h2>
          <label className={adding ? 'chip busy' : 'chip'}>
            <input type="file" className="sr" multiple accept="image/*,application/pdf" disabled={adding} aria-label="Add photos or PDF files"
              onChange={async (e) => {
                const files = [...(e.target.files ?? [])];
                e.target.value = '';
                if (!files.length) return;
                setAdding(true);
                await on.onAddFiles(files);
                setAdding(false);
              }} />
            <Icon name="plus" size={18} />{adding ? 'Adding…' : 'Add files'}
          </label>
        </div>
        {c.files.length ? (
          <ul className="rows">
            {c.files.map((f) => (
              <li key={f.id}>
                <button onClick={() => on.onOpenFile(f)}>
                  <span><b>{f.name}</b><small>{f.type === 'image/jpeg' ? 'Photo' : 'PDF'} · {niceDate(f.date)} · {fileSize(f.size)}</small></span>
                  <span className="end"><Icon name="forward" size={18} /></span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="nothing">Add photos of orders and papers, or PDF files.</p>
        )}
      </section>

      </div>
      <div className="actions">
        <button className="button quiet" onClick={on.onEdit}><Icon name="edit" size={20} />Edit case</button>
        {!staff && <button className="button quiet danger" onClick={on.onDelete}><Icon name="trash" size={20} />Delete case</button>}
      </div>
    </>
  );
}
