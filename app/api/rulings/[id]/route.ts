import { getRole } from '@/lib/auth';
import { query } from '@/lib/db';

/** The text of one file. It never changes, so a phone that has it only asks whether it may still read it. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const role = await getRole();
  if (role !== 'owner') return new Response(null, { status: role ? 403 : 401 });
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return new Response(null, { status: 404 });
  const tag = `W/"ruling-${id}"`;
  const headers = { 'Cache-Control': 'private, no-cache', ETag: tag, Vary: 'Cookie' };
  const [row] = await query(
    `select case when $2 then '' else body end as body from rulings where id=$1 and deleted_at is null`,
    [id, (request.headers.get('if-none-match') ?? '').includes(`"ruling-${id}"`)],
  );
  if (!row) return new Response(null, { status: 404 });
  if (!row.body) return new Response(null, { status: 304, headers });
  return new Response(row.body, { headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' } });
}
