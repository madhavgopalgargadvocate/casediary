import 'server-only';
import { query } from './db';

/** Stops a little before the 1 GB of free storage. */
export const STORAGE_LIMIT = 950 * 1024 * 1024;

const onBlob = () => !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);

// On your own computer files go in a local folder.
async function local(pathname: string) {
  if (process.env.VERCEL) throw new Error('File storage is not connected');
  const { join } = await import('node:path');
  return join(/* turbopackIgnore: true */ process.env.LOCAL_DB_DIR || './.data', 'files', pathname.replaceAll('/', '_'));
}

export async function putFile(pathname: string, body: Buffer, type: string) {
  if (onBlob()) {
    const { put } = await import('@vercel/blob');
    await put(pathname, body, { access: 'private', contentType: type, addRandomSuffix: false, allowOverwrite: true });
    return;
  }
  const { mkdir, writeFile } = await import('node:fs/promises');
  const { dirname } = await import('node:path');
  const path = await local(pathname);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, body);
}

export async function readFile(pathname: string): Promise<ReadableStream | Uint8Array<ArrayBuffer> | null> {
  if (onBlob()) {
    const { get } = await import('@vercel/blob');
    const file = await get(pathname, { access: 'private' });
    return file?.statusCode === 200 ? file.stream : null;
  }
  const fs = await import('node:fs/promises');
  return fs.readFile(await local(pathname)).then((b) => new Uint8Array(b), () => null);
}

/** Frees the space of files deleted more than 30 days ago. */
export async function clearOldFiles() {
  const old = await query(
    `select id, pathname from files where deleted_at < now() - interval '30 days' order by id limit 100`,
  );
  for (const f of old) {
    if (onBlob()) await (await import('@vercel/blob')).del(f.pathname);
    else await (await import('node:fs/promises')).rm(await local(f.pathname), { force: true });
    await query('delete from files where id=$1 and deleted_at is not null', [f.id]);
  }
  return old.length;
}
