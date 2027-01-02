'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getRole, isOwner, linkToken, setPin, setStaffOn, setStaffPin, signIn, signOut, signOutOthers } from '@/lib/auth';
import { sendAlert, tomorrowAlert } from '@/lib/alerts';
import { casesFor, getCases, getCourtNos, getCourts, getDeleted, getNotes, getPurposes, getSpellings, getStars } from '@/lib/data';
import { query } from '@/lib/db';
import { addDays, cleanCnr, cleanMobile, isDay, isUpi, today } from '@/lib/format';
import { checkCases, courtStates, fillIn, lookUp, searchCases, takeEcourtsDate, type Search } from '@/lib/ecourtsindia';
import { sameCase, type MyCase } from '@/lib/mycases';
import { tr } from '@/lib/i18n';
import { getLook } from '@/lib/look';
import { STORAGE_LIMIT } from '@/lib/files';
import type { Done, Kind, Result, Role } from '@/lib/types';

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

/** Checks who is asking, runs the change, and returns the fresh list. Staff are refused unless it says 'staff'. */
async function run(change?: () => Promise<number | void>, allow: Role = 'owner'): Promise<Result> {
  const role = await getRole();
  if (!role) redirect('/login');
  if (role === 'staff' && allow !== 'staff') return { ok: false, error: 'This is not available for staff.' };
  try {
    const id = (await change?.()) ?? undefined;
    const [cases, courts, purposes, stars, courtNos, notes] = await Promise.all([casesFor(role), getCourts(), getPurposes(), getStars(), getCourtNos(), getNotes()]);
    return { ok: true, cases, courts, courtNos, purposes, stars, notes, id };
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
  return run(undefined, 'staff');
}

/** The court as it is written in the list. A new one is added to the list. */
async function courtName(v: unknown) {
  const name = text(v, 200).replace(/\s+/g, ' ');
  if (!name) return '';
  await query('insert into courts (name) values ($1) on conflict do nothing', [name]);
  return (await query('select name from courts where lower(name)=lower($1)', [name]))[0].name as string;
}

/** The purpose as it is written in the list. A new one is added, but not one that was there before or came from eCourts. */
async function purposeName(v: unknown, before = '') {
  const name = text(v, 200).replace(/\s+/g, ' ');
  if (!name || name === before) return name;
  await query('insert into purposes (name) values ($1) on conflict do nothing', [name]);
  return (await query('select name from purposes where lower(name)=lower($1)', [name]))[0].name as string;
}

/** Adds a purpose to the list, or renames one everywhere it is used. */
export async function savePurpose(old: string | null, name: string) {
  return run(async () => {
    const to = text(name, 200).replace(/\s+/g, ' ');
    if (!to) throw new Invalid('Enter the purpose.');
    if (old === null) return void (await purposeName(to));
    const from = text(old, 200);
    if (from.toLowerCase() !== to.toLowerCase() && (await getPurposes()).some((p) => p.toLowerCase() === to.toLowerCase()))
      throw new Invalid('This purpose is already in the list.');
    await query(
      `with listed as (update purposes set name=$2 where lower(name)=lower($1) returning id)
       update hearings set purpose=$2 where lower(purpose)=lower($1) and exists (select 1 from listed)`,
      [from, to],
    );
  });
}

/** Marks a purpose as important, or takes the mark away. */
export async function starPurpose(name: string, on: boolean) {
  return run(async () => {
    found(await query('update purposes set star=$2 where lower(name)=lower($1) returning id', [text(name, 200), on === true]));
  });
}

/** Takes a purpose off the list. Court dates that have it keep it. */
export async function removePurpose(name: string) {
  return run(async () => void (await query('delete from purposes where lower(name)=lower($1)', [text(name, 200)])));
}

/** Adds a court to the list, or renames one everywhere it is used. */
export async function saveCourt(old: string | null, name: string) {
  return run(async () => {
    const to = text(name, 200).replace(/\s+/g, ' ');
    if (!to) throw new Invalid('Enter the court name.');
    if (old === null) return void (await courtName(to));
    const from = text(old, 200);
    const same = from.toLowerCase() === to.toLowerCase();
    if (!same && (await getCourts()).some((c) => c.toLowerCase() === to.toLowerCase()))
      throw new Invalid('This court is already in the list.');
    await query(
      `with listed as (update courts set name=$2 where lower(name)=lower($1) returning id),
         added as (insert into courts (name) select $2::text where not exists (select 1 from listed)),
         onCases as (update cases set court=$2 where lower(court)=lower($1))
       update hearings set court=$2 where lower(court)=lower($1)`,
      [from, to],
    );
  });
}

/** The place of a court in the Diary and on paper, or null for none. No two courts share one: with `swap` the other court gets this one's old number. */
export async function placeCourt(name: string, place: number | null, swap = false) {
  return run(async () => {
    const court = await courtName(name);
    if (!court) throw new Invalid('That entry no longer exists.');
    if (place !== null && !(Number.isInteger(place) && place >= 1 && place <= 999)) throw new Invalid('Enter a number from 1 to 999.');
    if (swap === true && place !== null)
      return void (await query(
        `update courts set place = case
           when lower(name)=lower($1) then $2::integer
           when id=(select min(id) from courts where place=$2 and lower(name)<>lower($1)) then (select place from courts where lower(name)=lower($1))
         end where lower(name)=lower($1) or place=$2`,
        [court, place],
      ));
    const saved = await query(
      `update courts set place=$2::integer where lower(name)=lower($1)
         and not exists (select 1 from courts where place=$2::integer and lower(name)<>lower($1)) returning id`,
      [court, place],
    );
    if (!saved.length) throw new Invalid('Another court already has this serial no.');
  });
}

export async function removeCourt(name: string) {
  return run(async () => {
    if ((await getCases()).some((c) => [c, ...c.hearings].some((x) => x.court.toLowerCase() === text(name, 200).toLowerCase())))
      throw new Invalid('This court is used by a case, so it stays in the list.');
    await query('delete from courts where lower(name)=lower($1)', [text(name, 200)]);
  });
}

type CaseInput = { id?: number; key: string; name: string; date: string; /** Null when it is not known yet */ total: number | null;
  description: string; clientName: string; mobile: string; mobile2: string; mobile3: string; mobileNames?: string[]; caseNo: string; cnr: string; court: string;
  /** For a new case with a purpose or filled in from eCourts: its date is a court date, even when that is today */
  listed?: boolean; purpose?: string;
  /** The purpose came from eCourts and was not changed, so it stays off his own list */
  given?: boolean;
  /** For a saved case: the court date that gets the purpose. Missing when the purpose was not changed. */
  purposeDay?: string };

/** The name of each number, in the order the numbers are kept */
const namesOf = (kept: string[], numbers: string[], names: unknown[]) =>
  kept.map((n) => numbers.map((m, i) => (m === n ? text(names[i], 60).replace(/\s+/g, ' ') : '')).find(Boolean) ?? '');

export async function saveCase(input: CaseInput) {
  return run(async () => {
    const name = text(input.name, 200);
    if (!name) throw new Invalid('Enter the case name.');
    const typed = [input.mobile, input.mobile2, input.mobile3].map((m, i) => {
      const clean = cleanMobile(text(m, 30));
      if (clean === null) throw new Invalid(`Check the ${['', 'second ', 'third '][i]}mobile number. It needs 10 digits.`);
      return clean;
    });
    // No gaps and no repeats, so the first number is always there to print and to message.
    const numbers = [...new Set(typed.filter(Boolean))];
    const [mobile = '', mobile2 = '', mobile3 = ''] = numbers;
    // A name goes where its number goes. Missing only from an app left open since before an update.
    const names = Array.isArray(input.mobileNames) ? JSON.stringify(namesOf(numbers, typed, input.mobileNames)) : null;
    const cnr = cleanCnr(text(input.cnr, 40));
    if (cnr === null) throw new Invalid('Check the CNR number. It has 16 letters and digits.');
    const staff = (await getRole()) !== 'owner';
    // Staff neither see nor change the amount and the description.
    const values = [
      name, date(input.date), staff ? null : input.total === null ? 0 : amount(input.total, 'total amount'), staff ? null : text(input.description, 10000),
      text(input.clientName, 200), mobile, text(input.caseNo, 100), cnr,
    ];
    // Missing only from an app left open since before an update
    const court = input.court === undefined ? null : await courtName(input.court);
    const now = today();
    // A case date that is still to come also goes in the Diary, marked 'case'. When the case date
    // changes, that entry follows it, until it is closed or its own date is changed.
    if (input.id !== undefined) {
      const before = (await getCases()).find((c) => c.id === input.id)?.court ?? '';
      const id = found(
        await query(
          `with old as (
             select id, case_date from cases where id=$9 and deleted_at is null
           ), saved as (
             update cases set name=$1, case_date=$2::date, total_amount=coalesce($3::numeric, total_amount),
               description=coalesce($4::text, description),
               client_name=$5, client_mobile=$6, client_mobile2=$11, client_mobile3=$12, mobile_names=coalesce($14::jsonb, mobile_names), court=coalesce($13::text, court), case_no=$7, cnr=$8,
               ecourts_checked_at=case when cnr=$8 then ecourts_checked_at end,
               ecourts_next=case when cnr=$8 then ecourts_next end,
               ecourts_purpose=case when cnr=$8 then ecourts_purpose else '' end,
               ecourts_status=case when cnr=$8 then ecourts_status else '' end,
               ecourts_note=case when cnr=$8 then ecourts_note else '' end, updated_at=now()
             where id=$9 and deleted_at is null returning id
           ), wanted as (
             select old.id, $2::date > $10::date and not exists (
               select 1 from hearings h where h.case_id=old.id and h.hearing_date=$2::date and h.deleted_at is null
             ) as entry from old where old.case_date <> $2::date
           ), followed as (
             update hearings h set updated_at=now(),
               hearing_date=case when w.entry then $2::date else h.hearing_date end,
               deleted_at=case when w.entry then null else now() end
             from wanted w where h.case_id=w.id and h.source='case' and not h.closed and h.deleted_at is null returning h.id
           ), added as (
             insert into hearings (client_key, case_id, hearing_date, court, source)
             select gen_random_uuid(), id, $2::date, coalesce($13::text, ''), 'case' from wanted where entry and not exists (select 1 from followed)
           )
           select id from saved`,
          [...values, whole(input.id), now, mobile2, mobile3, court, names],
        ),
      );
      // Its coming dates go along to the new court, unless one was set apart.
      if (court && court !== before)
        await query(
          `update hearings set court=$1, updated_at=now()
           where case_id=$2 and not closed and deleted_at is null and hearing_date >= $3::date and court in ('', $4)`,
          [court, id, now, before],
        );
      if (input.purposeDay !== undefined) {
        const day = date(input.purposeDay);
        const purpose = await purposeName(input.purpose);
        const there = await query(
          `update hearings set purpose=$1, updated_at=now()
           where case_id=$2 and hearing_date=$3::date and not closed and deleted_at is null returning id`,
          [purpose, id, day],
        );
        // A purpose for a day without an entry puts that day in the Diary.
        if (!there.length && purpose && day >= now)
          await query(
            `insert into hearings (client_key, case_id, hearing_date, court, source, purpose)
             select gen_random_uuid(), id, $2::date, court, 'case', $3::text from cases where id=$1`,
            [id, day, purpose],
          );
      }
      return id;
    }
    // The key makes a retry on a weak signal return the same case, not a second one.
    const k = key(input.key);
    const existing = await query('select id from cases where client_key=$1', [k]);
    if (existing.length) return existing[0].id;
    return found(
      await query(
        `with made as (
           insert into cases (name, case_date, total_amount, description, client_name, client_mobile, case_no, cnr, client_key, client_mobile2, client_mobile3, court, mobile_names)
           values ($1,$2::date,coalesce($3::numeric, 0),coalesce($4::text, ''),$5,$6,$7,$8,$9::uuid,$11,$12,coalesce($13::text, ''),coalesce($15::jsonb, '[]'))
           on conflict (client_key) do update set client_key=excluded.client_key returning id
         ), added as (
           insert into hearings (client_key, case_id, hearing_date, court, source, purpose)
           select $9::uuid, id, $2::date, coalesce($13::text, ''), 'case', $14::text from made where $2::date > $10::date
           on conflict (client_key) do nothing
         )
         select id from made`,
        [...values, k, input.listed === true ? addDays(now, -1) : now, mobile2, mobile3, court,
          await purposeName(input.purpose, input.given === true ? text(input.purpose, 200).replace(/\s+/g, ' ') : ''), names],
      ),
    );
  }, 'staff');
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
    const court = await courtName(input.court);
    const old = input.id === undefined ? [] : await query('select purpose from hearings where id=$1', [whole(input.id)]);
    const values = [date(input.date), court, await purposeName(input.purpose, old[0]?.purpose)];
    const id = input.id !== undefined
      ? found(
        await query(
          `update hearings set hearing_date=$1::date, court=$2, purpose=$3,
             outcome=case when closed then $4::text else outcome end,
             source=case when hearing_date=$1::date then source else '' end, updated_at=now()
           where id=$5 and deleted_at is null returning id`,
          [...values, text(input.outcome, 2000), whole(input.id)],
        ),
      )
      : found(
      await query(
        `insert into hearings (hearing_date, court, purpose, client_key, case_id)
         select $1::date,$2::text,$3::text,$4::uuid,id from cases where id=$5 and deleted_at is null
         on conflict (client_key) do update set client_key=excluded.client_key returning id`,
        [...values, key(input.key), whole(input.caseId)],
      ),
    );
    // The case stands in the court of its latest date.
    if (court)
      await query(
        `update cases c set court=$1 from hearings h where h.id=$2 and c.id=h.case_id and not exists (
           select 1 from hearings l where l.case_id=c.id and l.hearing_date > h.hearing_date and l.court <> '' and l.deleted_at is null)`,
        [court, id],
      );
    return id;
  }, 'staff');
}

