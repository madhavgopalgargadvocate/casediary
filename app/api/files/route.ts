import { getRole } from '@/lib/auth';
import { casesFor } from '@/lib/data';
import { query } from '@/lib/db';
import { putFile, STORAGE_LIMIT } from '@/lib/files';
import type { Result } from '@/lib/types';

const MAX = 4 * 1024 * 1024; // Vercel accepts 4.5 MB in one request

const no = (error: string, status = 400) => Response.json({ ok: false, error } satisfies Result, { status });

/** Takes one file as the request body. The app has already made photos smaller. */
export async function POST(request: Request) {
  const role = await getRole();
  if (!role) return no('Please open the app again and enter the PIN.', 401);
  const params = new URL(request.url).searchParams;
  const caseId = Number(params.get('case'));
  const key = params.get('key') ?? '';
  const name = (params.get('name') ?? '').trim().slice(0, 120) || 'File';
  if (!Number.isInteger(caseId) || !/^[0-9a-f-]{36}$/i.test(key)) return no('Please try again.');
  if (Number(request.headers.get('content-length')) > MAX) return no('This file is over 4 MB.', 413);

  const body = Buffer.from(await request.arrayBuffer());
  if (body.length > MAX) return no('This file is over 4 MB.', 413);
  // Judged by its first bytes, not by what the sender calls it.
  const type = body.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
    ? 'image/jpeg'
    : body.subarray(0, 5).toString('latin1') === '%PDF-'
      ? 'application/pdf'
      : null;
  if (!type) return no('Only photos and PDF files can be added.', 415);

  try {
    const [state] = await query(
      `select (select count(*)::int from files where client_key=$1) as done,
              (select count(*)::int from cases where id=$2 and deleted_at is null) as found,
              (select coalesce(sum(size),0)::float8 from files) as used`,
      [key, caseId],
    );
    if (!state.done) {
      if (!state.found) return no('That case no longer exists.', 404);
      if (state.used + body.length > STORAGE_LIMIT) return no('The free storage is full. Delete some old files first.', 507);
      const pathname = `cases/${caseId}/${key}.${type === 'image/jpeg' ? 'jpg' : 'pdf'}`;
      await putFile(pathname, body, type);
      await query(
        `insert into files (client_key, case_id, name, type, size, pathname) values ($1,$2,$3,$4,$5,$6)
         on conflict (client_key) do nothing`,
        [key, caseId, name, type, body.length, pathname],
      );
    }
    return Response.json({ ok: true, cases: await casesFor(role) } satisfies Result);
  } catch (error) {
    console.error(error);
    return no('Not saved. Please try again in a moment.', 500);
  }
}
