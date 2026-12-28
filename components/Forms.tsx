'use client';

import { useState } from 'react';
import { changePin, closeHearing, saveCase, saveHearing, saveName, savePayment, savePromise } from '@/app/actions';
import { addDays, dayName, groupDigits, longDate, parseAmount, rupees, today, weekday } from '@/lib/format';
import type { Case, Done, Hearing, Payment, Result } from '@/lib/types';
import { AmountField, Field, Icon, Sheet } from './ui';

/** A random UUID. crypto.randomUUID is missing on plain http, such as a preview over Wi-Fi. */
function newKey() {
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

/** A future day, with one-tap choices for use during a phone call. */
function PromiseField({ label, value, onChange }: { label: string; value: string; onChange: (day: string) => void }) {
  const choices: [string, number][] = [['Tomorrow', 1], ['7 days', 7], ['15 days', 15], ['30 days', 30]];
  return (
    <Field label={label} hint={
      <span className="chips">
        {choices.map(([text, n]) => {
          const day = addDays(today(), n);
          return (
            <button key={n} type="button" className="chip" aria-pressed={value === day} onClick={() => onChange(day)}>{text}</button>
          );
        })}
        {value && <button type="button" className="chip plain" onClick={() => onChange('')}>Clear date</button>}
      </span>
    }>
      <input type="date" value={value} min={today()} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

export function PromiseSheet({ of, onSaved, ...p }: Omit<Common, 'onDelete'> & { of: Case; onSaved: () => void }) {
  const [day, setDay] = useState(of.promised ?? '');

  async function save() {
    if (day && day !== of.promised && day < today()) return 'Choose today or a later date.';
    return p.send(() => savePromise(of.id, day || null), onSaved);
  }

  return (
    <Sheet title="Promised date" onClose={p.onClose} onSave={save}>
      <p className="sheet-context">{of.name}</p>
      <PromiseField label="Payment promised on" value={day} onChange={setDay} />
    </Sheet>
  );
}

export function CaseSheet({ item, onSaved, ...p }: Common & { item?: Case; onSaved: (id?: number) => void }) {
  const [key] = useState(newKey);
  const [name, setName] = useState(item?.name ?? '');
  const [total, setTotal] = useState(item ? groupDigits(String(item.total)) : '');
  const [date, setDate] = useState(item?.date ?? today());
  const [description, setDescription] = useState(item?.description ?? '');

  async function save() {
    if (!name.trim()) return 'Enter the case name.';
    if (!(parseAmount(total) > 0)) return 'Enter the total amount.';
    if (!date) return 'Choose a date.';
    return p.send(() => saveCase({ id: item?.id, key, name, date, total: parseAmount(total), description }), onSaved);
  }

  return (
    <Sheet title={item ? 'Edit case' : 'New case'} onClose={p.onClose} onSave={save}>
      <Field label="Case name">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoFocus={!item}
          autoComplete="off" autoCapitalize="words" enterKeyHint="done" />
      </Field>
      <AmountField label="Total amount" value={total} onChange={setTotal} />
      <Field label="Date">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Description (optional)">
        <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
      </Field>
      {item && <button type="button" className="delete" onClick={p.onDelete}><Icon name="trash" size={20} />Delete case</button>}
    </Sheet>
  );
}

export function PaymentSheet({ of, item, onSaved, ...p }: Common & { of: Case; item?: Payment; onSaved: () => void }) {
  const [key] = useState(newKey);
  const [amount, setAmount] = useState(item ? groupDigits(String(item.amount)) : '');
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
    if (!(typed > 0)) return 'Enter the amount received.';
    if (!date) return 'Choose a date.';
    if (date > today()) return 'This date is in the future.';
    if (asksNext && next && next < today()) return 'The next promised date has already passed.';
    return p.send(() => savePayment({ id: item?.id, key, caseId: of.id, amount: typed, date, note, promised: (asksNext && next) || null }), onSaved);
  }

  return (
    <Sheet title={item ? 'Edit payment' : 'Add payment'} onClose={p.onClose} onSave={save}>
      <p className="sheet-context">{of.name}</p>
      <AmountField label="Amount received" value={amount} onChange={setAmount} autoFocus={!item}>
        {due > 0 && typed !== due && extra < 0 && (
          <button type="button" className="chip" onClick={() => setAmount(groupDigits(String(due)))}>
            Full pending {rupees(due)}
          </button>
        )}
        {extra > 0 && <span className="warn">{rupees(extra)} more than what is pending</span>}
      </AmountField>
      <Field label="Date received">
        <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Description (optional)">
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} autoComplete="off"
          placeholder="Cash, UPI, cheque number" enterKeyHint="done" />
      </Field>
      {asksNext && <PromiseField label="Next payment promised on (optional)" value={next} onChange={setNext} />}
      {item && <button type="button" className="delete" onClick={p.onDelete}><Icon name="trash" size={20} />Delete payment</button>}
    </Sheet>
  );
}

const PURPOSES = ['Arguments', 'Evidence', 'Reply', 'Order', 'Appearance'];

function PurposeField({ label, value, onChange }: { label: string; value: string; onChange: (text: string) => void }) {
  return (
    <Field label={label} hint={
      <span className="chips">
        {PURPOSES.map((p) => (
          <button key={p} type="button" className="chip" aria-pressed={value === p} onClick={() => onChange(p)}>{p}</button>
        ))}
      </span>
    }>
      <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={200} autoComplete="off" enterKeyHint="done" />
    </Field>
  );
}

/** Says the weekday, and how busy that day already is, before he agrees to a date. */
function DayHint({ day, cases, except }: { day: string; cases: Case[]; except?: number }) {
  if (!day) return null;
  const n = cases.flatMap((c) => c.hearings).filter((h) => h.date === day && h.id !== except).length;
  return (
    <span className={weekday(day) === 0 ? 'warn' : 'words'}>
      {dayName(day)}, {n ? `${n} other ${n === 1 ? 'case' : 'cases'} that day` : 'no other case that day'}
    </span>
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
  const [court, setCourt] = useState(item?.court ?? of?.hearings[0]?.court ?? '');
  const [purpose, setPurpose] = useState(item?.purpose ?? '');
  const [outcome, setOutcome] = useState(item?.outcome ?? '');

  async function save() {
    if (!caseId) return 'Choose the case.';
    if (!date) return 'Choose the court date.';
    return p.send(() => saveHearing({ id: item?.id, key, caseId, date, court, purpose, outcome }), onSaved);
  }

  return (
    <Sheet title={item ? 'Edit court date' : 'New court date'} onClose={p.onClose} onSave={save}>
      {of ? (
        <p className="sheet-context">{of.name}</p>
      ) : (
        <Field label="Case">
          <select value={caseId} onChange={(e) => {
            const id = Number(e.target.value);
            setCaseId(id);
            setCourt(cases.find((c) => c.id === id)?.hearings[0]?.court ?? '');
          }}>
            <option value={0}>Choose a case</option>
            {cases.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
      )}
      <Field label="Court date" hint={date && <DayHint day={date} cases={cases} except={item?.id} />}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Court and case no. (optional)">
        <input value={court} onChange={(e) => setCourt(e.target.value)} maxLength={200} autoComplete="off" enterKeyHint="done" />
      </Field>
      <PurposeField label="Purpose (optional)" value={purpose} onChange={setPurpose} />
      {item?.closed && (
        <Field label="What happened">
          <textarea rows={3} value={outcome} onChange={(e) => setOutcome(e.target.value)} maxLength={2000} />
        </Field>
      )}
      {item && <button type="button" className="delete" onClick={p.onDelete}><Icon name="trash" size={20} />Delete court date</button>}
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

  async function save() {
    if (!none && !next) return 'Choose the next date, or tick “No next date”.';
    if (!none && next <= item.date) return 'The next date must be after this one.';
    const day = none ? null : next;
    return p.send(() => closeHearing({ id: item.id, key, outcome, next: day, purpose }), () => onSaved(day));
  }

  return (
    <Sheet title="After court" onClose={p.onClose} onSave={save}>
      <p className="sheet-context">{of.name}<small>{longDate(item.date)}{item.purpose && ` · ${item.purpose}`}</small></p>
      <Field label="What happened (optional)">
        <textarea rows={2} value={outcome} onChange={(e) => setOutcome(e.target.value)} maxLength={2000} />
      </Field>
      {!none && (
        <>
          <Field label="Next date" hint={next && <DayHint day={next} cases={cases} />}>
            <input type="date" value={next} min={addDays(item.date, 1)} onChange={(e) => setNext(e.target.value)} />
          </Field>
          <PurposeField label="Next purpose (optional)" value={purpose} onChange={setPurpose} />
        </>
      )}
      <label className="tick">
        <input type="checkbox" checked={none} onChange={(e) => setNone(e.target.checked)} />
        No next date
      </label>
    </Sheet>
  );
}

/** Runs a settings change that returns no case list. */
async function settle(change: () => Promise<Done>, done: () => void) {
  try {
    const r = await change();
    if (r && !r.ok) return r.error;
    done();
    return null;
  } catch {
    return 'Not saved. Check the internet connection and try again.';
  }
}

export function NameSheet({ name, onClose, onSaved }: { name: string; onClose: () => void; onSaved: (name: string) => void }) {
  const [value, setValue] = useState(name);
  return (
    <Sheet title="Your name" onClose={onClose}
      onSave={async () => (value.trim() ? settle(() => saveName(value), () => onSaved(value.trim())) : 'Enter your name.')}>
      <Field label="Name" hint="Used in the greeting and at the end of WhatsApp messages.">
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
    if (current.length !== 6) return 'Enter your current 6-digit PIN.';
    if (next.length !== 6) return 'The new PIN must be 6 digits.';
    if (next !== again) return 'The two new PINs do not match.';
    return settle(() => changePin(current, next), onSaved);
  }

  const field = (label: string, value: string, set: (v: string) => void, fill: string) => (
    <Field label={label}>
      <input type="password" inputMode="numeric" autoComplete={fill} maxLength={6} value={value}
        className="pin" onChange={(e) => set(e.target.value.replace(/\D/g, ''))} />
    </Field>
  );

  return (
    <Sheet title="Change PIN" onClose={onClose} onSave={save}>
      <input type="text" autoComplete="username" value="Case Ledger" className="sr" tabIndex={-1} aria-hidden="true" readOnly />
      {field('Current PIN', current, setCurrent, 'current-password')}
      {field('New PIN (6 digits)', next, setNext, 'new-password')}
      {field('New PIN again', again, setAgain, 'new-password')}
      <p className="words">Other phones and computers will need the new PIN.</p>
    </Sheet>
  );
}
