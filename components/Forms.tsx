'use client';

import { inHindi, own } from '@/lib/names';
import { tr, trn } from '@/lib/i18n';
import { useContext, useEffect, useState } from 'react';
import { changePin, saveCourt, saveStaffPin, closeHearing, fileLink, renameFile, saveCase, saveHearing, savePurpose, saveSpellings, saveName, savePayment, savePromise, saveUpi } from '@/app/actions';
import { findNextDate } from '@/lib/ecourts';
import { addDays, amountText, dayName, fileSize, longDate, niceDate, showMobile, parseAmount, rupees, today, weekday } from '@/lib/format';
import { important, loadOf } from '@/lib/load';
import { receiptLink } from '@/lib/share';
import type { Case, CaseFile, Done, Hearing, Payment, Result } from '@/lib/types';
import { Finder, type Filled } from './Finder';
import { AmountField, Courts, Field, Icon, Purposes, Room, Sheet, Staff } from './ui';

/** A random UUID. crypto.randomUUID is missing on plain http, such as a preview over Wi-Fi. */
export function newKey() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

type Common = {
  onClose: () => void;
  /** Runs a change on the server. Resolves to an error message, or null when saved. */
  send: (change: () => Promise<Result>, done: (id?: number) => void) => Promise<string | null>;
  onDelete: () => void;
};

/** Staff do not get to delete. */
function DeleteButton({ onClick, children }: { onClick: () => void; children: string }) {
  if (useContext(Staff)) return null;
  return <button type="button" className="delete" onClick={onClick}><Icon name="trash" size={20} />{children}</button>;
}