type CloseInput = { id: number; key: string; outcome: string; next: string | null; purpose: string };

/** Writes what happened and enters the next date, both or neither. */
/** The number on paper and for messages, changed right in the diary */
export async function saveMobile(caseId: number, typed: string) {
  return run(async () => {
    const mobile = cleanMobile(text(typed, 30));
    if (mobile === null) throw new Invalid('Check the mobile number. It needs 10 digits.');
    const [old] = await query('select client_mobile2 as b, client_mobile3 as c, mobile_names as names from cases where id=$1 and deleted_at is null', [whole(caseId)]);
    if (!old) throw new Invalid('That entry no longer exists.');
    // As in the case form: no gaps and no repeats
    const typedNow = [mobile, old.b, old.c];
    const numbers = [...new Set(typedNow.filter(Boolean))];
    const [first = '', second = '', third = ''] = numbers;
    found(await query('update cases set client_mobile=$1, client_mobile2=$2, client_mobile3=$3, mobile_names=$5::jsonb where id=$4 and deleted_at is null returning id', [first, second, third, caseId, JSON.stringify(namesOf(numbers, typedNow, old.names))]));
  }, 'staff');
}

export async function closeHearing(input: CloseInput) {
  return run(async () =>
    found(
      await query(
        `with done as (
           update hearings set outcome=$1, closed=true, updated_at=now()
           where id=$2 and deleted_at is null returning id, case_id, court
         ), there as (
           -- The case may already have that date, from the case form or eCourts.
           update hearings h set purpose=case when $4::text = '' then h.purpose else $4::text end,
             court=case when h.court = '' then done.court else h.court end, updated_at=now()
           from done where h.case_id=done.case_id and h.id <> done.id and h.hearing_date=$3::date
             and not h.closed and h.deleted_at is null returning h.id
         ), following as (
           insert into hearings (case_id, court, hearing_date, purpose, client_key)
           select case_id, court, $3::date, $4::text, $5::uuid from done
           where $3::date is not null and not exists (select 1 from there)
           on conflict (client_key) do nothing
         )
         select id from done`,
        [text(input.outcome, 2000), whole(input.id), dateOrNone(input.next), await purposeName(input.purpose), key(input.key)],
      ),
    ),
    'staff',
  );
}

