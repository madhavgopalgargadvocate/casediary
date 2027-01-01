'use client';

import { own } from '@/lib/names';
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Unit } from '@/lib/find';
import { niceDate } from '@/lib/format';
import { getLang, tr, trn } from '@/lib/i18n';
import { copyText, Library, marks, pack, read, type Block, type Book, type Hit } from '@/lib/rulings';
import type { Case, RulingFile } from '@/lib/types';
import { newKey } from './Forms';
import { Mic } from './Mic';
import { Icon } from './ui';

// Kept while the app is open, so going to another tab and back loses nothing.
let files: RulingFile[] | null = null;
let library = new Library([]);
let last = { query: '', book: 0 };

const TOPICS = {
  en: ['Adverse possession', 'Injunction', 'Eviction', 'Order 6 Rule 17', 'Limitation', 'Secondary evidence', 'Specific performance', 'Cheque'],
  hi: ['प्रतिकूल कब्जा', 'निषेधाज्ञा', 'बेदखली', 'आदेश 6 नियम 17', 'परिसीमा', 'द्वितीयक साक्ष्य', 'विनिर्दिष्ट अनुपालना', 'चेक'],
};
const RECENT = 'rulings-searched';
const recent = (): string[] => {
  try { return JSON.parse(localStorage.getItem(RECENT) ?? '[]'); } catch { return []; }
};
const remember = (query: string) => {
  const q = query.trim();
  if (q.length > 1) localStorage.setItem(RECENT, JSON.stringify([q, ...recent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 6)));
};

/** The list, and the text of every file that is not here yet */
async function load(fresh?: RulingFile[]) {
  let now = fresh;
  if (!now) {
    const r = await fetch('/api/rulings', { cache: 'no-store' });
    if (r.status === 401) { window.location.assign('/login'); return; }
    if (!r.ok) throw new Error('rulings');
    now = (await r.json()).files as RulingFile[];
  }
  const have = new Map(library.books.map((b) => [b.id, b]));
  if (files && now.length === have.size && now.every((f) => have.has(f.id))) { files = now; return; }
  const books = await Promise.all(now.map(async (f) => {
    const old = have.get(f.id);
    if (old) return old;
    const r = await fetch(`/api/rulings/${f.id}`);
    if (!r.ok) throw new Error('ruling');
    return read(f.id, f.name, await r.text());
  }));
  library = new Library(books);
  files = now;
}

function Marked({ text, units, loose }: { text: string; units: Unit[]; loose: boolean }) {
  const found = units.length ? marks(text, units, loose) : [];
  if (!found.length) return text;
  let at = 0;
  return (
    <>
      {found.map(([from, to]) => {
        const before = text.slice(at, from);
        at = to;
        return <span key={from}>{before}<mark>{text.slice(from, to)}</mark></span>;
      })}
      {text.slice(at)}
    </>
  );
}

function Lines({ block, units, loose }: { block: Block; units: Unit[]; loose: boolean }) {
  return block.lines.map((l, i) => {
    const text = <Marked text={l.text} units={units} loose={loose} />;
    return <span key={i} style={{ display: 'block' }}>{l.bold ? <b>{text}</b> : text}</span>;
  });
}

const listName = (book: Book, list: number) => book.lists[list].title || book.lists[list].court || (book.lists.length > 1 ? tr('Part {0} of {1}', list + 1, book.lists.length) : '');

