import 'server-only';
import { neon } from '@neondatabase/serverless';
import { schema } from './schema.mjs';

type Row = Record<string, any>;
type Query = (text: string, params?: unknown[]) => Promise<Row[]>;

const store = globalThis as unknown as { __query?: Promise<Query> };

async function open(): Promise<Query> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const sql = neon(url);
    return (text, params = []) => sql.query(text, params as any[]) as Promise<Row[]>;
  }
  if (process.env.VERCEL) throw new Error('DATABASE_URL is missing');

  // On your own computer: a real Postgres engine stored in a local folder.
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite(process.env.LOCAL_DB_DIR || './.data');
  for (const statement of schema) await db.query(statement);
  const query: Query = async (text, params = []) => (await db.query<Row>(text, params as any[])).rows;
  if (process.env.DEMO_DATA === '1') await (await import('./demo')).seedDemo(query);
  return query;
}

export const query: Query = async (text, params) => {
  store.__query ??= open();
  try {
    return await (await store.__query)(text, params);
  } catch (error) {
    if (!(await store.__query.catch(() => null))) store.__query = undefined;
    throw error;
  }
};