/** What Settings shows besides the profile */
export async function settingsInfo() {
  if (!(await isOwner())) redirect('/login');
  const [deleted, [used]] = await Promise.all([
    getDeleted(),
    query(`select coalesce(sum(size),0)::float8 as bytes, count(*)::int as files,
             (select ecourts_checks from settings) as checks, (select ecourts_note from settings) as note from files`),
  ]);
  return { deleted, bytes: used.bytes as number, files: used.files as number, limit: STORAGE_LIMIT,
    checks: used.checks as number, checkNote: used.note as string };
}

/** A link to one file that works for ten minutes, also where he is not signed in */
export async function fileLink(id: number) {
  if (!(await getRole())) redirect('/login');
  const [file] = await query('select type from files where id=$1 and deleted_at is null', [whole(id)]);
  if (!file) return null;
  return `/api/files/${await linkToken('f', id)}/${file.type === 'application/pdf' ? 'file.pdf' : 'photo.jpg'}`;
}

export async function renameFile(id: number, name: string) {
  return run(async () => {
    const clean = text(name, 120);
    if (!clean) throw new Invalid('Enter a name for the file.');
    return found(await query('update files set name=$1 where id=$2 and deleted_at is null returning id', [clean, whole(id)]));
  }, 'staff');
}

export async function saveUpi(upi: string): Promise<Done> {
  if (!(await isOwner())) redirect('/login');
  const clean = text(upi, 300);
  if (clean && !isUpi(clean)) return { ok: false, error: 'That does not look like a UPI ID. Example: name@okhdfcbank' };
  await query('update settings set upi_id=$1 where id=1', [clean]);
  return { ok: true };
}