/** A future day, with one-tap choices for use during a phone call. */
function PromiseField({ label, value, onChange }: { label: string; value: string; onChange: (day: string) => void }) {
  const choices: [string, number][] = [[tr('Tomorrow'), 1], [tr('7 days'), 7], [tr('15 days'), 15], [tr('30 days'), 30]];
  return (
    <Field label={label} hint={
      <span className="chips">
        {choices.map(([text, n]) => {
          const day = addDays(today(), n);
          return (
            <button key={n} type="button" className="chip" aria-pressed={value === day} onClick={() => onChange(day)}>{text}</button>
          );
        })}
        {value && <button type="button" className="chip plain" onClick={() => onChange('')}>{tr('Clear date')}</button>}
      </span>
    }>
      <input type="date" value={value} min={today()} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export function PromiseSheet({ of, onSaved, ...p }: Omit<Common, 'onDelete'> & { of: Case; onSaved: () => void }) {
  const [day, setDay] = useState(of.promised ?? '');

  async function save() {
    if (day && day !== of.promised && day < today()) return tr('Choose today or a later date.');
    return p.send(() => savePromise(of.id, day || null), onSaved);
  }

  return (
    <Sheet title={tr('Promised date')} onClose={p.onClose} onSave={save}>
      <p className="sheet-context">{own(of.name)}</p>
      <PromiseField label={tr('Payment promised on')} value={day} onChange={setDay} />
    </Sheet>
  );
}

const ADD = '+';

/** One of a list, or a new one typed in, which then joins the list */
function ListField({ label, value, options, add, hint, starred = [], onChange }: {
  label: string;
  value: string;
  options: string[];
  /** The last choice, for typing a new one */
  add: string;
  hint?: React.ReactNode;
  /** Shown with a star */
  starred?: string[];
  onChange: (value: string) => void;
}) {
  const [typed, setTyped] = useState(false);
  if (typed || !options.length)
    return (
      <Field label={label} hint={options.length > 0 && (
        <button type="button" className="when" onClick={() => { setTyped(false); onChange(''); }}>{tr('Choose from the list')}</button>
      )}>
        <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={200} autoFocus={typed} autoComplete="off" enterKeyHint="done" />
      </Field>
    );
  return (
    <Field label={label} hint={hint}>
      <select value={value} onChange={(e) => {
        const other = e.target.value === ADD;
        setTyped(other);
        onChange(other ? '' : e.target.value);
      }}>
        <option value="">{tr('Not chosen')}</option>
        {value && !options.includes(value) && <option value={value}>{own(value)}</option>}
        {options.map((c) => <option key={c} value={c}>{starred.includes(c) ? `★ ${own(c)}` : own(c)}</option>)}
        <option value={ADD}>{add}</option>
      </select>
    </Field>
  );
}

type ListProps = { label: string; value: string; hint?: React.ReactNode; onChange: (value: string) => void };

const CourtField = (p: ListProps) => <ListField {...p} options={useContext(Courts)} add={tr('Add a new court…')} />;
export const PurposeField = (p: ListProps) => <ListField {...p} options={useContext(Purposes)} starred={useContext(Room).stars} add={tr('Add a new purpose…')} />;

/** Below a name typed in English: how the Hindi app shows it */
const asHindi = (text: string) => { const hindi = own(text); return hindi !== text && <span lang="hi">{hindi}</span>; };

/** Puts the Hindi spelling of a name right */
export function SpellingSheet({ word, onClose, onSaved }: { /** '' for a new one */ word: string; onClose: () => void; onSaved: (list: [string, string][]) => void }) {
  const [name, setName] = useState(word);
  const [typed, setTyped] = useState<string | null>(null);
  const hindi = typed ?? inHindi(name);
  async function save() {
    const from = name.toLowerCase().split(/[^a-z]+/).filter(Boolean), to = hindi.split(/\s+/).filter(Boolean);
    if (!from.length) return tr('Write the name in English letters.');
    if (to.length && to.length !== from.length) return tr('Write one Hindi word for each English word.');
    try {
      const r = await saveSpellings(from.map((w, i): [string, string] => [w, to[i] ?? '']));
      if (!r.ok) return tr(r.error);
      onSaved(r.spellings);
      return null;
    } catch {
      return tr('Not saved. Check the internet connection and try again.');
    }
  }
  return (
    <Sheet title={tr('Hindi spelling')} onClose={onClose} onSave={save}>
      <Field label={tr('Name in English')}>
        <input lang="en" value={name} readOnly={!!word} onChange={(e) => { setName(e.target.value); setTyped(null); }} maxLength={100} autoFocus={!word} autoComplete="off" autoCapitalize="words" enterKeyHint="next" />
      </Field>
      <Field label={tr('In Hindi')} hint={tr('This spelling is used everywhere in the Hindi app. Leave it empty to go back to the automatic one.')}>
        <input lang="hi" value={hindi} onChange={(e) => setTyped(e.target.value)} maxLength={200} autoFocus={!!word} autoComplete="off" enterKeyHint="done" />
      </Field>
    </Sheet>
  );
}

/** One purpose of the list in Settings */
export function PurposeSheet({ purpose, used, send, onClose, onDelete, onSaved }: Common & {
  /** Null for a new one */
  purpose: string | null;
  used: number;
  onSaved: () => void;
}) {
  const [name, setName] = useState(purpose ?? '');
  return (
    <Sheet title={purpose === null ? tr('New purpose') : tr('Edit purpose')} onClose={onClose}
      onSave={async () => (name.trim() ? send(() => savePurpose(purpose, name), onSaved) : tr('Enter the purpose.'))}>
      <Field label={tr('Purpose name')} hint={used > 0 && trn(used, 'Used by {0} court date. A new name changes there too.', 'Used by {0} court dates. A new name changes there too.')}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoFocus autoComplete="off" autoCapitalize="words" enterKeyHint="done" />
      </Field>
      {purpose !== null && <DeleteButton onClick={onDelete}>{tr('Remove from the list')}</DeleteButton>}
    </Sheet>
  );
}

/** One court of the list in Settings */
export function CourtSheet({ court, used, send, onClose, onDelete, onSaved }: Common & {
  /** Null for a new one */
  court: string | null;
  used: number;
  onSaved: () => void;
}) {
  const [name, setName] = useState(court ?? '');
  return (
    <Sheet title={court === null ? tr('New court') : tr('Edit court')} onClose={onClose}
      onSave={async () => (name.trim() ? send(() => saveCourt(court, name), onSaved) : tr('Enter the court name.'))}>
      <Field label={tr('Court name')} hint={used > 0 && trn(used, 'Used by {0} case. A new name changes there too.', 'Used by {0} cases. A new name changes there too.')}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoFocus autoComplete="off" enterKeyHint="done" />
      </Field>
      {court !== null && !used && <DeleteButton onClick={onDelete}>{tr('Remove from the list')}</DeleteButton>}
    </Sheet>
  );
}

/** "Rahul Versus Ankur" -> ["Rahul", "Ankur"]. A name without a "V/S" is one party. */
function parties(name: string): [string, string] {
  const m = name.match(/^(.*?\S)\s+(?:v(?:ersu)?s\.?|v\/s\.?|v\.)\s+(\S.*)$/i);
  return m ? [m[1], m[2]] : [name, ''];
}

export function CaseSheet({ item, more, finder, onSaved, ...p }: Common & {
  item?: Case;
  more?: boolean;
  /** For searching eCourts. Missing for staff and until the key is in place. */
  finder?: { owner: string; cnrs: string[] };
  onSaved: (id?: number) => void;
}) {
  const staff = useContext(Staff);
  const courts = useContext(Courts);
  const [key] = useState(newKey);
  const [was] = useState(() => parties(item?.name ?? ''));
  const [first, setFirst] = useState(was[0]);
  const [second, setSecond] = useState(was[1]);
  const [total, setTotal] = useState(item?.total ? amountText(item.total) : '');
  const [date, setDate] = useState(item?.date ?? today());
  const [court, setCourt] = useState(item?.court ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [clientName, setClientName] = useState(item?.clientName ?? '');
  const [mobile, setMobile] = useState(item ? showMobile(item.mobile) : '');
  const [mobile2, setMobile2] = useState(item ? showMobile(item.mobile2) : '');
  const [mobile3, setMobile3] = useState(item ? showMobile(item.mobile3) : '');
  const [mobileNames, setMobileNames] = useState(() => [0, 1, 2].map((i) => item?.mobileNames[i] ?? ''));
  const [caseNo, setCaseNo] = useState(item?.caseNo ?? '');
  const [cnr, setCnr] = useState(item?.cnr ?? '');
  // The coming court date of a saved case, whose purpose can be set here too
  const [coming] = useState(() => item?.hearings.filter((h) => !h.closed && h.date >= today()).sort((a, b) => a.date.localeCompare(b.date))[0]);
  const [purpose, setPurpose] = useState(coming?.purpose ?? '');
  const [filled, setFilled] = useState<Filled | null>(null);
  const [showMore, setShowMore] = useState(more || !!(item?.clientName || item?.mobile || item?.caseNo || item?.cnr));

  /** A new case takes everything. A saved one only gets what was empty, and its CNR. */
  function fill(f: Filled) {
    if (!item) {
      setFirst(f.parties[0].slice(0, 97));
      setSecond(f.parties[1].slice(0, 97));
      setDate(f.next ?? today());
      setPurpose(f.next ? f.purpose : '');
    }
    setCnr(f.cnr);
    if (!item || !caseNo) setCaseNo(f.caseNo.slice(0, 100));
    // What an earlier pick filled in is replaced, what he typed is not.
    if (!description || description === filled?.details) setDescription(f.details);
    if (!clientName || clientName === filled?.client) setClientName(f.client);
    // His own short court names stay as they are. The full name is in the description.
    const own = courts.find((c) => c.toLowerCase() === f.court.toLowerCase());
    if (own && !court) setCourt(own);
    setFilled(f);
    setShowMore(true);
  }
  const fromCourt = !item && !!filled?.next && date === filled.next;
  const listed = !item && date >= today() && (fromCourt || !!purpose.trim());
  const { ask } = useContext(Room);
  /** Asks when the court date that comes from this form fills up its day */
  const hasRoom = () => {
    if (!item) return listed || date > today() ? ask(date, purpose) : true;
    const typed = purpose.trim() !== (coming?.purpose ?? '') ? purpose : undefined;
    if (date === item.date || date <= today()) return typed !== undefined && purposeDay ? ask(purposeDay, typed, coming) : true;
    // The entry on the new day, or the one that moves there with the case date
    const open = item.hearings.filter((h) => !h.closed);
    const old = open.find((h) => h.date === date) ?? open.find((h) => h.source === 'case');
    return ask(date, typed ?? old?.purpose ?? '', old);
  };
  /** The court date the purpose belongs to. None for a day that has passed. */
  const purposeDay = item && date === item.date && coming ? coming.date : date >= today() ? date : coming?.date;

  async function save() {
    const [a, b] = [first.trim(), second.trim()];
    if (!a) return tr('Enter the first party.');
    // Left as it was written before, unless a party changed
    const name = item && a === was[0] && b === was[1] ? item.name : b ? `${a} V/S ${b}` : a;
    const later = !total.trim();
    if (!later && !(parseAmount(total) > 0)) return tr('Check the total amount, or leave it empty.');
    if (!date) return tr('Choose a date.');
    const alone = [mobile, mobile2, mobile3].findIndex((m, i) => !m.trim() && mobileNames[i].trim());
    if (alone >= 0) return tr('Enter the mobile number of {0}, or clear the name.', mobileNames[alone].trim());
    if (!(await hasRoom())) return '';
    return p.send(() => saveCase({ id: item?.id, key, name, date, total: later ? null : parseAmount(total), description, clientName, mobile, mobile2, mobile3, mobileNames, caseNo, cnr, court,
      ...(item
        ? purposeDay && purpose.trim() !== (coming?.purpose ?? '') && { purpose, purposeDay }
        : { listed, purpose: listed ? purpose : '', given: fromCourt && purpose === filled?.purpose }) }), onSaved);
  }

  return (
    <Sheet title={item ? tr('Edit case') : tr('New case')} onClose={p.onClose} onSave={save}>
      {finder && <Finder {...finder} own={item?.cnr} start={item ? was[0] : first} onFill={fill} />}
      <div className="parties">
        <Field label={tr('First party')} hint={asHindi(first)}>
          <input value={first} onChange={(e) => setFirst(e.target.value)} maxLength={97} autoFocus={!item}
            autoComplete="off" autoCapitalize="words" enterKeyHint="next" onKeyDown={(e) => {
              // Enter goes on to the other party instead of saving half a name
              if (e.key !== 'Enter' || e.nativeEvent.isComposing || second) return;
              e.preventDefault();
              e.currentTarget.closest('.parties')?.querySelectorAll('input')[1].focus();
            }} />
        </Field>
        <b>V/S</b>
        <Field label={tr('Second party')} hint={asHindi(second)}>
          <input value={second} onChange={(e) => setSecond(e.target.value)} maxLength={97}
            autoComplete="off" autoCapitalize="words" enterKeyHint="done" />
        </Field>
      </div>
      {!staff && <AmountField label={tr('Total amount (optional)')} value={total} onChange={setTotal} autoFocus={!!item && !item.total && !more} />}
      <Field label={tr('Date')} hint={fromCourt ? tr('Next date from eCourts. It goes in the Diary.') : listed || (date > today() && date !== item?.date) ? tr('Also goes in the Diary as a court date.') : undefined}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      {purposeDay && <PurposeField label={tr('Purpose (optional)')} value={purpose} onChange={setPurpose}
        hint={item && tr('For the court date {0}.', longDate(purposeDay))} />}
      <CourtField label={tr('Court (optional)')} value={court} onChange={setCourt} />
      {!staff && (
        <Field label={tr('Description (optional)')} hint={asHindi(description)}>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={10000} />
        </Field>
      )}
      {/* Closed for a new case, so adding one stays quick */}
      <details open={showMore} onToggle={(e) => setShowMore(e.currentTarget.open)}>
        <summary>{tr('Client and court details')}</summary>
        <Field label={tr('Client name')} hint={asHindi(clientName)}>
          <input value={clientName} onChange={(e) => setClientName(e.target.value)} maxLength={200} autoComplete="off" autoCapitalize="words" enterKeyHint="done" />
        </Field>
        {([['Client mobile', mobile, setMobile], ['Second mobile (optional)', mobile2, setMobile2], ['Third mobile (optional)', mobile3, setMobile3]] as const).map(([label, number, setNumber], i) => (
          <div className="phone" key={label}>
            <Field label={tr(label)} hint={!i && tr('WhatsApp messages use this number.')}>
              <input type="tel" inputMode="tel" value={number} onChange={(e) => setNumber(e.target.value)} maxLength={30} autoComplete="off" />
            </Field>
            <Field label={tr('Name for no. {0}', i + 1)} hint={asHindi(mobileNames[i])}>
              <input value={mobileNames[i]} onChange={(e) => setMobileNames(mobileNames.map((n, k) => (k === i ? e.target.value : n)))} maxLength={60}
                autoComplete="off" autoCapitalize="words" enterKeyHint="done" />
            </Field>
          </div>
        ))}
        <Field label={tr('Case no.')}>
          <input value={caseNo} onChange={(e) => setCaseNo(e.target.value)} maxLength={100} autoComplete="off" enterKeyHint="done" />
        </Field>
        <Field label={tr('CNR no.')} hint={tr('16 letters and digits, for checking the case on eCourts.')}>
          <input value={cnr} onChange={(e) => setCnr(e.target.value.toUpperCase())} maxLength={40} autoComplete="off"
            autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="done" />
        </Field>
      </details>
      {item && <DeleteButton onClick={p.onDelete}>{tr('Delete case')}</DeleteButton>}
    </Sheet>
  );
}

export function PaymentSheet({ of, item, start, owner, onSaved, ...p }: Common & {
  of: Case;
  item?: Payment;
  /** Amount to begin with, after a UPI payment */
  start?: number;
  owner: string;
  onSaved: (paid: { amount: number; date: string; note: string }, pending: number) => void;
}) {
  const [key] = useState(newKey);
  const [amount, setAmount] = useState(item || start ? amountText(item?.amount ?? start ?? 0) : '');
  const [date, setDate] = useState(item?.date ?? today());
  const [note, setNote] = useState(item?.note ?? '');
  // A day that has come is taken as kept by this payment. A later one stays.
  const [next, setNext] = useState(of.promised && of.promised > today() ? of.promised : '');

  // What was still due before this payment
  const due = Math.max(0, Math.round((of.total - of.received + (item?.amount ?? 0)) * 100) / 100);
  const typed = parseAmount(amount) || 0;
  const asksNext = !item && due - typed > 0;
  const extra = Math.round((typed - due) * 100) / 100;

  async function save() {
    if (!(typed > 0)) return tr('Enter the amount received.');
    if (!date) return tr('Choose a date.');
    if (date > today()) return tr('This date is in the future.');
    if (asksNext && next && next < today()) return tr('The next promised date has already passed.');
    return p.send(() => savePayment({ id: item?.id, key, caseId: of.id, amount: typed, date, note, promised: (asksNext && next) || null }),
      () => onSaved({ amount: typed, date, note: note.trim() }, Math.max(0, Math.round((due - typed) * 100) / 100)));
  }

  return (
    <Sheet title={item ? tr('Edit payment') : tr('Add payment')} onClose={p.onClose} onSave={save}>
      <p className="sheet-context">{own(of.name)}</p>
      <AmountField label={tr('Amount received')} value={amount} onChange={setAmount} autoFocus={!item}>
        {due > 0 && typed !== due && extra < 0 && (
          <button type="button" className="chip" onClick={() => setAmount(amountText(due))}>{tr('Full pending {0}', rupees(due))}
          </button>
        )}
        {of.total > 0 && extra > 0 && <span className="warn">{tr('{0} more than what is pending', rupees(extra))}</span>}
      </AmountField>
      <Field label={tr('Date received')}>
        <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label={tr('Description (optional)')}>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} autoComplete="off"
          placeholder={tr('Cash, UPI, cheque number')} enterKeyHint="done" />
      </Field>
      {asksNext && <PromiseField label={tr('Next payment promised on (optional)')} value={next} onChange={setNext} />}
      {item && (
        <a className="button quiet" href={receiptLink(of, item, of.pending, owner)} target="_blank" rel="noreferrer">
          <Icon name="chat" size={20} />{tr('Send receipt')}
        </a>
      )}
      {item && <DeleteButton onClick={p.onDelete}>{tr('Delete payment')}</DeleteButton>}
    </Sheet>
  );
}

/** The case's own open entry on that day, which a next date joins */
const there = (c: Case, day: string) => c.hearings.find((h) => h.date === day && !h.closed);

/** Says the weekday, and how busy that day already is, before he agrees to a date. */
export function DayHint({ day, cases, except }: { day: string; cases: Case[]; except?: number }) {
  const { stars } = useContext(Room);
  if (!day) return null;
  const busy = important(cases, stars, day, except).length;
  const n = cases.flatMap((c) => c.hearings).filter((h) => h.date === day && h.id !== except).length;
  return (
    <span className={weekday(day) === 0 || loadOf(busy) ? 'warn' : 'words'}>
      {dayName(day)}, {n ? trn(n, '{0} other case that day', '{0} other cases that day') : tr('no other case that day')}{busy > 0 && tr(', {0} important', busy)}
    </span>
  );
}

/** The next date and purpose, typed right in the diary list. Enter saves. */
export function NextForm({ cases, of, item, send, onSaved }: Pick<Common, 'send'> & {
  cases: Case[];
  of: Case;
  item: Hearing;
  onSaved: (next: string) => void;
}) {
  const [key] = useState(newKey);
  const [next, setNext] = useState('');
  const [purpose, setPurpose] = useState('');
  const { ask } = useContext(Room);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (!next) return setError(tr('Choose the next date.'));
    if (next <= item.date) return setError(tr('The next date must be after this one.'));
    // With a keyboard, go straight on to the following case.
    const forms = [...document.querySelectorAll<HTMLFormElement>('.next-form')];
    const following = matchMedia('(hover: hover)').matches ? forms[forms.indexOf(e.currentTarget) + 1] : undefined;
    setBusy(true);
    if (!(await ask(next, purpose || there(of, next)?.purpose || '', there(of, next)))) return setBusy(false);
    const problem = await send(() => closeHearing({ id: item.id, key, outcome: '', next, purpose }), () => {
      onSaved(next);
      following?.querySelector('input')?.focus();
    });
    setBusy(false);
    if (problem) setError(problem);
  }

  return (
    <form className="next-form" data-typed={next || purpose ? '' : undefined} onSubmit={submit} onInput={() => setError('')} noValidate aria-label={tr('Next date: {0}', own(of.name))}>
      <Field label={tr('Next date')}>
        <input type="date" value={next} min={addDays(item.date, 1)} onChange={(e) => setNext(e.target.value)} />
      </Field>
      <PurposeField label={tr('Purpose')} value={purpose} onChange={setPurpose} />
      <button className="button" disabled={busy}>{busy ? tr('Saving…') : tr('Save')}</button>
      {(error || next) && <p role="alert">{error ? <span className="warn">{error}</span> : <DayHint day={next} cases={cases} />}</p>}
    </form>
  );
}

export function HearingSheet({ cases, of, item, day, onSaved, ...p }: Common & {
  cases: Case[];
  /** Fixed when opened from a case. Chosen in the form when opened from the diary. */
  of?: Case;
  item?: Hearing;
  day?: string;
  onSaved: () => void;
}) {
  const [key] = useState(newKey);
  const [caseId, setCaseId] = useState(of?.id ?? 0);
  const [date, setDate] = useState(item?.date ?? day ?? '');
  const [court, setCourt] = useState(item?.court ?? of?.court ?? '');
  const [purpose, setPurpose] = useState(item?.purpose ?? '');
  const [outcome, setOutcome] = useState(item?.outcome ?? '');
  const { ask } = useContext(Room);
  const [pasted, setPasted] = useState('');
  const fromText = pasted ? findNextDate(pasted, today()) : null;

  async function save() {
    if (!caseId) return tr('Choose the case.');
    if (!date) return tr('Choose the court date.');
    if (!(await ask(date, purpose, item))) return '';
    return p.send(() => saveHearing({ id: item?.id, key, caseId, date, court, purpose, outcome }), onSaved);
  }

  return (
    <Sheet title={item ? tr('Edit court date') : tr('New court date')} onClose={p.onClose} onSave={save}>
      {of ? (
        <p className="sheet-context">{own(of.name)}</p>
      ) : (
        <Field label={tr('Case')}>
          <select value={caseId} onChange={(e) => {
            const id = Number(e.target.value);
            setCaseId(id);
            setCourt(cases.find((c) => c.id === id)?.court ?? '');
          }}>
            <option value={0}>{tr('Choose a case')}</option>
            {cases.map((c) => <option key={c.id} value={c.id}>{own(c.name)}</option>)}
          </select>
        </Field>
      )}
      {of?.cnr && !item && (
        <Field label={tr('Paste the eCourts SMS to find the date (optional)')} hint={pasted && (
          fromText ? <span className="words">{tr('Found {0}. Please check it.', longDate(fromText))}</span>
            : <span className="warn">{tr('No coming date found in this text.')}</span>
        )}>
          <textarea rows={2} value={pasted} onChange={(e) => {
            setPasted(e.target.value);
            const day = findNextDate(e.target.value, today());
            if (day) setDate(day);
          }} />
        </Field>
      )}
      <Field label={tr('Court date')} hint={date && <DayHint day={date} cases={cases} except={item?.id} />}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <CourtField key={caseId} label={tr('Court (optional)')} value={court} onChange={setCourt} />
      <PurposeField label={tr('Purpose (optional)')} value={purpose} onChange={setPurpose} />
      {item?.closed && (
        <Field label={tr('What happened')}>
          <textarea rows={3} value={outcome} onChange={(e) => setOutcome(e.target.value)} maxLength={2000} />
        </Field>
      )}
      {item && <DeleteButton onClick={p.onDelete}>{tr('Delete court date')}</DeleteButton>}
    </Sheet>
  );
}

/** After court: what happened, and the next date. */
export function CloseSheet({ cases, of, item, onSaved, ...p }: Omit<Common, 'onDelete'> & {
  cases: Case[];
  of: Case;
  item: Hearing;
  onSaved: (next: string | null) => void;
}) {
  const [key] = useState(newKey);
  const [outcome, setOutcome] = useState('');
  const [next, setNext] = useState('');
  const [purpose, setPurpose] = useState('');
  const [none, setNone] = useState(false);
  const { ask } = useContext(Room);

  async function save() {
    if (!none && !next) return tr('Choose the next date, or tick “No next date”.');
    if (!none && next <= item.date) return tr('The next date must be after this one.');
    const day = none ? null : next;
    if (day && !(await ask(day, purpose || there(of, day)?.purpose || '', there(of, day)))) return '';
    return p.send(() => closeHearing({ id: item.id, key, outcome, next: day, purpose }), () => onSaved(day));
  }

  return (
    <Sheet title={tr('After court')} onClose={p.onClose} onSave={save}>
      <p className="sheet-context">{own(of.name)}<small>{longDate(item.date)}{item.purpose && ` · ${own(item.purpose)}`}</small></p>
      <Field label={tr('What happened (optional)')}>
        <textarea rows={2} value={outcome} onChange={(e) => setOutcome(e.target.value)} maxLength={2000} />
      </Field>
      {!none && (
        <>
          <Field label={tr('Next date')} hint={next && <DayHint day={next} cases={cases} />}>
            <input type="date" value={next} min={addDays(item.date, 1)} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <PurposeField label={tr('Next purpose (optional)')} value={purpose} onChange={setPurpose} />
        </>
      )}
      <label className="tick">
        <input type="checkbox" checked={none} onChange={(e) => setNone(e.target.checked)} />
        {tr('No next date')}
      </label>
    </Sheet>
  );
}

/** Runs a settings change that returns no case list. */
async function settle(change: () => Promise<Done>, done: () => void) {
  try {
    const r = await change();
    if (r && !r.ok) return tr(r.error);
    done();
    return null;
  } catch {
    return tr('Not saved. Check the internet connection and try again.');
  }
}

export function NameSheet({ name, onClose, onSaved }: { name: string; onClose: () => void; onSaved: (name: string) => void }) {
  const [value, setValue] = useState(name);
  return (
    <Sheet title={tr('Your name')} onClose={onClose}
      onSave={async () => (value.trim() ? settle(() => saveName(value), () => onSaved(value.trim())) : tr('Enter your name.'))}>
      <Field label={tr('Name')} hint={tr('Used in the greeting and at the end of WhatsApp messages.')}>
        <input value={value} onChange={(e) => setValue(e.target.value)} maxLength={80} autoComplete="name" autoFocus enterKeyHint="done" />
      </Field>
    </Sheet>
  );
}

export function PinSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');

  async function save() {
    if (current.length !== 6) return tr('Enter your current 6-digit PIN.');
    if (next.length !== 6) return tr('The new PIN must be 6 digits.');
    if (next !== again) return tr('The two new PINs do not match.');
    return settle(() => changePin(current, next), onSaved);
  }

  const field = (label: string, value: string, set: (v: string) => void, fill: string) => (
    <Field label={label}>
      <input type="password" inputMode="numeric" autoComplete={fill} maxLength={6} value={value}
        className="pin" onChange={(e) => set(e.target.value.replace(/\D/g, ''))} />
    </Field>
  );

  return (
    <Sheet title={tr('Change PIN')} onClose={onClose} onSave={save}>
      <input type="text" autoComplete="username" value="Case Diary" className="sr" tabIndex={-1} aria-hidden="true" readOnly />
      {field(tr('Current PIN'), current, setCurrent, 'current-password')}
      {field(tr('New PIN (6 digits)'), next, setNext, 'new-password')}
      {field(tr('New PIN again'), again, setAgain, 'new-password')}
      <p className="words">{tr('Other phones and computers will need the new PIN.')}</p>
    </Sheet>
  );
}

