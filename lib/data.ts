import 'server-only';
import { query } from './db';
import type { Case, CaseFile, Deleted, Hearing, Note, Payment, Role } from './types';

function group<T extends { caseId: number }>(rows: T[]) {
  const map = new Map<number, T[]>();
  for (const row of rows) {
    const list = map.get(row.caseId);
    if (list) list.push(row);
    else map.set(row.caseId, [row]);
  }
  return map;
}

/** The latest deleted entries. Those inside a deleted case come back with the case. */
export async function getDeleted(): Promise<Deleted[]> {
  const rows = await query(`
    select 'case' as kind, id, name as title, total_amount::float8 as amount, case_date::text as date, deleted_at
      from cases where deleted_at is not null
    union all
    select 'payment', p.id, c.name, p.amount::float8, p.paid_on::text, p.deleted_at
      from payments p join cases c on c.id=p.case_id where p.deleted_at is not null and c.deleted_at is null
    union all
    select 'hearing', h.id, c.name, null, h.hearing_date::text, h.deleted_at
      from hearings h join cases c on c.id=h.case_id where h.deleted_at is not null and c.deleted_at is null
    union all
    select 'file', f.id, f.name, null, (f.created_at at time zone 'Asia/Kolkata')::date::text, f.deleted_at
      from files f join cases c on c.id=f.case_id where f.deleted_at is not null and c.deleted_at is null
    union all
    select 'ruling', id, name, null, (created_at at time zone 'Asia/Kolkata')::date::text, deleted_at
      from rulings where deleted_at is not null
    union all
    select 'note', id, left(body, 80), null, note_date::text, deleted_at
      from notes where deleted_at is not null
    order by deleted_at desc limit 50`);
  return rows.map((r) => ({ kind: r.kind, id: r.id, title: r.title, date: r.date, amount: r.amount }));
}

export async function getCases(): Promise<Case[]> {
  const [cases, payments, hearings, files] = await Promise.all([
    query(`select id, name, case_date::text as date, total_amount::float8 as total, description,
                  promised_on::text as promised, client_name as "clientName", client_mobile as mobile, client_mobile2 as mobile2, client_mobile3 as mobile3, mobile_names as "mobileNames",
                  case_no as "caseNo", court, cnr, ecourts_next::text as "ecourtsNext",
                  (ecourts_checked_at at time zone 'Asia/Kolkata')::date::text as "ecourtsOn",
                  ecourts_purpose as "ecourtsPurpose", ecourts_status as "ecourtsStatus", ecourts_note as "ecourtsNote"
           from cases where deleted_at is null order by id desc`),
    query(`select id, case_id as "caseId", amount::float8 as amount, paid_on::text as date, note
           from payments where deleted_at is null order by paid_on desc, id desc`),
    query(`select id, case_id as "caseId", hearing_date::text as date, court, purpose, outcome, closed, source
           from hearings where deleted_at is null order by hearing_date desc, id desc`),
    query(`select id, case_id as "caseId", name, type, size,
                  (created_at at time zone 'Asia/Kolkata')::date::text as date
           from files where deleted_at is null order by id desc`),
  ]);
  const paymentsOf = group(payments as Payment[]);
  const filesOf = group(files as CaseFile[]);
  const hearingsOf = group(hearings as Hearing[]);
  return cases.map((c, i) => {
    const list = paymentsOf.get(c.id) ?? [];
    const received = Math.round(list.reduce((sum, p) => sum + p.amount, 0) * 100) / 100;
    const dates = hearingsOf.get(c.id) ?? [];
    return {
      ...c,
      no: cases.length - i, // newest first
      court: c.court || dates.find((h) => h.court)?.court || '',
      payments: list,
      files: filesOf.get(c.id) ?? [],
      hearings: dates,
      received,
      pending: Math.max(0, Math.round((c.total - received) * 100) / 100),
    } as Case;
  });
}

/** The courts from Settings and any other in use, A to Z. Upper and lower case count as the same. */
export async function getCourts(): Promise<string[]> {
  const rows = await query(`
    select distinct on (lower(name)) name from (
      select name, 0 as place from courts
      union all select court, 1 from cases where court <> '' and deleted_at is null
      union all select h.court, 1 from hearings h join cases c on c.id=h.case_id
        where h.court <> '' and h.deleted_at is null and c.deleted_at is null
    ) used order by lower(name), place, name`);
  return rows.map((r) => r.name);
}

/** The number he gave a court, by its name in small letters */
export async function getCourtNos(): Promise<Record<string, number>> {
  return Object.fromEntries((await query('select lower(name) as name, place from courts where place is not null')).map((r) => [r.name, r.place]));
}

/** The purposes from Settings, A to Z. Others may be in use, such as those from eCourts. */
export async function getPurposes(): Promise<string[]> {
  return (await query('select name from purposes order by lower(name)')).map((r) => r.name);
}

/** Hindi spellings put right by hand, as English word and Hindi word */
export async function getSpellings(): Promise<[string, string][]> {
  return (await query('select word, hindi from spellings order by word')).map((r) => [r.word, r.hindi]);
}

/** The kacha diary. Empty for staff and while he has hidden it, so it does not reach the phone at all. */
export async function getNotes(role: Role): Promise<Note[]> {
  if (role !== 'owner') return [];
  return (await query(`select id, note_date::text as date, body as text from notes
    where deleted_at is null and (select show_notes from settings where id=1) order by note_date desc, id desc`)) as Note[];
}

/** The names of the important purposes */
export async function getStars(): Promise<string[]> {
  return (await query('select name from purposes where star order by lower(name)')).map((r) => r.name);
}

/** What this login may see. For staff the money, the description and the serial number are taken out here, so they never reach the phone. */
export async function casesFor(role: Role): Promise<Case[]> {
  const cases = await getCases();
  if (role === 'owner') return cases;
  return cases.map((c) => ({ ...c, no: 0, description: '', total: 0, received: 0, pending: 0, promised: null, payments: [] }));
}