/** Asks ecourtsindia.com about one case. Uses a little of the credit there. */
export async function checkEcourts(caseId: number) {
  return run(async () => {
    const c = (await getCases()).find((x) => x.id === whole(caseId));
    if (!c?.cnr) throw new Invalid('Add the CNR number first.');
    const { stopped } = await checkCases([c], 40000);
    if (stopped) throw new Invalid(stopped);
  });
}

/**
 * Saves cases from the file of the official eCourts app. A case already here only gets its next date,
 * the same way as from an eCourts check, so doing it twice adds nothing twice.
 */
export async function importCases(rows: (MyCase & { short: string })[]) {
  return run(async () => {
    if (!Array.isArray(rows) || !rows.length || rows.length > 100) throw new Invalid('Please choose the file again.');
    const now = today();
    const cases = await getCases();
    for (const row of rows) {
      const cnr = cleanCnr(text(row?.cnr, 40));
      const name = text(row?.name, 200);
      if (!cnr || !name) continue;
      const over = row.over === true;
      const next = !over && isDay(row.next) && row.next >= now ? row.next : null;
      const last = isDay(row.last) && row.last < now ? row.last : null;
      const [purpose, caseNo, place] = [text(row.purpose, 200), text(row.caseNo, 100), text(row.court, 500)];
      const status = over ? 'DISPOSED' : 'PENDING';
      const known = sameCase({ cnr, name }, cases);
      if (known) {
        if (!known.cnr) await query("update cases set cnr=$1, updated_at=now() where id=$2 and cnr=''", [cnr, known.id]);
        // The long court name is left out. His own court on the case is used.
        await fillIn({ ...known, cnr }, { next, purpose, status, court: '', caseNo, business: {} });
        continue;
      }
      const court = await courtName(row.short);
      await query(
        `with made as (
           insert into cases (client_key, name, case_date, total_amount, description, case_no, cnr, court,
             ecourts_checked_at, ecourts_next, ecourts_purpose, ecourts_status)
           select gen_random_uuid(), $1::text, coalesce($2::date, $3::date, $4::date), 0, $5::text, $6::text, $7::text, $8::text,
             now(), $3::date, $9::text, $10::text
           where not exists (select 1 from cases where cnr=$7::text and deleted_at is null) returning id
         )
         insert into hearings (client_key, case_id, hearing_date, court, purpose, source, closed)
         select gen_random_uuid(), made.id, d.day, $8::text, d.purpose, 'ecourts', d.closed
         from made, (values ($2::date, ''::text, true), ($3::date, $9::text, false)) as d(day, purpose, closed) where d.day is not null`,
        [name, last, next, now, place && `Court: ${place}`, caseNo, cnr, court, purpose, status],
      );
    }
  });
}

