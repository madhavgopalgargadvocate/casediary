'use client';

import { own } from '@/lib/names';
import { tr, trn } from '@/lib/i18n';
import { useState } from 'react';
import { niceDate, today } from '@/lib/format';
import { dueDates } from '@/lib/load';
import type { Case } from '@/lib/types';
import { DateRow, type RowActions } from './DateRow';
import { CourtPick, courtNow, inCourt, useCourtOrder } from './Filters';
import { type CourtGroup, CourtPrintout, PaperPick, printPage, useMeasure, usePaper } from './Printout';
import { Courts, Icon } from './ui';
import { useContext } from 'react';

/** Cases whose date has passed without a next one, court by court, the longest waiting first */
export function DueList({ cases, ...actions }: { cases: Case[] } & RowActions) {
  const [picked, setPicked] = useState('');
  const court = courtNow(picked, useContext(Courts));
  const { compare } = useCourtOrder();
  const [paper, setPaper] = usePaper();
  const measure = useMeasure();
  const every = dueDates(cases, today());
  const due = every.map((e) => ({ ...e, court: e.h.court || e.c.court })).filter((e) => inCourt(e.court, court));
  const found = new Map<string, { court: string; list: typeof due }>();
  for (const e of due) {
    const key = e.court.toLowerCase();
    if (!found.has(key)) found.set(key, { court: e.court, list: [] });
    found.get(key)!.list.push(e);
  }
  const groups = [...found.values()].sort((a, b) => compare(a.court, b.court));
  // On paper the next date stays empty, to write in at the court
  const sheets: CourtGroup[] = groups.map((g) => ({ court: g.court, list: g.list.map(({ c, h }) => ({ c, last: h })) }));

  if (!every.length)
    return (
      <div className="empty">
        <h2>{tr('Nothing is due')}</h2>
        <p>{tr('When a court date passes and its next date is not entered, the case comes here.')}</p>
      </div>
    );
  return (
    <>
      <div className="filters due-filter"><CourtPick value={court} onChange={setPicked} /></div>
      <section className="block">
        <div className="heading due-heading">
          <h2>{trn(due.length, '{0} case due', '{0} cases due')}</h2>
          {due.length > 0 && (
            <span className="chips">
              <button className="chip" onClick={() => printPage(`${tr('Due list')} ${niceDate(today())}`)}><Icon name="print" size={18} />{tr('Print')}</button>
              <PaperPick value={paper} onChange={setPaper} />
            </span>
          )}
        </div>
        <p className="soft">{tr('The date has passed and the next date is not entered.')}</p>
      </section>
      {!due.length && <p className="nothing">{tr('No case of this court is due.')}</p>}
      {groups.map((g) => (
        <section className="block due" key={g.court.toLowerCase()}>
          <h2>{own(g.court) || tr('Court not entered')}: {g.list.length}</h2>
          <ul className="rows split">{g.list.map(({ c, h }) => <DateRow key={h.id} c={c} h={h} cases={cases} {...actions} />)}</ul>
        </section>
      ))}
      {/* Only on paper */}
      {due.length > 0 && <CourtPrintout title={tr('Due list')} groups={sheets} paper={paper} measure={measure} />}
    </>
  );
}