export function StaffPinSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');

  async function save() {
    if (next.length !== 6) return tr('The staff PIN must be 6 digits.');
    if (next !== again) return tr('The two PINs do not match.');
    return settle(() => saveStaffPin(next), onSaved);
  }

  const field = (label: string, value: string, set: (v: string) => void) => (
    <Field label={label}>
      <input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={value}
        className="pin" onChange={(e) => set(e.target.value.replace(/\D/g, ''))} />
    </Field>
  );

  return (
    <Sheet title={tr('Staff PIN')} onClose={onClose} onSave={save}>
      {field(tr('Staff PIN (6 digits)'), next, setNext)}
      {field(tr('Staff PIN again'), again, setAgain)}
      <p className="words">{tr('Staff phones will need the new PIN. Your own PIN stays the same.')}</p>
    </Sheet>
  );
}

export function UpiSheet({ upi, onClose, onSaved }: { upi: string; onClose: () => void; onSaved: (upi: string) => void }) {
  const [value, setValue] = useState(upi);
  return (
    <Sheet title="UPI ID" onClose={onClose} onSave={() => settle(() => saveUpi(value), () => onSaved(value.trim()))}>
      <Field quiet label={tr('Your UPI ID')} hint={tr('Used for the payment QR code and in WhatsApp reminders. Check it carefully: money goes to this ID.')}>
        <input value={value} onChange={(e) => setValue(e.target.value)} maxLength={300} autoComplete="off" autoCapitalize="none"
          autoCorrect="off" spellCheck={false} inputMode="email" placeholder="name@okhdfcbank" autoFocus enterKeyHint="done" />
      </Field>
    </Sheet>
  );
}