const NO_KEY = { ok: false as const, error: 'Needs a key from ecourtsindia.com, added in Vercel.' };

/** The states he can search in */
export async function findStates() {
  if (!(await isOwner())) redirect('/login');
  return process.env.ECOURTS_API_KEY ? courtStates() : NO_KEY;
}

/** Searches eCourts by party, advocate or case number. Each search uses a little of the credit. */
export async function findCases(input: Omit<Search, 'size'> & { /** A hundred at a time, for bringing in all his cases */ many?: boolean }) {
  if (!(await isOwner())) redirect('/login');
  if (!process.env.ECOURTS_API_KEY) return NO_KEY;
  const typed = text(input.text, 200);
  if (typed.length < 3) return { ok: false as const, error: 'Type at least 3 letters or digits.' };
  return searchCases({
    by: input.by === 'advocate' || input.by === 'number' ? input.by : 'party',
    text: typed, state: text(input.state, 10), district: text(input.district, 60), running: input.running === true, size: input.many === true ? 100 : 20,
    page: Number.isInteger(input.page) && input.page > 0 && input.page <= 50 ? input.page : 1,
  });
}

/** All about one case by its CNR, to fill in the form. Nothing is saved. */
export async function findByCnr(typed: string) {
  if (!(await isOwner())) redirect('/login');
  if (!process.env.ECOURTS_API_KEY) return NO_KEY;
  const cnr = cleanCnr(text(typed, 40));
  if (!cnr) return { ok: false as const, error: 'Check the CNR number. It has 16 letters and digits.' };
  return lookUp(cnr, 30000);
}

