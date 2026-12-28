import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { query } from './db';

const COOKIE = 'ledger_session';
const DAYS = 30;

/** Null until both settings are in place, and then nobody can sign in. */
function config() {
  const pin = process.env.APP_PIN ?? '';
  const secret = process.env.SESSION_SECRET ?? '';
  return /^\d{6}$/.test(pin) && secret.length >= 32 ? { pin, secret } : null;
}

export const isConfigured = () => config() !== null;

// The PIN is part of the key, so changing the PIN signs out every device.
const sign = (text: string, c: { pin: string; secret: string }) =>
  createHmac('sha256', `${c.secret}:${c.pin}`).update(text).digest('hex');

const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function isSignedIn() {
  const c = config();
  const value = (await cookies()).get(COOKIE)?.value;
  if (!c || !value) return false;
  const [expires, mac = ''] = value.split('.');
  return same(mac, sign(expires, c)) && Number(expires) > Date.now();
}

export async function signIn(pin: string): Promise<{ error: string } | null> {
  const c = config();
  if (!c) return { error: 'The app is not set up yet. APP_PIN and SESSION_SECRET are missing.' };

  const h = await headers();
  const ip = h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local';
  // Recorded before checking, so parallel guesses cannot slip past the limit.
  await query('insert into login_attempts (ip) values ($1)', [ip]);
  const [n] = await query(
    `select count(*) filter (where ip = $1 and at > now() - interval '15 minutes')::int as mine,
            count(*)::int as everyone
     from login_attempts where at > now() - interval '1 hour'`,
    [ip],
  );
  if (n.mine > 5 || n.everyone > 60) return { error: 'Too many tries. Please wait 15 minutes.' };
  if (!same(sign(pin, c), sign(c.pin, c))) return { error: 'That PIN is not right. Try again.' };

  await query(`delete from login_attempts where ip = $1 or at < now() - interval '1 day'`, [ip]);
  const expires = String(Date.now() + DAYS * 86400000);
  (await cookies()).set(COOKIE, `${expires}.${sign(expires, c)}`, {
    httpOnly: true,
    secure: !!process.env.VERCEL,
    sameSite: 'lax',
    path: '/',
    maxAge: DAYS * 86400,
  });
  return null;
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
}