export function Rulings({ doc, at, changed, say, onRead, onDelete, onAsk, onAsked }: {
  /** The file being read, or 0 */
  doc: number;
  at: number | null;
  /** Goes up when a file was deleted or restored */
  changed: number;
  say: (text: string) => void;
  onRead: (doc: number, at?: number) => void;
  onDelete: (file: RulingFile) => void;
  onAsk: (ask: { title: string; text: string; action: string; onYes: () => void }) => void;
  onAsked: () => void;
}) {
  const [, redraw] = useState(0);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState('');
  const [query, setQuery] = useState(last.query);
  const [only, setOnly] = useState(last.book);
  const [many, setMany] = useState(30);
  const pick = useRef<HTMLInputElement>(null);
  const asked = useDeferredValue(query);
  last = { query, book: only };

  const start = () => {
    setFailed(false);
    load().then(() => redraw((n) => n + 1), () => setFailed(true));
  };
  useEffect(start, [changed]);

  const chosen = files?.some((f) => f.id === only) ? only : 0;
  const shown = library;
  const result = useMemo(() => shown.search(asked, chosen || undefined), [asked, chosen, shown]);
  useEffect(() => setMany(30), [asked, chosen]);

  async function send(file: File, name: string, replace: number) {
    setBusy(tr('Reading the file…'));
    try {
      const { readWord } = await import('@/lib/word');
      const lines = await readWord(await file.arrayBuffer()).catch((e: Error) => {
        throw new Error(e.message === 'locked' ? tr('This Word file has a password. Save it without one, then add it.') : tr('This is not a Word file. Choose a .doc or .docx file.'));
      });
      const body = pack(lines);
      const entries = read(0, name, body).blocks.filter((b) => b.kind === 'entry').length;
      if (!entries) throw new Error(tr('No text was found in this file.'));
      const packed = await new Response(new Blob([body]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
      const params = new URLSearchParams({ name, key: newKey(), entries: String(entries), ...(replace && { replace: String(replace) }) });
      const answer = await fetch(`/api/rulings?${params}`, { method: 'POST', body: packed })
        .then((r) => r.json() as Promise<{ ok: true; files: RulingFile[] } | { ok: false; error: string }>)
        .catch(() => { throw new Error(tr('Not saved. Check the internet connection and try again.')); });
      if (!answer.ok) throw new Error(tr(answer.error));
      await load(answer.files);
      say(tr('{0} added, {1} rulings', name, entries.toLocaleString('en-IN')));
    } catch (e) {
      say(e instanceof Error && e.message !== 'ruling' ? e.message : tr('The rulings could not be loaded. Check the internet connection.'));
    }
    setBusy('');
  }

  function add(file: File) {
    const name = file.name.replace(/\.(docx?|dotx?)$/i, '').trim().slice(0, 120).replace(/^[a-z]/, (l) => l.toUpperCase()) || 'Word';
    const same = files?.find((f) => f.name.toLowerCase() === name.toLowerCase());
    if (!same) return send(file, name, 0);
    onAsk({
      title: tr('Replace {0}?', name),
      text: tr('A file with this name is already here. The new one takes its place, and the old one stays in Settings under Recently deleted.'),
      action: tr('Replace'),
      onYes: () => { onAsked(); send(file, name, same.id); },
    });
  }

  const picker = (
    <input id="word-file" ref={pick} type="file" hidden accept=".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) add(f); }} />
  );

  if (!files)
    return (
      <div className="rulings">
        {picker}
        {failed ? (
          <div className="reading-file"><p>{tr('The rulings could not be loaded. Check the internet connection.')}</p><button className="button quiet" onClick={start}>{tr('Try again')}</button></div>
        ) : <p className="reading-file" role="status">{tr('Loading…')}</p>}
      </div>
    );

  const book = doc ? shown.books.find((b) => b.id === doc) : undefined;
  if (book)
    return <div className="rulings">{picker}<Reader key={book.id} book={book} at={at} first={asked} onRead={onRead}
      onDelete={() => onDelete(files!.find((f) => f.id === book.id)!)} /></div>;

  if (!files.length)
    return (
      <div className="empty">
        {picker}
        <h2>{tr('Add your Word file of rulings')}</h2>
        <p>{tr('Then find any ruling here by typing or speaking, in Hindi or English.')}</p>
        <button className="button" disabled={!!busy} onClick={() => pick.current?.click()}>{busy || tr('Add Word file')}</button>
        <p>{tr('Old Hindi fonts such as Kruti Dev are turned into normal Hindi.')}</p>
      </div>
    );

  const searching = asked.trim().length > 0;
  const open = (h: { book: Book; block: number }) => { remember(asked); onRead(h.book.id, h.block); };
  const past = recent();

  return (
    <div className="rulings">
      {picker}
      <div className="search">
        <Icon name="search" size={20} />
        <Mic><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr('Injunction, निषेधाज्ञा, 151 CPC')} aria-label={tr('Search all rulings')}
          enterKeyHint="search" autoComplete="off" autoCorrect="off" onKeyDown={(e) => { if (e.key === 'Enter') { remember(query); e.currentTarget.blur(); } }} /></Mic>
      </div>
      {files.length > 1 && searching && (
        <div className="chips" role="group" aria-label={tr('Your Word files')}>
          <button className="chip" aria-pressed={!chosen} onClick={() => setOnly(0)}>{tr('All files')}</button>
          {files.map((f) => <button key={f.id} className="chip" aria-pressed={chosen === f.id} onClick={() => setOnly(f.id)}>{own(f.name)}</button>)}
        </div>
      )}
      {searching ? (
        <>
          {!result.hits.length && !result.lists.length && <p className="nothing">{tr('No ruling found. Try fewer words.')}</p>}
          {!result.all && <p className="hearing-note">{tr('No ruling has all of these words. These come closest.')}</p>}
          {result.hits.length > 0 && <p className="count" role="status">{trn(result.hits.length, '{0} ruling found', '{0} rulings found')}</p>}
          <ul className="hits">
            {result.hits.slice(0, many).map((h) => <HitCard key={`${h.book.id}-${h.block}`} hit={h} units={result.units} loose={result.loose} say={say} onOpen={() => open(h)} onUsed={() => remember(asked)} />)}
          </ul>
          {result.hits.length > many && <button className="button quiet" onClick={() => setMany(many + 30)}>{tr('Show more')}</button>}
          {result.lists.length > 0 && (
            <>
              <h2>{tr('Your lists')}</h2>
              <ul className="contents">
                {result.lists.slice(0, many).map((l) => {
                  const list = l.book.blocks[l.block].list;
                  return (
                    <li key={`${l.book.id}-${list}`}><button onClick={() => open(l)}>
                      <span><Marked text={listName(l.book, list)} units={result.units} loose={result.loose} /></span>
                      <small>{trn(l.book.lists[list].entries, '{0} ruling', '{0} rulings')} · {own(l.book.name)}</small>
                    </button></li>
                  );
                })}
              </ul>
            </>
          )}
        </>
      ) : (
        <>
          {past.length > 0 && <Topics title={tr('Recent searches')} words={past} onPick={setQuery} />}
          <Topics title={tr('Try these')} words={TOPICS[getLang()]} onPick={setQuery} />
          <h2>{tr('Your Word files')}</h2>
          <ul className="files">
            {files.map((f) => (
              <li key={f.id}><button onClick={() => onRead(f.id)}><Icon name="book" /><span><b>{own(f.name)}</b><small>{trn(f.entries, '{0} ruling', '{0} rulings')} · {niceDate(f.date)}</small></span></button>
                <button className="remove" aria-label={tr('Delete {0}', own(f.name))} onClick={() => onDelete(f)}><Icon name="trash" size={20} /></button></li>
            ))}
          </ul>
          <button className="button quiet" disabled={!!busy} onClick={() => pick.current?.click()}>{busy || tr('Add Word file')}</button>
        </>
      )}
    </div>
  );
}

type Found = { name: string; hits: Hit[]; total: number; units: Unit[]; loose: boolean };

/**
 * His own rulings for a case. The AI only names the points of law, from the purpose and the description.
 * What is shown comes out of his Word files, so no citation here can be made up.
 */
export function CaseRulings({ item: c, changed, onRead, onAll }: { item: Case; changed: number; onRead: (doc: number, at?: number) => void; onAll: () => void }) {
  const [found, setFound] = useState<Found[] | null>(null);
  const [problem, setProblem] = useState('');
  const [turn, setTurn] = useState(0);
  const lang = getLang();
  const facts = [c.name, c.clientName, c.description, c.caseNo, c.court, ...c.hearings.map((h) => h.date + h.closed + h.purpose + h.court)].join('|');
  useEffect(() => {
    const stop = new AbortController();
    setFound(null);
    setProblem('');
    (async () => {
      try {
        const r = await fetch(`/api/topics?case=${c.id}`, { method: 'POST', signal: stop.signal });
        const answer = await r.json() as { ok: true; topics: { en: string; hi: string }[] } | { ok: false; error: string };
        if (!answer.ok) { if (!stop.signal.aborted) setProblem(tr(answer.error)); return; }
        if (answer.topics.length) await load();
        if (stop.signal.aborted) return;
        const seen = new Set<string>();
        const list: Found[] = [];
        for (const t of answer.topics) {
          const ways = (lang === 'hi' ? [t.hi, t.en] : [t.en, t.hi]).filter(Boolean);
          // The nearest ones are not good enough here. Every word has to be there.
          const way = ways.map((w) => ({ w, ...library.search(w) })).find((x) => x.all && x.hits.length);
          const hits = way?.hits.filter((h) => !seen.has(`${h.book.id}-${h.block}`)).slice(0, 3) ?? [];
          if (!way || !hits.length) continue;
          for (const h of hits) seen.add(`${h.book.id}-${h.block}`);
          list.push({ name: way.w, hits, total: way.hits.length, units: way.units, loose: way.loose });
        }
        setFound(list);
      } catch {
        if (!stop.signal.aborted) setProblem(tr('The rulings could not be loaded. Check the internet connection.'));
      }
    })();
    return () => stop.abort();
  }, [c.id, facts, changed, turn, lang]);

  return (
    <section className="block case-rulings">
      <h2>{tr('Rulings for this case')}</h2>
      {problem ? (
        <p className="nothing">{problem} <button className="when" onClick={() => setTurn(turn + 1)}>{tr('Try again')}</button></p>
      ) : !found ? <p className="nothing" role="status">{tr('Looking in your rulings…')}</p>
        : !found.length ? <p className="nothing">{tr('No ruling in your files fits this case.')}</p>
          : found.map((f) => (
            <div key={f.name}>
              <h3>{f.name}</h3>
              <ul className="rows">
                {f.hits.map((h) => (
                  <li key={`${h.book.id}-${h.block}`}><button onClick={() => { last = { query: f.name, book: 0 }; onRead(h.book.id, h.block); }}>
                    <span className="ruling"><Lines block={h.book.blocks[h.block]} units={f.units} loose={f.loose} /></span><Icon name="forward" size={18} />
                  </button></li>
                ))}
              </ul>
              {f.total > f.hits.length && <button className="when" onClick={() => { last = { query: f.name, book: 0 }; onAll(); }}>{tr('See all {0}', f.total)}</button>}
            </div>
          ))}
      <p className="soft">{c.description ? '' : `${tr('Write what the case is about in its description, and the rulings fit better.')} `}{tr('AI chose the points. The rulings are from your own files. Check them before use.')}</p>
    </section>
  );
}

function Topics({ title, words, onPick }: { title: string; words: string[]; onPick: (word: string) => void }) {
  return (
    <section>
      <h2>{title}</h2>
      <div className="chips" style={{ paddingTop: 8 }}>{words.map((w) => <button key={w} className="chip" onClick={() => onPick(w)}>{w}</button>)}</div>
    </section>
  );
}

function HitCard({ hit, units, loose, say, onOpen, onUsed }: { hit: Hit; units: Unit[]; loose: boolean; say: (text: string) => void; onOpen: () => void; onUsed: () => void }) {
  const block = hit.book.blocks[hit.block];
  const where = [listName(hit.book, block.list), own(hit.book.name)].filter(Boolean).join(' · ');
  return (
    <li>
      <button className="ruling" onClick={onOpen}><Lines block={block} units={units} loose={loose} /></button>
      <p className="where"><small>{where}{hit.others > 0 && ` · ${trn(hit.others, 'Also in {0} other list', 'Also in {0} other lists')}`}</small></p>
      <div className="hit-actions">
        <button onClick={() => { onUsed(); navigator.clipboard.writeText(copyText(block)).then(() => say(tr('Copied')), () => {}); }}><Icon name="copy" size={18} />{tr('Copy')}</button>
        <a href={`https://wa.me/?text=${encodeURIComponent(copyText(block).slice(0, 3000))}`} target="_blank" rel="noreferrer" onClick={onUsed}><Icon name="chat" size={18} />{tr('WhatsApp')}</a>
        <button onClick={onOpen}><Icon name="book" size={18} />{tr('Read in the file')}</button>
      </div>
    </li>
  );
}

/** One list of a file at a time, as in Word, with its own search and arrows to the next place */
function Reader({ book, at, first, onRead, onDelete }: { book: Book; at: number | null; first: string; onRead: (doc: number, at?: number) => void; onDelete: () => void }) {
  const [query, setQuery] = useState(at === null ? '' : first);
  const asked = useDeferredValue(query);
  const { units, blocks, loose } = useMemo(() => library.within(asked, book.id), [asked, book]);
  const titled = book.lists.some((l) => l.title);
  const contents = at === null && titled;
  const here = Math.min(Math.max(at ?? 0, 0), book.blocks.length - 1);
  const list = book.lists[book.blocks[here].list];
  const n = book.lists.indexOf(list);
  const spot = useRef<HTMLDivElement>(null);
  const typed = useRef(false);

  // Typing takes him to the first place at or after where he is
  useEffect(() => {
    if (!typed.current || !blocks.length) return;
    typed.current = false;
    onRead(book.id, blocks.find((b) => b >= here && at !== null) ?? blocks[0]);
  }, [blocks]);
  useLayoutEffect(() => {
    if (contents) return;
    if (at === null || at === list.from) window.scrollTo(0, 0);
    else spot.current?.scrollIntoView({ block: 'start' });
  }, [at, contents, list]);

  const next = blocks.find((b) => b > (at ?? -1));
  const before = blocks.findLast((b) => b < (at ?? 0));
  const number = at === null ? 0 : blocks.filter((b) => b <= at).length;

  return (
    <>
      <div className="finding">
        <div className="search">
          <Icon name="search" size={20} />
          <Mic><input type="search" value={query} onChange={(e) => { typed.current = true; setQuery(e.target.value); }} placeholder={tr('Find in this file')} aria-label={tr('Find in this file')}
            enterKeyHint="search" autoComplete="off" autoCorrect="off" onKeyDown={(e) => { if (e.key === 'Enter') { if (next !== undefined) onRead(book.id, next); e.currentTarget.blur(); } }} /></Mic>
        </div>
        {units.length > 0 && (
          <div className="found-at">
            <span role="status">{blocks.length ? tr('{0} of {1}', Math.max(number, 1), blocks.length) : tr('Not found')}</span>
            <button aria-label={tr('Previous match')} disabled={before === undefined} onClick={() => onRead(book.id, before)}><Icon name="up" size={20} /></button>
            <button aria-label={tr('Next match')} disabled={next === undefined} onClick={() => onRead(book.id, next)}><Icon name="down" size={20} /></button>
          </div>
        )}
      </div>
      {contents ? (
        <>
          <h2>{own(book.name)}</h2>
          <ul className="contents">
            {book.lists.map((l, i) => l.entries > 0 && (
              <li key={i}><button onClick={() => onRead(book.id, l.from)}><span>{listName(book, i)}</span><small>{trn(l.entries, '{0} ruling', '{0} rulings')}</small></button></li>
            ))}
          </ul>
          <button className="delete" onClick={onDelete}><Icon name="trash" size={18} />{tr('Delete {0}', own(book.name))}</button>
        </>
      ) : (
        <>
          <Pages n={n} book={book} onRead={onRead} />
          <article className="sheet-page">
            {book.blocks.slice(list.from, list.to).map((b, i) => {
              const id = list.from + i;
              const now = id === at && b.kind === 'entry' && blocks.includes(id);
              return <div key={id} ref={id === at ? spot : undefined} className={`block-text is-${b.kind}${now ? ' at' : ''}`}><Lines block={b} units={units} loose={loose} /></div>;
            })}
          </article>
          <Pages n={n} book={book} onRead={onRead} />
          {!titled && <button className="delete" onClick={onDelete}><Icon name="trash" size={18} />{tr('Delete {0}', own(book.name))}</button>}
        </>
      )}
    </>
  );
}

function Pages({ n, book, onRead }: { n: number; book: Book; onRead: (doc: number, at?: number) => void }) {
  if (book.lists.length < 2) return null;
  return (
    <div className="pages">
      <button aria-label={tr('Previous part')} disabled={!n} onClick={() => onRead(book.id, book.lists[n - 1].from)}><Icon name="back" size={20} /></button>
      <span className="count">{tr('Part {0} of {1}', n + 1, book.lists.length)}</span>
      <button aria-label={tr('Next part')} disabled={n === book.lists.length - 1} onClick={() => onRead(book.id, book.lists[n + 1].from)}><Icon name="forward" size={20} /></button>
    </div>
  );
}
