import { gunzipSync } from 'node:zlib';
import { getRole } from '@/lib/auth';
import { query } from '@/lib/db';
import type { Role, RulingFile } from '@/lib/types';

/** Vercel sends at most 4.5 MB in one answer. That is about 2,000 pages. */
const MAX = 4 * 1024 * 1024;

const no = (error: string, status = 400) => Response.json({ ok: false, error }, { status });

/** Rulings are for the owner alone */
const notOwner = (role: Role | null) =>
  role === 'owner' ? null : role ? no('This is not available for staff.', 403) : no('Please open the app again and enter the PIN.', 401);

const list = () =>
  query(`select id, name, entries, (created_at at time zone 'Asia/Kolkata')::date::text as date from rulings where deleted_at is null order by id`) as Promise<RulingFile[]>;

/** The Word files of rulings, without their text */
export async function GET() {
  const refused = notOwner(await getRole());
  if (refused) return refused;
  return Response.json({ ok: true, files: await list() }, { headers: { 'Cache-Control': 'no-store' } });
}

/** Takes the text of one Word file, which the phone has read and packed. */
export async function POST(request: Request) {
  const refused = notOwner(await getRole());
  if (refused) return refused;
  const params = new URL(request.url).searchParams;
  const key = params.get('key') ?? '';
  const name = (params.get('name') ?? '').trim().slice(0, 120);
  const entries = Number(params.get('entries'));
  const replace = Number(params.get('replace') ?? 0);
  if (!name || !/^[0-9a-f-]{36}$/i.test(key) || !Number.isInteger(entries) || entries < 0 || entries > 1e6 || !Number.isInteger(replace)) return no('Please try again.');
  if (Number(request.headers.get('content-length')) > MAX) return no('This file is too long.', 413);
  let body: string;
  try {
    body = new TextDecoder('utf-8', { fatal: true }).decode(gunzipSync(Buffer.from(await request.arrayBuffer()), { maxOutputLength: MAX }));
  } catch (error) {
    return (error as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE' ? no('This file is too long.', 413) : no('Please choose the file again.');
  }
  if (!body.trim() || body.includes('\0')) return no('No text was found in this file.');
  try {
    // In one step, so a lost connection cannot leave both files or none
    await query(
      `with added as (
         insert into rulings (client_key, name, body, entries) values ($1,$2,$3,$4) on conflict (client_key) do nothing returning id
       )
       update rulings set deleted_at=now() where id=$5 and deleted_at is null and exists (select 1 from added)`,
      [key, name, body, entries, replace],
    );
    return Response.json({ ok: true, files: await list() });
  } catch (error) {
    console.error(error);
    return no('Not saved. Please try again in a moment.', 500);
  }
}
