'use client';

import { own } from '@/lib/names';
import { getLang, tr, trn } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { niceDate, today } from '@/lib/format';
import { courtPages, layout, pages, PAPERS, type Measure, type Paper } from '@/lib/paper';
import type { Case, Hearing } from '@/lib/types';
import { dayMonth, type Entry } from './DaySheet';

/** The size of the text on paper, before anything shrinks */
const SIZE = 10.5;

/** Opens the print window. Saved as a PDF, the file gets the page title as its name. */
export function printPage(name: string) {
  const title = document.title;
  document.title = name;
  window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
  window.print();
}

/** The paper size, remembered on this device. Read again when the screen comes into view. */
export function usePaper(active = true) {
  const [paper, setPaper] = useState<Paper>('legal');
  useEffect(() => { if (active) setPaper(localStorage.getItem('paper') === 'a4' ? 'a4' : 'legal'); }, [active]);
  return [paper, (p: Paper) => { setPaper(p); localStorage.setItem('paper', p); }] as const;
}

export function PaperPick({ value, onChange }: { value: Paper; onChange: (paper: Paper) => void }) {
  return (
    <select className="chip" aria-label={tr('Paper size')} value={value} onChange={(e) => onChange(e.target.value as Paper)}>
      {Object.entries(PAPERS).map(([id, p]) => <option key={id} value={id}>{tr('{0} paper', p.name)}</option>)}
    </select>
  );
}

/** Widths as the browser itself will print them. A rough guess until the page has loaded. */
export function useMeasure(): Measure {
  const [measure, setMeasure] = useState<Measure>(() => (text: string) => text.length * 1.9);
  useEffect(() => {
    const pen = document.createElement('canvas').getContext('2d');
    if (!pen) return;
    const family = getComputedStyle(document.body).fontFamily;
    setMeasure(() => (text: string, bold?: boolean) => {
      pen.font = `${bold ? 600 : 400} 100px ${family}`;
      return (pen.measureText(text).width / 100) * SIZE * (25.4 / 72);
    });
  }, []);
  return measure;
}

const size = (n: number) => (n < 1 ? { fontSize: `${(SIZE * n).toFixed(2)}pt` } : undefined);

