import 'server-only';
import { randomUUID } from 'node:crypto';
import { query } from './db';
import { readCourtAnswer, readDetails, readFound, type CourtAnswer, type CourtDetails, type FoundCase, type SearchBy } from './ecourts';
import { today } from './format';
import type { Case } from './types';

// ecourtsindia.com is a private company that sells court data. It gets only CNR numbers from here,
// and the names or numbers he types when he searches for a case.
// Prices are per call: asking for progress is free, and a failed refresh is refunded.
const BASE = (!process.env.VERCEL && process.env.ECOURTS_API_URL) || 'https://webapi.ecourtsindia.com';
const PAUSE = process.env.VERCEL ? 3000 : 100;
/** An answer this new is not paid for again. */
const FRESH = 3 * 3600000;

const UNKNOWN = 'eCourts does not know this CNR. Please check it.';
const SLOW = 'eCourts is slow just now. Check again in a few minutes.';

/** A problem with the key or the credit, so the other cases need not be tried. */
class Stop extends Error {}

async function call(path: string, body?: object, method = body ? 'POST' : 'GET') {
  const res = await fetch(`${BASE}/api/partner/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.ECOURTS_API_KEY}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
    cache: 'no-store',
  });
  const json = await res.json().catch(() => null);
  const code: string = json?.error?.code ?? '';
  if (res.status === 401 || res.status === 403) throw new Stop('The ecourtsindia.com key is not working.');
  if (res.status === 402) throw new Stop('The ecourtsindia.com credit is finished. Add money there to go on.');
  if (res.status === 429) throw new Stop('Too many checks at once. Try again in a few minutes.');
  return { ok: res.ok, code, data: json?.data ?? json };
}

type Progress = { cnr: string; status: string; completedAt: string | null; failureReason: string | null };

async function progress(cnrs: string[]) {
  const r = await call('case/bulk-refresh-status', { cnrs });
  return new Map<string, Progress>((r.data?.results ?? []).map((p: Progress) => [p.cnr, p]));
}

const isFresh = (p?: Progress) =>
  p?.status === 'COMPLETED' && Date.now() - Date.parse(p.completedAt ?? '') < FRESH;

const note = (c: Case, text: string) =>
  query('update cases set ecourts_note=$1, ecourts_checked_at=now() where id=$2', [text, c.id]);

/**
 * Asks for fresh data for these cases, waits for it, and fills in the diary.
 * A date he entered himself is never changed here.
 */
export async function checkCases(cases: Case[], wait: number): Promise<{ added: string[]; stopped?: string }> {
  const added: string[] = [];
  const end = Date.now() + wait;
  // Two diary cases can share a CNR. Each is filled in, but it is paid for once.
  const byCnr = new Map<string, Case[]>();
  for (const c of cases) byCnr.set(c.cnr, [...(byCnr.get(c.cnr) ?? []), c]);
  const tell = async (cnr: string, text: string) => {
    for (const c of byCnr.get(cnr) ?? []) await note(c, text);
  };

  try {
    let state = await progress([...byCnr.keys()]);
    const asked = new Map<string, number>();
    for (const cnr of byCnr.keys()) {
      const p = state.get(cnr);
      if (isFresh(p)) continue;
      if (p?.status !== 'PENDING') {
        const r = await call(`case/${encodeURIComponent(cnr)}/refresh`, undefined, 'POST');
        if (!r.ok) {
          const wrong = r.code === 'INVALID_CNR' || r.code === 'CASE_NOT_FOUND';
          await tell(cnr, wrong ? UNKNOWN : SLOW);
          continue;
        }
      }
      asked.set(cnr, Date.now());
    }

    const ready = [...byCnr.keys()].filter((cnr) => isFresh(state.get(cnr)));
    while (asked.size) {
      await new Promise((r) => setTimeout(r, PAUSE));
      state = await progress([...asked.keys()]);
      for (const [cnr, at] of asked) {
        const p = state.get(cnr);
        if (p?.status === 'FAILED') {
          asked.delete(cnr);
          await tell(cnr, p.failureReason === 'CNR_NOT_FOUND' ? UNKNOWN : SLOW);
        } else if (isFresh(p) || ((!p || p.status === 'NOT_REQUESTED') && Date.now() - at > 5 * PAUSE)) {
          // Their guide says ten seconds is enough when no progress is shown.
          asked.delete(cnr);
          ready.push(cnr);
        }
      }
      if (asked.size && Date.now() > end) {
        for (const cnr of asked.keys()) await tell(cnr, SLOW);
        break;
      }
    }

    for (const cnr of ready) {
      const r = await call(`case/${encodeURIComponent(cnr)}`);
      if (r.ok) await query('update settings set ecourts_checks=ecourts_checks+1 where id=1');
      const answer = r.ok ? readCourtAnswer(r.data, cnr, today()) : null;
      if (!answer) await tell(cnr, r.code === 'CASE_NOT_FOUND' ? UNKNOWN : SLOW);
      else for (const c of byCnr.get(cnr)!) if (await fillIn(c, answer)) added.push(c.name);
    }
    return { added };
  } catch (error) {
    if (error instanceof Stop) return { added, stopped: error.message };
    console.error('eCourts check failed', error);
    return { added, stopped: 'ecourtsindia.com did not answer. Try again later.' };
  }
}

type Answer<T> = { ok: true; data: T } | { ok: false; error: string };

/** Turns a problem with the key, the credit or the connection into words for the screen. */
async function answer<T>(work: () => Promise<Answer<T>>): Promise<Answer<T>> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof Stop) return { ok: false, error: error.message };
    console.error('eCourts search failed', error);
    return { ok: false, error: 'ecourtsindia.com did not answer. Try again later.' };
  }
}

const used = () => query('update settings set ecourts_checks=ecourts_checks+1 where id=1');

let states: [string, string][] = [];

/** The states to choose from, by code and name. This call is free. */
export const courtStates = () => answer(async () => {
  if (!states.length) {
    const r = await call('causelist/court-structure/states');
    states = (Array.isArray(r.data) ? r.data : [])
      .filter((s: any) => s?.state && s.stateName)
      .map((s: any): [string, string] => [s.state, s.state === 'SC' ? 'Supreme Court' : s.stateName])
      .sort((a: [string, string], b: [string, string]) => a[1].localeCompare(b[1]));
  }
  return { ok: true, data: states };
});

export type Search = { by: SearchBy; text: string; state: string; district: string; running: boolean; page: number; /** Cases on a page */ size: number };

/** One paid search. A district that is not found costs nothing. */
export const searchCases = (s: Search) => answer<{ cases: FoundCase[]; more: boolean; total: number }>(async () => {
  const q = new URLSearchParams({ page: String(s.page), pageSize: String(s.size) });
  if (s.by === 'number') q.set('query', `"${s.text.replace(/"/g, '')}"`);
  else q.set(s.by === 'party' ? 'litigants' : 'advocates', s.text);
  if (s.running) q.set('caseStatuses', 'PENDING');
  if (s.state) q.set('stateCodes', s.state);
  if (s.state && s.district) {
    const r = await call(`v2/facets/search?${new URLSearchParams({ q: s.district, field: 'districtCode', stateCode: s.state })}`);
    const options: { value: string; label: string; parents?: { stateCode?: string } }[] =
      (r.data?.groups ?? []).flatMap((g: any) => (g.field === 'districtCode' ? g.options ?? [] : []))
        .filter((o: any) => !o.parents?.stateCode || o.parents.stateCode === s.state);
    const same = options.filter((o) => o.label.toLowerCase() === s.district.toLowerCase());
    const codes = (same.length ? same : options).map((o) => o.value);
    if (!codes.length) return { ok: false, error: `No district called ${s.district} was found in this state. Check the spelling or leave it empty.` };
    for (const code of codes) q.append('districtCodes', code);
  }
  const r = await call(`v2/search?${q}`);
  if (!r.ok) return { ok: false, error: SLOW };
  await used();
  return { ok: true, data: { cases: readFound(r.data, today()), more: r.data?.hasNextPage === true, total: Number(r.data?.totalHits) || 0 } };
});

