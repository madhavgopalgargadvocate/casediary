'use server';

import { redirect } from 'next/navigation';
import { calendarToken, isSignedIn, signIn, signOut } from '@/lib/auth';
import { getCases } from '@/lib/data';
import { query } from '@/lib/db';
import { today } from '@/lib/format';
import type { Result } from '@/lib/types';

const MAX = 999999999999; // fits numeric(14,2)

class Invalid extends Error {}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function amount(v: unknown, label: string) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new Invalid(`Enter the ${label}.`);
  if (v > MAX) throw new Invalid(`The ${label} is too large.`);
  return Math.round(v * 100) / 100;
}

function date(v: unknown) {
  const ok =
    typeof v === 'string' &&
    /^(19|20)\d\d-\d\d-\d\d$/.test(v) &&
    !Number.isNaN(Date.parse(v)) &&
    new Date(v).toISOString().startsWith(v);
  if (!ok) throw new Invalid('Choose a date.');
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

/** A short-lived link to the calendar file for a promised date */
export async function calendarLink(caseId: number) {
  if (!(await isSignedIn())) redirect('/login');
  return `/api/calendar/${calendarToken(whole(caseId))}/promise.ics`;
}

/** Nothing is erased: a deleted entry is hidden, so Undo can bring it back. */
export async function setDeleted(kind: 'case' | 'payment', id: number, deleted: boolean) {
  return run(async () => {
    const table = kind === 'case' ? 'cases' : 'payments';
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
