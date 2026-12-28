import { readLinkToken } from '@/lib/auth';
import { query } from '@/lib/db';
import { readFile } from '@/lib/files';

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const target = await readLinkToken((await params).token);
  const [file] = target?.kind === 'f'
    ? await query('select name, type, pathname from files where id=$1 and deleted_at is null', [target.id])
    : [];
  const body = file && (await readFile(file.pathname));
  if (!body) return new Response('This link has expired. Please open the file again from the app.', { status: 404 });
  return new Response(body, {
    headers: {
      'Content-Type': file.type,
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'Cache-Control': 'private, no-store',
    },
  });
}