/** All about one case, asked fresh from eCourts when that does not take too long. */
export const lookUp = (cnr: string, wait: number) => answer<CourtDetails & { fresh: boolean }>(async () => {
  const end = Date.now() + wait;
  let p = (await progress([cnr])).get(cnr);
  if (!isFresh(p)) {
    if (p?.status !== 'PENDING') {
      const r = await call(`case/${encodeURIComponent(cnr)}/refresh`, undefined, 'POST');
      if (r.code === 'INVALID_CNR') return { ok: false, error: UNKNOWN };
      if (!r.ok) p = undefined;
    }
    while (Date.now() < end) {
      await new Promise((r) => setTimeout(r, PAUSE));
      p = (await progress([cnr])).get(cnr);
      if (isFresh(p) || p?.status === 'FAILED') break;
    }
  }
  // Without a fresh copy, the one they already have is still useful.
  const r = await call(`case/${encodeURIComponent(cnr)}`);
  if (r.ok) await used();
  const data = r.ok ? readDetails(r.data, cnr, today()) : null;
  if (!data) return { ok: false, error: r.code === 'CASE_NOT_FOUND' ? UNKNOWN : SLOW };
  return { ok: true, data: { ...data, fresh: isFresh(p) } };
});

/** Saves the answer. Returns true when it put a new date in the diary. */
export async function fillIn(c: Case, a: CourtAnswer) {
  const now = today();
  await query(
    `update cases set ecourts_checked_at=now(), ecourts_next=$1::date, ecourts_purpose=$2, ecourts_status=$3, ecourts_note='',
       case_no=case when case_no='' then $4::text else case_no end
     where id=$5 and cnr=$6`,
    [a.next, a.purpose, a.status, a.caseNo.slice(0, 100), c.id, c.cnr],
  );
  if (!a.next) return false;

  // Past dates are done once the court has given a later one. Today's only if the court has taken it up.
  for (const h of c.hearings)
    if (!h.closed && h.date < a.next && (h.date < now || (h.date === now && now in a.business)))
      await query(
        `update hearings set closed=true, outcome=$1, updated_at=now()
         where id=$2 and not closed and deleted_at is null`,
        [a.business[h.date] ?? '', h.id],
      );

  const own = c.hearings.some((h) => !h.closed && h.date > now && h.date !== a.next);
  if (own) return false; // shown on the case, for him to decide
  const rows = await query(
    `insert into hearings (client_key, case_id, hearing_date, court, purpose, source)
     select $1::uuid, id, $2::date, $3::text, $4::text, 'ecourts' from cases
     where id=$5 and deleted_at is null
       and not exists (select 1 from hearings where case_id=$5 and hearing_date=$2::date)
     returning id`,
    [randomUUID(), a.next, c.court || a.court, a.purpose, c.id],
  );
  return rows.length > 0;
}

/** He chose the eCourts date over his own. */
export async function takeEcourtsDate(c: Case) {
  const now = today();
  if (c.hearings.some((h) => h.date === c.ecourtsNext)) return;
  const coming = c.hearings.filter((h) => !h.closed && h.date > now).at(-1);
  if (coming)
    await query(
      `update hearings set hearing_date=$1::date, purpose=case when $2::text='' then purpose else $2::text end,
         source='ecourts', updated_at=now() where id=$3 and deleted_at is null`,
      [c.ecourtsNext, c.ecourtsPurpose, coming.id],
    );
  else
    await query(
      `insert into hearings (client_key, case_id, hearing_date, court, purpose, source)
       values ($1,$2,$3::date,$4,$5,'ecourts')`,
      [randomUUID(), c.id, c.ecourtsNext, c.court, c.ecourtsPurpose],
    );
}
