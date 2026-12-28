'use client';

import { useState } from 'react';
import { saveCase, savePayment, savePromise } from '@/app/actions';
import { addDays, groupDigits, parseAmount, rupees, today } from '@/lib/format';
import type { Case, Payment, Result } from '@/lib/types';
import { AmountField, Field, Sheet } from './ui';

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
      {item && <button type="button" className="delete" onClick={p.onDelete}>Delete case</button>}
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
      {item && <button type="button" className="delete" onClick={p.onDelete}>Delete payment</button>}
    </Sheet>
  );
}
