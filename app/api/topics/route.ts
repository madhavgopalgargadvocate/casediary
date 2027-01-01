import { getRole } from '@/lib/auth';
import { query } from '@/lib/db';
import { aiReady, topicsFor } from '@/lib/topics';

export const maxDuration = 40;

const no = (error: string, status: number) => Response.json({ ok: false, error }, { status });

/** The points of law for one case. The rulings themselves are then found on the phone, in his own files. */
export async function POST(request: Request) {
  const role = await getRole();
  if (role !== 'owner') return no('This is not available for staff.', role ? 403 : 401);
  const id = Number(new URL(request.url).searchParams.get('case'));
  if (!aiReady() || !Number.isInteger(id) || id < 1 || id > 2147483647) return no('That entry was not found.', 404);
  const [{ any }] = await query('select exists (select 1 from rulings where deleted_at is null) as any');
  if (!any) return Response.json({ ok: true, topics: [] });
  try {
    const topics = await topicsFor(id);
    return topics ? Response.json({ ok: true, topics }) : no('That entry was not found.', 404);
  } catch (error) {
    const known = error instanceof Error && /^The (?:AI|free AI)/.test(error.message);
    if (!known) console.error(error);
    // An answer like any other, not a fault of this app
    return no(known ? (error as Error).message : 'The AI did not answer. Try again in a moment.', 200);
  }
}
