'use client';

import { tr } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { showMobile } from '@/lib/format';
import { layout, pages, PAPERS, type Measure, type Paper } from '@/lib/paper';
import { dayMonth, type Entry } from './DaySheet';

/** The size of the text on paper, before anything shrinks */
const SIZE = 10.5;

/** Widths as the browser itself will print them. A rough guess until the page has loaded. */
function useMeasure(): Measure {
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
    court: h.court, party: [c.name, c.caseNo].filter(Boolean).join(' '), purpose: h.purpose, contact: showMobile(c.mobile),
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
                <span>{tr('{0}, Vikram Samvat {1}', samvat.english, samvat.samvat)}</span>
              </p>
            )}
          </header>
          <table>
            <colgroup>{columns.map((w, i) => <col key={i} style={{ width: `${(w / all) * 100}%` }} />)}</colgroup>
            <thead>
              <tr><th>{tr('Next date')}</th><th>{tr('Court')}</th><th>{tr('Party Name')}</th><th>{tr('Purpose')}</th><th>{tr('Last date')}</th><th>{tr('Contact no.')}</th></tr>
            </thead>
            <tbody>
              {rows.map((r, i) => r ? (
                <tr key={r.e.h.id}>
                  {/* Empty until the next date is entered, to write in by hand */}
                  <td>{dayMonth(r.e.next)}</td>
                  <td style={size(r.size.court)}>{r.line.court}</td>
                  <td style={size(r.size.party)}><b>{r.e.c.name}</b>{r.e.c.caseNo && ` ${r.e.c.caseNo}`}</td>
                  <td className="purpose" style={size(r.size.purpose)}>{r.line.purpose}</td>
                  <td>{dayMonth(r.e.last)}</td>
                  <td className="contact">{r.line.contact}</td>
                </tr>
              ) : <tr key={`empty${i}`} className="empty-row"><td /><td /><td /><td /><td /><td /></tr>)}
            </tbody>
          </table>
        </div>
      ))}
    </section>
  );
}
