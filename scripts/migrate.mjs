import { neon } from '@neondatabase/serverless';
import { schema } from '../lib/schema.mjs';

const url = process.env.DATABASE_URL;
if (!url) {
  if (process.env.VERCEL) {
    console.error('DATABASE_URL is missing. Connect the Neon database to this Vercel project, then redeploy.');
    process.exit(1);
  }
  console.log('No DATABASE_URL, so Neon setup was skipped (the local test database sets itself up).');
} else {
  const sql = neon(url);
  for (const statement of schema) await sql.query(statement);
  console.log('Neon tables are ready.');
}
