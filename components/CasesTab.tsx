'use client';

import { own } from '@/lib/names';
import { tr, trn } from '@/lib/i18n';
import { useContext, useState } from 'react';
import { flushSync } from 'react-dom';
import { addDays, longDate, niceDate, promiseWhen, today } from '@/lib/format';
import type { Case } from '@/lib/types';
import { courtNow, CourtPick, inCourt, Pick, useCourtOrder } from './Filters';
import { inText } from '@/lib/find';
import { Mic } from './Mic';
import { type CourtGroup, CourtPrintout, PaperPick, printPage, useMeasure, usePaper } from './Printout';
import { Courts, Icon, Money, Staff } from './ui';

/** The next court date still to come, or '' */
const nextDate = (c: Case, now: string) =>
  c.hearings.filter((h) => !h.closed && h.date >= now).map((h) => h.date).sort()[0] ?? '';

const NONE = { court: '', when: '', from: '', to: '', money: '', sort: '' };

/** A case with its next court date and the one before that */
function withDates(c: Case, now: string) {
  const day = nextDate(c, now);
  const next = c.hearings.find((h) => !h.closed && h.date === day);
  const last = c.hearings.filter((h) => !next || h.date < next.date).sort((a, b) => b.date.localeCompare(a.date))[0];
  return { c, next, last };
}