/** The day on paper: 45 rows a page, with the date and the Hindu date in one line on top. */
export function Printout({ title, samvat, list, paper }: {
  title: string;
  samvat: { hindi: string; english: string; samvat: number } | null;
  list: Entry[];
  paper: Paper;
}) {
  const measure = useMeasure();
  const lines = list.map(({ c, h }) => ({
    court: own(h.court), party: [own(c.name), c.caseNo].filter(Boolean).join(' '), purpose: own(h.purpose),
  }));
  const { columns, sizes } = layout(lines, measure, paper);
  const all = columns.reduce((a, b) => a + b);
  const sheets = pages(list.map((e, i) => ({ e, line: lines[i], size: sizes[i] })));
  return (
    <section className="printout" style={{ '--row': `${PAPERS[paper].row}mm` } as React.CSSProperties}>
      {/* Without a page margin the browser has no place for its own title and time */}
      <style>{`@page { size: ${PAPERS[paper].css}; margin: 0; }`}</style>
      {sheets.map((rows, n) => (
        <div className="paper" key={n}>
          <header>
            <span>{sheets.length > 1 && tr('Page {0} of {1}', n + 1, sheets.length)}</span>
            <h1>{title}</h1>
            {samvat && (
              <p>
                <b lang="hi">{samvat.hindi}</b>
                <span>{[getLang() === 'en' && samvat.english, tr('Vikram Samvat {0}', samvat.samvat)].filter(Boolean).join(', ')}</span>
              </p>
            )}
          </header>
          <table>
            <colgroup>{columns.map((w, i) => <col key={i} style={{ width: `${(w / all) * 100}%` }} />)}</colgroup>
            <thead>
              <tr><th>{tr('Next date')}</th><th>{tr('Court')}</th><th>{tr('Party Name')}</th><th>{tr('Purpose')}</th><th>{tr('Last date')}</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => r ? (
                <tr key={r.e.h.id}>
                  {/* Empty until the next date is entered, to write in by hand */}
                  <td>{dayMonth(r.e.next)}</td>
                  <td style={size(r.size.court)}>{r.line.court}</td>
                  <td style={size(r.size.party)}><b>{own(r.e.c.name)}</b>{r.e.c.caseNo && ` ${r.e.c.caseNo}`}</td>
                  <td className="purpose" style={size(r.size.purpose)}>{r.line.purpose}</td>
                  <td>{dayMonth(r.e.last)}</td>
                </tr>
              ) : <tr key={`empty${i}`} className="empty-row"><td /><td /><td /><td /><td /></tr>)}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}

export type CourtGroup = { court: string; list: { c: Case; next?: Hearing; last?: Hearing }[] };

/** "2026-12-29" -> "29/12/26" */
const shortDate = (h?: Hearing) => h && `${dayMonth(h)}/${h.date.slice(2, 4)}`;

/** The cases of one court, or of every court under its own heading */
export function CourtPrintout({ title: given, groups, paper, measure }: { /** Instead of the court's name, which then gets its heading */ title?: string; groups: CourtGroup[]; paper: Paper; measure: Measure }) {
  const name = (g: CourtGroup) => own(g.court) || tr('Court not entered');
  const count = (n: number) => trn(n, '{0} case', '{0} cases');
  const lines = groups.map((g) => g.list.map(({ c, next, last }, i) => ({
    court: String(i + 1), party: [own(c.name), c.caseNo].filter(Boolean).join(' '), purpose: own((next ?? last)?.purpose ?? ''),
  })));
  const { columns: [date, no, party, purpose], sizes } = layout(lines.flat(), measure, paper, 20);
  const columns = [no, date, party, purpose, date];
  const all = columns.reduce((a, b) => a + b);
  const start = new Map<CourtGroup, number>();
  groups.reduce((n, g) => { start.set(g, n); return n + g.list.length; }, 0);
  const sheets = courtPages(groups, !!given || groups.length > 1);
  const title = given ?? (groups.length === 1 ? name(groups[0]) : tr('Cases by court'));
  // A long court name gets smaller, so that the page number and the date keep their place
  const wide = (measure(title, true) * 14) / SIZE;
  return (
    <section className="printout" style={{ '--row': `${PAPERS[paper].row}mm` } as React.CSSProperties}>
      <style>{`@page { size: ${PAPERS[paper].css}; margin: 0; }`}</style>
      {sheets.map((rows, n) => (
        <div className="paper" key={n}>
          <header>
            <span>{sheets.length > 1 && tr('Page {0} of {1}', n + 1, sheets.length)}</span>
            <h1 style={wide > 105 ? { fontSize: `${((14 * 105) / wide).toFixed(2)}pt` } : undefined}>{title}</h1>
            <p><b>{count(lines.flat().length)}</b><span>{niceDate(today())}</span></p>
          </header>
          <table>
            <colgroup>{columns.map((w, i) => <col key={i} style={{ width: `${(w / all) * 100}%` }} />)}</colgroup>
            <thead>
              <tr><th>{tr('No.')}</th><th>{tr('Next date')}</th><th>{tr('Party Name')}</th><th>{tr('Purpose')}</th><th>{tr('Last date')}</th></tr>
            </thead>
            <tbody>
              {rows.map(({ group, at, more }) => {
                if (at < 0) return (
                  <tr key={`${group.court}-head`} className="court-head"><td colSpan={5}>{name(group)}{more ? ` ${tr('(continued)')}` : `: ${count(group.list.length)}`}</td></tr>
                );
                const { c, next, last } = group.list[at];
                const small = sizes[start.get(group)! + at];
                return (
                  <tr key={c.id}>
                    <td>{at + 1}</td>
                    <td>{shortDate(next)}</td>
                    <td style={size(small.party)}><b>{own(c.name)}</b>{c.caseNo && ` ${c.caseNo}`}</td>
                    <td className="purpose" style={size(small.purpose)}>{own((next ?? last)?.purpose ?? '')}</td>
                    <td>{shortDate(last)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}