/** A QR code the client scans with any UPI app. */
export function CollectSheet({ of, upi, name, onClose, onReceived }: {
  of: Case;
  upi: string;
  name: string;
  onClose: () => void;
  onReceived: (amount: number) => void;
}) {
  const [amount, setAmount] = useState(amountText(of.pending));
  const [qr, setQr] = useState('');
  const value = parseAmount(amount) || 0;

  useEffect(() => {
    let live = true;
    const link = `upi://pay?pa=${upi}&pn=${encodeURIComponent(name || tr('Payment'))}&am=${value.toFixed(2)}&cu=INR&tn=${encodeURIComponent(of.name.slice(0, 50))}`;
    if (!value) setQr('');
    else
      import('qrcode').then((q) => q.toDataURL(link, { margin: 2, width: 640, errorCorrectionLevel: 'M' }))
        .then((url) => live && setQr(url), () => live && setQr(''));
    return () => { live = false; };
  }, [value, upi, name, of.name]);

  return (
    <Sheet title={tr('UPI payment')} saveLabel="Received" onClose={onClose}
      onSave={async () => { if (!value) return tr('Enter the amount.'); onReceived(value); return null; }}>
      <p className="sheet-context">{own(of.name)}</p>
      <AmountField label={tr('Amount')} value={amount} onChange={setAmount}>
        {value > 100000 && <span className="warn">{tr('Many banks allow only ₹1 lakh at a time by UPI')}</span>}
      </AmountField>
      <div className="qr">
        {qr ? <img src={qr} alt={tr('UPI QR code for {0} to {1}', rupees(value), upi)} /> : <span>{tr('Enter an amount')}</span>}
        <b>{upi}</b>
      </div>
      <p className="words">{tr('The app cannot see the payment. Check your bank message, then tap Received.')}</p>
    </Sheet>
  );
}