export function CasesTab({ active, cases, onOpen, onAdd, onImport }: { /** On the screen now */ active: boolean; cases: Case[]; onOpen: (id: number) => void; onAdd: () => void; onImport: () => void }) {
  const staff = useContext(Staff);
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [picked, setPicked] = useState(NONE);
  const set = (change: Partial<typeof NONE>) => setPicked((p) => ({ ...p, ...change }));
  const f = { ...picked, court: courtNow(picked.court, useContext(Courts)) };
  const courtOrder = useCourtOrder();
  const [byCourt, setByCourt] = useState(false);
  // What goes on paper: a court, '-' for no court, or '' for all of them. Null until he prints.
  const [printed, setPrinted] = useState<string | null>(null);
  const [paper, setPaper] = usePaper(active);
  const measure = useMeasure();
  const now = today();

  const inTime = (c: Case) => {
    const next = nextDate(c, now);
    if (f.when === 'none') return !next;
    if (f.when === 'missed') return c.hearings.some((h) => !h.closed && h.date < now);
    if (f.when === 'range') return c.hearings.some((h) => (!f.from || h.date >= f.from) && (!f.to || h.date <= f.to));
    if (f.when) return !!next && next >= addDays(now, f.when === '1' ? 1 : 0) && next <= addDays(now, Number(f.when));
    return true;
  };
  const inMoney = (c: Case) =>
    f.money === 'pending' ? c.pending > 0 : f.money === 'cleared' ? c.total > 0 && !c.pending : f.money === 'blank' ? !c.total : true;
  const byName = (a: Case, b: Case) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  // Empty ones always last
  const byText = (a: string, b: string) => (a && b ? a.localeCompare(b) : a ? -1 : b ? 1 : 0);
  const orders: Record<string, (a: Case, b: Case) => number> = {
    old: (a, b) => a.id - b.id,
    az: byName,
    za: (a, b) => byName(b, a),
    next: (a, b) => byText(nextDate(a, now), nextDate(b, now)) || byName(a, b),
    court: (a, b) => courtOrder.compare(a.court, b.court) || byName(a, b),
    pending: (a, b) => b.pending - a.pending || byName(a, b),
  };
  const on = [f.court, f.when, f.money].filter(Boolean).length;
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = cases.filter((c) => {
    const text = `${c.no || ''} ${c.name} ${c.description} ${c.clientName} ${c.mobile} ${c.mobile2} ${c.mobile3} ${c.mobileNames.join(' ')} ${c.caseNo} ${c.cnr} ${c.court}`;
    return inText(words, `${text} ${own(text)}`.toLowerCase()) && inCourt(c.court, f.court) && inTime(c) && inMoney(c);
  });
  if (f.sort) shown.sort(orders[f.sort]);

  // Every court with its cases, in his order of courts
  const groups: CourtGroup[] = [];
  if (byCourt || f.court) {
    const found = new Map<string, CourtGroup>();
    for (const c of f.sort ? shown : [...shown].sort(byName)) {
      const key = c.court.toLowerCase();
      if (!found.has(key)) found.set(key, { court: c.court, list: [] });
      found.get(key)!.list.push(withDates(c, now));
    }
    groups.push(...[...found.values()].sort((a, b) => courtOrder.compare(a.court, b.court)));
  }
  const courtList = byCourt && !f.court;
  const onPaper = printed === null ? [] : groups.filter((g) => inCourt(g.court, printed));
  const nameOf = (court: string) => (court && court !== '-' ? own(court) : tr('Court not entered'));
  function print(court: string) {
    // The page has to be there before the print window opens
    flushSync(() => setPrinted(court));
    printPage(`${court ? nameOf(court) : tr('Cases by court')} ${niceDate(now)}`);
  }
  // A court opens A to Z, unless he chose an order
  const openCourt = (court: string) => { set({ court, sort: f.sort || 'az' }); window.scrollTo(0, 0); };
  const show = (courts: boolean) => { setByCourt(courts); set({ court: '', sort: f.sort === 'az' ? '' : f.sort }); };

  if (!cases.length)
    return (
      <div className="empty">
        <h2>{tr('Add your first case')}</h2>
        <p>{staff ? tr('Enter the case name and date.') : tr('Enter the name. The amount and payments can be added later.')}</p>
        <button className="button" onClick={onAdd}>{tr('New case')}</button>
        {!staff && <button className="button quiet" onClick={onImport}>{tr('Bring in all your cases')}</button>}
      </div>
    );

  return (
    <>
      <div className="search">
        <Icon name="search" size={20} />
        <Mic><input type="search" placeholder={tr('Name, mobile, case no.')} aria-label={tr('Search cases')} value={search}
          onChange={(e) => setSearch(e.target.value)} enterKeyHint="search" autoComplete="off" /></Mic>
        {/* A phone opens the filters with this. A laptop always shows them. */}
        <button className={on || f.sort ? 'filter on' : 'filter'} onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters}
          aria-label={on ? tr('Filters, {0} on', on) : tr('Filters')}><Icon name="filter" size={22} /></button>
      </div>
      <div className={showFilters ? 'filters' : 'filters folded'}>
        <CourtPick value={f.court} onChange={(court) => set({ court })} />
        <Pick label={tr('Court date')} value={f.when} onChange={(when) => set({ when })} options={[
          ['', tr('Any date')], ['0', tr('Today')], ['1', tr('Tomorrow')], ['7', tr('Next 7 days')], ['30', tr('Next 30 days')],
          ['missed', tr('Next date not entered')], ['none', tr('No coming date')], ['range', tr('Choose dates…')]]} />
        {!staff && <Pick label={tr('Amount')} value={f.money} onChange={(money) => set({ money })} options={[
          ['', tr('Any amount')], ['pending', tr('Pending')], ['cleared', tr('Cleared')], ['blank', tr('Amount not entered')]]} />}
        <Pick label={tr('Order')} value={f.sort} onChange={(sort) => set({ sort })} options={[
          ['', tr('Newest first')], ['old', tr('Oldest first')], ['az', tr('Name A to Z')], ['za', tr('Name Z to A')], ['next', tr('Next court date')], ['court', courtOrder.label],
          ...(staff ? [] : [['pending', tr('Most pending')] as [string, string]])]} />
        {f.when === 'range' && (
          <div className="range">
            <label>{tr('From')}<input type="date" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} /></label>
            <label>{tr('To')}<input type="date" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} /></label>
          </div>
        )}
      </div>
      <div className="views segments">
        <button aria-pressed={!byCourt} onClick={() => show(false)}>{tr('All cases')}</button>
        <button aria-pressed={byCourt} onClick={() => show(true)}>{tr('By court')}</button>
      </div>
      {on > 0 && (
        <p className="found" role="status">{tr('{0} of {1} cases', shown.length, cases.length)}{' '}<button className="when" onClick={() => setPicked({ ...NONE, sort: f.sort })}>{tr('Clear filters')}</button></p>
      )}
      {(courtList || f.court) && shown.length > 0 && (
        <div className="heading court-heading">
          <h2>{courtList ? trn(groups.filter((g) => g.court).length, '{0} court', '{0} courts') : nameOf(f.court)}</h2>
          <span className="chips">
            <button className="chip" onClick={() => print(f.court)}><Icon name="print" size={18} />{courtList ? tr('Print all') : tr('Print')}</button>
            <PaperPick value={paper} onChange={setPaper} />
          </span>
        </div>
      )}
      {courtList ? (
        <ul className="rows split courts">
          {groups.map(({ court, list }) => (
            <li key={court.toLowerCase()}>
              <button onClick={() => openCourt(court || '-')}><span><b>{nameOf(court)}</b><small>{trn(list.length, '{0} case', '{0} cases')}</small></span><Icon name="forward" size={18} /></button>
              <button className="chip" aria-label={tr('Print {0}', nameOf(court))} onClick={() => print(court || '-')}><Icon name="print" size={18} /></button>
            </li>
          ))}
        </ul>
      ) : <ul className="ledger">
        {shown.map((c) => (
          // Red while even one rupee is pending, green once all of it has come
          <li key={c.id} className={!c.total ? undefined : c.pending > 0 ? 'owed' : 'paid'}>
            <button onClick={() => onOpen(c.id)}>
              {!!c.no && <span className="serial"><span className="sr">{tr('Serial no.')}{' '}</span>{c.no}</span>}
              <span className="entry">
                <strong>{own(c.name)}</strong>
                <small>{niceDate(c.date)}{c.description && ` · ${own(c.description)}`}</small>
                {(c.court || nextDate(c, now)) && <small>{[own(c.court), nextDate(c, now) && tr('Next {0}', longDate(nextDate(c, now)))].filter(Boolean).join(' · ')}</small>}
                {c.promised && c.pending > 0 && (
                  <small className={c.promised < today() ? 'warn' : undefined}>
                    {c.promised < today() ? tr('Promised payment {0}', promiseWhen(c.promised, today())) : tr('Promised {0}', niceDate(c.promised))}
                  </small>
                )}
                {staff ? <small>{[c.caseNo, own(c.clientName)].filter(Boolean).join(' · ')}</small> : <span className="figures">
                  {c.total ? <span><small>{tr('Total')}</small><Money value={c.total} /></span> : <span className="enter">{tr('Enter the amount')}</span>}
                  {(!!c.total || c.received > 0) && <span className={c.received ? 'got' : undefined}><small>{tr('Received')}</small><Money value={c.received} /></span>}
                  {!c.total ? null : c.pending > 0 ? (
                    <span className="due"><small>{tr('Pending')}</small><Money value={c.pending} /></span>
                  ) : (
                    <span className="got"><small>{tr('Pending')}</small><span className="cleared"><Icon name="check" size={16} />{tr('Cleared')}</span></span>
                  )}
                </span>}
              </span>
            </button>
          </li>
        ))}
      </ul>}
      {!shown.length && <p className="nothing">{search.trim() ? (on ? tr('No case matches “{0}” with these filters.', search) : tr('No case matches “{0}”.', search)) : tr('No case matches these filters.')}</p>}
      {/* Only on paper */}
      {active && onPaper.length > 0 && <CourtPrintout groups={onPaper} paper={paper} measure={measure} />}
    </>
  );
}