/** Puts the date from eCourts in the diary, in place of the coming one if there is one. */
export async function useEcourtsDate(caseId: number) {
  return run(async () => {
    const c = (await getCases()).find((x) => x.id === whole(caseId));
    if (!c?.ecourtsNext) throw new Invalid('That date is no longer there.');
    await takeEcourtsDate(c);
  }, 'staff');
}

export async function setAutoCheck(on: boolean): Promise<Done> {
  if (!(await isOwner())) redirect('/login');
  await query('update settings set auto_check=$1 where id=1', [on === true]);
  return { ok: true };
}

/** Puts Hindi spellings right. An empty one goes back to the app's own spelling. Staff may do this too, as nothing else changes. */
export async function saveSpellings(list: [string, string][]): Promise<{ ok: true; spellings: [string, string][] } | { ok: false; error: string }> {
  if (!(await getRole())) redirect('/login');
  if (!Array.isArray(list) || !list.length || list.length > 12) return { ok: false, error: 'Please try again.' };
  for (const pair of list) {
    const [word, hindi] = Array.isArray(pair) ? pair.map((x) => String(x ?? '').trim()) : ['', ''];
    if (!/^[a-z]{1,40}$/.test(word)) return { ok: false, error: 'Write the name in English letters.' };
    if (hindi && !/^[\u0900-\u097f\u200c\u200d.]{1,60}$/.test(hindi)) return { ok: false, error: 'Write the spelling in Hindi letters.' };
  }
  for (const [word, hindi] of list) {
    if (hindi.trim()) await query('insert into spellings (word, hindi) values ($1,$2) on conflict (word) do update set hindi=excluded.hindi', [word.trim(), hindi.trim()]);
    else await query('delete from spellings where word=$1', [word.trim()]);
  }
  return { ok: true, spellings: await getSpellings() };
}

/** Shows or hides the serial numbers of the cases, the Rulings tab or the kacha diary. */
export async function setShown(what: 'serial' | 'rulings' | 'notes', on: boolean): Promise<Done> {
  if (!(await isOwner())) redirect('/login');
  await query(`update settings set ${what === 'notes' ? 'show_notes' : what === 'rulings' ? 'show_rulings' : 'show_serial'}=$1 where id=1`, [on === true]);
  return { ok: true };
}

/** A rough note of the kacha diary, a new one or a changed one. Staff only read them. */
export async function saveNote(input: { id?: number; key: string; text: string; date: string }) {
  return run(async () => {
    const values = [text(input.text, 10000), date(input.date)];
    if (!values[0]) throw new Invalid('Write the note.');
    if (input.id !== undefined)
      return found(await query('update notes set body=$1, note_date=$2::date, updated_at=now() where id=$3 and deleted_at is null returning id', [...values, whole(input.id)]));
    return found(
      await query(
        `insert into notes (body, note_date, client_key) values ($1,$2::date,$3)
         on conflict (client_key) do update set body=excluded.body, note_date=excluded.note_date returning id`,
        [...values, key(input.key)],
      ),
    );
  });
}