export function FileSheet({ file, onSaved, ...p }: Common & { file: CaseFile; onSaved: () => void }) {
  const [name, setName] = useState(file.name);
  const [link, setLink] = useState('');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState('');
  const [failed, setFailed] = useState(false);
  const photo = file.type === 'image/jpeg';

  // Loaded at once, because the iPhone opens its share menu only right after a tap.
  useEffect(() => {
    let live = true;
    let url = '';
    (async () => {
      const path = await fileLink(file.id);
      if (!path) throw new Error('gone');
      const r = await fetch(path);
      if (!r.ok) throw new Error(String(r.status));
      const data = await r.blob();
      if (!live) return;
      setLink(path);
      setBlob(data);
      if (photo) setPreview((url = URL.createObjectURL(data)));
    })().catch(() => live && setFailed(true));
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [file.id, photo]);

  const full = blob && new File([blob], name.replace(/[\\/:*?"<>|]/g, ' ').replace(/\.(jpe?g|pdf)$/i, '') + (photo ? '.jpg' : '.pdf'), { type: file.type });
  const canShare = !!full && typeof navigator.canShare === 'function' && navigator.canShare({ files: [full] });

  return (
    <Sheet title={photo ? tr('Photo') : tr('PDF')} onClose={p.onClose}
      onSave={async () => (name.trim() ? p.send(() => renameFile(file.id, name), onSaved) : tr('Enter a name for the file.'))}>
      <Field label={tr('Name')} hint={tr('{0} · Added {1}', fileSize(file.size), niceDate(file.date))}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" enterKeyHint="done" />
      </Field>
      {preview && <img className="preview" src={preview} alt={own(file.name)} />}
      {failed ? <p className="warn">{tr('Could not load the file. Check the internet connection and open it again.')}</p> : !blob && <p className="words">{tr('Loading…')}</p>}
      {link && (
        <div className="pair">
          <a className="button quiet" href={link} target="_blank" rel="noreferrer"><Icon name="file" size={20} />{tr('Open')}</a>
          {canShare && (
            <button type="button" className="button quiet" onClick={() => navigator.share({ files: [full] }).catch(() => {})}>
              <Icon name="share" size={20} />{tr('Share')}
            </button>
          )}
        </div>
      )}
      <DeleteButton onClick={p.onDelete}>{tr('Delete file')}</DeleteButton>
    </Sheet>
  );
}
