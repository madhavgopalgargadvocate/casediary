'use client';

import { own } from '@/lib/names';
import { tr } from '@/lib/i18n';
import { useContext, useState } from 'react';
import { ECOURTS_SITE, smsLink } from '@/lib/ecourts';
import { fileSize, longDate, niceDate, promiseWhen, showMobile, today, withName } from '@/lib/format';
import { hearingLink, statementLink } from '@/lib/share';
import type { Case, CaseFile, Hearing, Payment } from '@/lib/types';
import { HeroAmount, Icon, Meter, Money, ReceivedOf, Staff } from './ui';

export function CaseDetail({ item: c, owner, rulings, canCheck, ...on }: {
  item: Case;
  /** The rulings for this case, when the AI is set up */
  rulings: React.ReactNode;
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
        <h1>{own(c.name)}</h1>
        <p className="soft">{!!c.no && tr('No. {0} · ', c.no)}{niceDate(c.date)}{c.court && ` · ${own(c.court)}`}</p>
        {!staff && !c.total && (
          <>
            <button className="button enter" onClick={on.onEdit}>{tr('Enter the amount')}</button>
            {c.received > 0 && <p className="soft"><Money value={c.received} />{' '}{tr('received so far')}</p>}
          </>
        )}
        {!staff && c.total > 0 && <>
        <p className="hero-label">{c.pending > 0 ? tr('Pending') : tr('Fully received')}</p>
        <HeroAmount value={c.pending > 0 ? c.pending : c.received} />
        <Meter received={c.received} total={c.total} />
        <p className="soft"><ReceivedOf received={c.received} total={c.total} /></p>
        </>}
      </section>
      {!staff && <div className="actions">
        <button className="button" onClick={on.onAddPayment}><Icon name="plus" size={20} />{tr('Add payment')}</button>
        <a className="button quiet" href={statementLink(c)} target="_blank" rel="noreferrer">
          <Icon name="chat" size={20} />{tr('WhatsApp')}
        </a>
      </div>}
      <div className="columns">
      {c.pending > 0 && (
        <section className="block">
          <ul className="rows">
            <li>
              <button onClick={on.onPromise}>
                <span>
                  <b>{tr('Promised payment date')}</b>
                  <small>{c.promised ? niceDate(c.promised) : tr('Not set')}</small>
                </span>
                {c.promised ? (
                  <span className={c.promised < today() ? 'warn' : 'when'}>{promiseWhen(c.promised, today())}</span>
                ) : (
                  <span className="when">{tr('Set date')}</span>
                )}
              </button>
            </li>
            {c.promised && c.promised > today() && (
              <li>
                <button onClick={() => on.onCalendar('promise', c.id)}>
                  <span className="when">{tr('Add to iPhone Calendar')}</span>
                  <span className="when"><Icon name="calendar" size={22} /></span>
                </button>
              </li>
            )}
          </ul>
        </section>
      )}
      <section className="block">
        <h2>{tr('Client and court')}</h2>
        <ul className="rows">
          {hasDetails ? (
            <>
              {(c.clientName || c.mobile) && (
                <li>
                  <button onClick={on.onEditDetails}>
                    <span><b>{own(c.clientName) || tr('Client')}</b>{mobiles.length < 2 && <small>{withName(showMobile(c.mobile), own(c.mobileNames[0] ?? '')) || tr('Mobile not added')}</small>}</span>
                    <span className="end"><Icon name="edit" size={18} /></span>
                  </button>
                  {mobiles.map((m, i) => (
                    <div key={m} className="chips row-chips">
                      {mobiles.length > 1 && <span className="number"><span>{showMobile(m)}</span>{c.mobileNames[i] && ` (${own(c.mobileNames[i])})`}</span>}
                      <a className="chip" href={`tel:+${m}`}><Icon name="phone" size={18} />{tr('Call')}</a>
                      <a className="chip" href={`https://wa.me/${m}`} target="_blank" rel="noreferrer"><Icon name="chat" size={18} />{tr('Chat')}</a>
                    </div>
                  ))}
                </li>
              )}
              {(c.caseNo || c.cnr) && (
                <li>
                  <button onClick={on.onEditDetails}>
                    <span><b>{c.caseNo || tr('Court case')}</b><small>{c.cnr ? tr('CNR {0}', c.cnr) : tr('CNR not added')}</small>
                      {c.ecourtsOn && (
                        <small className={c.ecourtsNote ? 'warn' : undefined}>
                          {c.ecourtsNote ? tr(c.ecourtsNote) : `${c.ecourtsStatus === 'DISPOSED' ? tr('Disposed on eCourts') : c.ecourtsNext && c.ecourtsNext >= now ? tr('Next on eCourts: {0}', longDate(c.ecourtsNext)) : tr('No coming date on eCourts yet')} · ${tr('Checked {0}', niceDate(c.ecourtsOn))}`}
                        </small>
                      )}
                    </span>
                    <span className="end"><Icon name="edit" size={18} /></span>
                  </button>
                  {c.cnr && (
                    <div className="chips row-chips">
                      {other && <button className="chip" aria-pressed="true" onClick={on.onUseEcourts}><Icon name="check" size={18} />{tr('Use {0}', longDate(other))}</button>}
                      {canCheck && (
                        <button className={checking ? 'chip busy' : 'chip'} disabled={checking} onClick={async () => {
                          setChecking(true);
                          await on.onCheck();
                          setChecking(false);
                        }}><Icon name="download" size={18} />{checking ? tr('Checking, up to 40 seconds…') : tr('Get date from eCourts')}</button>
                      )}
                      <a className="chip" href={smsLink(c.cnr)}><Icon name="chat" size={18} />{tr('Status by SMS')}</a>
                      <a className="chip" href={ECOURTS_SITE} target="_blank" rel="noreferrer" onClick={() => {
                        navigator.clipboard?.writeText(c.cnr).then(() => on.say(tr('CNR copied. Paste it on eCourts.')), () => {});
                      }}><Icon name="copy" size={18} />{tr('Copy and open eCourts')}</a>
                    </div>
                  )}
                </li>
              )}
            </>
          ) : (
            <li>
              <button onClick={on.onEditDetails}>
                <span className="when">{tr('Add client mobile and CNR')}</span>
                <span className="end"><Icon name="plus" size={20} /></span>
              </button>
            </li>
          )}
        </ul>
      </section>
      {c.description && (
        <section className="block">
          <h2>{tr('Description')}</h2>
          <p className="description">{own(c.description)}</p>
        </section>
      )}
      {!staff && <section className="block">
        <div className="heading">
          <h2>{tr('Payments received')}</h2>
          {c.pending > 0 && <button className="chip" onClick={on.onCollect}><Icon name="qr" size={18} />{tr('UPI QR')}</button>}
        </div>
        {c.payments.length ? (
          <ul className="rows">
            {c.payments.map((p) => (
              <li key={p.id}>
                <button onClick={() => on.onEditPayment(p)}>
                  <span><b>{niceDate(p.date)}</b><small>{own(p.note)}</small></span>
                  <span className="end"><span className="got"><Money value={p.amount} /></span><Icon name="edit" size={18} /></span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="nothing">{tr('No payment yet.')}</p>
        )}
      </section>}

      <section className="block">
        <div className="heading">
          <h2>{tr('Court dates')}</h2>
          <button className="chip" onClick={on.onAddHearing}><Icon name="plus" size={18} />{tr('Add date')}</button>
        </div>
        {c.hearings.length ? (
          <ul className="rows">
            {c.hearings.map((h) => (
              <li key={h.id}>
                <button onClick={() => on.onEditHearing(h)}>
                  <span>
                    <b>{longDate(h.date)}</b>
                    <small>{[h.court, h.purpose].filter(Boolean).map(own).join(' · ')}</small>
                    {h.source === 'ecourts' && <small>{tr('From eCourts')}</small>}
                    {h.outcome && <small className="outcome">{own(h.outcome)}</small>}
                  </span>
                  <span className="end">
                    {!h.closed && <span className={h.date < now ? 'warn' : 'when'}>{h.date < now ? tr('Not updated') : promiseWhen(h.date, now)}</span>}
                    <Icon name="edit" size={18} />
                  </span>
                </button>
                {!h.closed && (
                  <div className="chips row-chips">
                    {h.date <= now && <button className="chip" onClick={() => on.onCloseHearing(h)}><Icon name="check" size={18} />{tr('After court')}</button>}
                    {h.date >= now && <a className="chip" href={hearingLink(c, h, owner)} target="_blank" rel="noreferrer"><Icon name="chat" size={18} />{tr('Tell client')}</a>}
                    {h.date > now && <button className="chip" onClick={() => on.onCalendar('hearing', h.id)}><Icon name="calendar" size={18} />{tr('Calendar')}</button>}
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="nothing">{tr('No court date yet.')}</p>
        )}
      </section>

      {rulings}
      <section className="block">
        <div className="heading">
          <h2>{tr('Photos and papers')}</h2>
          <label className={adding ? 'chip busy' : 'chip'}>
            <input type="file" className="sr" multiple accept="image/*,application/pdf" disabled={adding} aria-label={tr('Add photos or PDF files')}
              onChange={async (e) => {
                const files = [...(e.target.files ?? [])];
                e.target.value = '';
                if (!files.length) return;
                setAdding(true);
                await on.onAddFiles(files);
                setAdding(false);
              }} />
            <Icon name="plus" size={18} />{adding ? tr('Adding…') : tr('Add files')}
          </label>
        </div>
        {c.files.length ? (
          <ul className="rows">
            {c.files.map((f) => (
              <li key={f.id}>
                <button onClick={() => on.onOpenFile(f)}>
                  <span><b>{own(f.name)}</b><small>{f.type === 'image/jpeg' ? tr('Photo') : tr('PDF')} · {niceDate(f.date)} · {fileSize(f.size)}</small></span>
                  <span className="end"><Icon name="forward" size={18} /></span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="nothing">{tr('Add photos of orders and papers, or PDF files.')}</p>
        )}
      </section>

      </div>
      <div className="actions">
        <button className="button quiet" onClick={on.onEdit}><Icon name="edit" size={20} />{tr('Edit case')}</button>
        {!staff && <button className="button quiet danger" onClick={on.onDelete}><Icon name="trash" size={20} />{tr('Delete case')}</button>}
      </div>
    </>
  );
}