type Subscription = { endpoint?: string; keys?: { p256dh?: string; auth?: string } };

/** Turns on the evening alert for this phone. */
export async function saveAlerts(sub: Subscription): Promise<Done> {
  if (!(await isOwner())) redirect('/login');
  const { endpoint, keys } = sub ?? {};
  const allowed = typeof endpoint === 'string' && endpoint.length < 2000
    && (endpoint.startsWith('https://') || (!process.env.VERCEL && endpoint.startsWith('http://localhost')));
  if (!allowed || !keys?.p256dh || !keys.auth) return { ok: false, error: 'This phone did not allow alerts.' };
  await query(
    `insert into push_subscriptions (endpoint, p256dh, auth, lang) values ($1,$2,$3,$4)
     on conflict (endpoint) do update set p256dh=excluded.p256dh, auth=excluded.auth, lang=excluded.lang`,
    [endpoint, String(keys.p256dh).slice(0, 200), String(keys.auth).slice(0, 100), (await getLook()).lang],
  );
  return { ok: true };
}

export async function stopAlerts(endpoint: string): Promise<Done> {
  if (!(await isOwner())) redirect('/login');
  await query('delete from push_subscriptions where endpoint=$1', [String(endpoint)]);
  return { ok: true };
}

/** Sends tonight's alert now, so he can see what it looks like. */
export async function testAlert(): Promise<Done> {
  if (!(await isOwner())) redirect('/login');
  const cases = await getCases();
  const sent = await sendAlert(() => tomorrowAlert(cases, today()) ?? { title: tr('Tomorrow: no court'), body: tr('No court date or promised payment is entered.') });
  return sent ? { ok: true } : { ok: false, error: 'The alert could not be sent. Turn alerts off and on again.' };
}

/** The language and the colours of this phone. Kept in cookies, as another phone may want others. */
export async function saveLook(look: { lang?: string; theme?: string }) {
  const jar = await cookies();
  const always = { maxAge: 400 * 86400, httpOnly: true, sameSite: 'lax' as const, secure: !!process.env.VERCEL, path: '/' };
  if (look.lang !== undefined) jar.set('lang', look.lang === 'hi' ? 'hi' : 'en', always);
  if (look.theme !== undefined) jar.set('theme', look.theme === 'dark' || look.theme === 'light' ? look.theme : '', always);
}

export async function saveName(name: string): Promise<Done> {
  if (!(await isOwner())) redirect('/login');
  const clean = text(name, 80);
  if (!clean) return { ok: false, error: 'Enter your name.' };
  await query('update settings set owner_name=$1 where id=1', [clean]);
  return { ok: true };
}

export async function changePin(current: string, next: string): Promise<Done> {
  if (!(await isOwner())) redirect('/login');
  const error = await setPin(String(current), String(next));
  return error ? { ok: false, error: error.error } : { ok: true };
}

export async function saveStaffPin(next: string): Promise<Done> {
  if (!(await isOwner())) redirect('/login');
  const error = await setStaffPin(String(next));
  return error ? { ok: false, error: error.error } : { ok: true };
}

export async function staffAccess(on: boolean): Promise<Done> {
  if (!(await isOwner())) redirect('/login');
  await setStaffOn(on === true);
  return { ok: true };
}

export async function endOtherSessions(): Promise<Done> {
  if (!(await isOwner())) redirect('/login');
  await signOutOthers();
  return { ok: true };
}

/** A short-lived link to the calendar file for a promised date or a court date */
export async function calendarLink(kind: 'promise' | 'hearing', id: number) {
  if (!(kind === 'hearing' ? await getRole() : await isOwner())) redirect('/login');
  return `/api/calendar/${await linkToken(kind === 'hearing' ? 'h' : 'p', whole(id))}/event.ics`;
}

/** Nothing is erased: a deleted entry is hidden, so Undo can bring it back. */
export async function setDeleted(kind: Kind, id: number, deleted: boolean) {
  return run(async () => {
    const tables = { case: 'cases', payment: 'payments', hearing: 'hearings', file: 'files', ruling: 'rulings', note: 'notes' };
    const table = Object.hasOwn(tables, kind) ? tables[kind] : null;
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
