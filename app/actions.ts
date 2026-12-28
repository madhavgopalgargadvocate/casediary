'use server';

import { redirect } from 'next/navigation';
import { calendarToken, isSignedIn, setPin, signIn, signOut, signOutOthers } from '@/lib/auth';
import { getCases, getDeleted } from '@/lib/data';
import { query } from '@/lib/db';
import { isDay, today } from '@/lib/format';
import type { Done, Kind, Result } from '@/lib/types';

const MAX = 999999999999; // fits numeric(14,2)

class Invalid extends Error {}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function amount(v: unknown, label: string) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new Invalid(`Enter the ${label}.`);
  if (v > MAX) throw new Invalid(`The ${label} is too large.`);
  return Math.round(v * 100) / 100;
}

function date(v: unknown) {
  if (!isDay(v)) throw new Invalid('Choose a date.');
  return v;
}

const dateOrNone = (v: unknown) => (v === null ? null : date(v));

function whole(v: unknown) {
  if (!Number.isInteger(v)) throw new Invalid('That entry was not found.');
  return v as number;
}

function key(v: unknown) {
  if (typeof v !== 'string' || !/^[0-9a-f-]{36}$/i.test(v)) throw new Invalid('Please try again.');
  return v;
}

/** Checks the session, runs the change, and returns the fresh list. */
async function run(change?: () => Promise<number | void>): Promise<Result> {
  if (!(await isSignedIn())) redirect('/login');
  try {
    const id = (await change?.()) ?? undefined;
    return { ok: true, cases: await getCases(), id };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: 'Not saved. Please try again in a moment.' };
  }
}

function found(rows: Record<string, any>[]) {
  if (!rows.length) throw new Invalid('That entry no longer exists.');
  return rows[0].id as number;
}

export async function refresh() {
  return run();
}

type CaseInput = { id?: number; key: string; name: string; date: string; total: number; description: string };

export async function saveCase(input: CaseInput) {
  return run(async () => {
    const name = text(input.name, 200);
    if (!name) throw new Invalid('Enter the case name.');
    const values = [name, date(input.date), amount(input.total, 'total amount'), text(input.description, 2000)];
    if (input.id !== undefined)
      return found(
        await query(
          `update cases set name=$1, case_date=$2::date, total_amount=$3, description=$4, updated_at=now()
           where id=$5 and deleted_at is null returning id`,
          [...values, whole(input.id)],
        ),
      );
    // The key makes a retry on a weak signal return the same case, not a second one.
    const k = key(input.key);
    const existing = await query('select id from cases where client_key=$1', [k]);
    if (existing.length) return existing[0].id;
    return found(
      await query(
        `insert into cases (name, case_date, total_amount, description, client_key)
         values ($1,$2::date,$3,$4,$5)
         on conflict (client_key) do update set client_key=excluded.client_key returning id`,
        [...values, k],
      ),
    );
  });
}

type PaymentInput = { id?: number; key: string; caseId: number; amount: number; date: string; note: string; /** Next promised day. Used only for a new payment. */ promised: string | null };

export async function savePayment(input: PaymentInput) {
  return run(async () => {
    const values = [amount(input.amount, 'amount received'), date(input.date), text(input.note, 500)];
    if (input.date > today()) throw new Invalid('This date is in the future.');
    if (input.id !== undefined)
      return found(
        await query(
          `update payments set amount=$1, paid_on=$2::date, note=$3, updated_at=now()
           where id=$4 and deleted_at is null returning id`,
          [...values, whole(input.id)],
        ),
      );
    return found(
      await query(
        // One statement, so the payment and the next promised day are saved together or not at all.
        `with paid as (
           insert into payments (amount, paid_on, note, client_key, case_id)
           select $1::numeric,$2::date,$3::text,$4::uuid,id from cases where id=$5 and deleted_at is null
           on conflict (client_key) do update set client_key=excluded.client_key returning id, case_id
         )
         update cases set promised_on=$6::date, updated_at=now() from paid
         where cases.id=paid.case_id returning paid.id`,
        [...values, key(input.key), whole(input.caseId), dateOrNone(input.promised)],
      ),
    );
  });
}

export async function savePromise(caseId: number, promised: string | null) {
  return run(async () =>
    found(
      await query(
        `update cases set promised_on=$1::date, updated_at=now()
         where id=$2 and deleted_at is null returning id`,
        [dateOrNone(promised), whole(caseId)],
      ),
    ),
  );
}

type HearingInput = {
  id?: number;
  key: string;
  caseId: number;
  date: string;
  court: string;
  purpose: string;
  /** Changed only on a date that is already closed */
  outcome: string;
};

export async function saveHearing(input: HearingInput) {
  return run(async () => {
    const values = [date(input.date), text(input.court, 200), text(input.purpose, 200)];
    if (input.id !== undefined)
      return found(
        await query(
          `update hearings set hearing_date=$1::date, court=$2, purpose=$3,
             outcome=case when closed then $4::text else outcome end, updated_at=now()
           where id=$5 and deleted_at is null returning id`,
          [...values, text(input.outcome, 2000), whole(input.id)],
        ),
      );
    return found(
      await query(
        `insert into hearings (hearing_date, court, purpose, client_key, case_id)
         select $1::date,$2::text,$3::text,$4::uuid,id from cases where id=$5 and deleted_at is null
         on conflict (client_key) do update set client_key=excluded.client_key returning id`,
        [...values, key(input.key), whole(input.caseId)],
      ),
    );
  });
}

type CloseInput = { id: number; key: string; outcome: string; next: string | null; purpose: string };

/** Writes what happened and enters the next date, both or neither. */
export async function closeHearing(input: CloseInput) {
  return run(async () =>
    found(
      await query(
        `with done as (
           update hearings set outcome=$1, closed=true, updated_at=now()
           where id=$2 and deleted_at is null returning id, case_id, court
         ), following as (
           insert into hearings (case_id, court, hearing_date, purpose, client_key)
           select case_id, court, $3::date, $4::text, $5::uuid from done where $3::date is not null
           on conflict (client_key) do nothing
         )
         select id from done`,
        [text(input.outcome, 2000), whole(input.id), dateOrNone(input.next), text(input.purpose, 200), key(input.key)],
      ),
    ),
  );
}

export async function listDeleted() {
  if (!(await isSignedIn())) redirect('/login');
  return getDeleted();
}

export async function saveName(name: string): Promise<Done> {
  if (!(await isSignedIn())) redirect('/login');
  const clean = text(name, 80);
  if (!clean) return { ok: false, error: 'Enter your name.' };
  await query('update settings set owner_name=$1 where id=1', [clean]);
  return { ok: true };
}

export async function changePin(current: string, next: string): Promise<Done> {
  if (!(await isSignedIn())) redirect('/login');
  const error = await setPin(String(current), String(next));
  return error ? { ok: false, error: error.error } : { ok: true };
}

export async function endOtherSessions(): Promise<Done> {
  if (!(await isSignedIn())) redirect('/login');
  await signOutOthers();
  return { ok: true };
}

/** A short-lived link to the calendar file for a promised date or a court date */
export async function calendarLink(kind: 'promise' | 'hearing', id: number) {
  if (!(await isSignedIn())) redirect('/login');
  return `/api/calendar/${await calendarToken(kind === 'hearing' ? 'h' : 'p', whole(id))}/event.ics`;
}

/** Nothing is erased: a deleted entry is hidden, so Undo can bring it back. */
export async function setDeleted(kind: Kind, id: number, deleted: boolean) {
  return run(async () => {
    const table = { case: 'cases', payment: 'payments', hearing: 'hearings' }[kind];
    if (!table) throw new Invalid('That entry was not found.');
    found(
      await query(
        `update ${table} set deleted_at = case when $2::boolean then now() end where id=$1 returning id`,
        [whole(id), deleted === true],
      ),
    );
  });
}

export async function login(_: { error: string } | null, form: FormData) {
  const error = await signIn(String(form.get('pin') ?? ''));
  if (error) return error;
  redirect('/');
}

export async function logout() {
  await signOut();
  redirect('/login');
}
