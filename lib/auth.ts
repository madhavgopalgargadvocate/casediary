import 'server-only';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { query } from './db';
import { nextMidnight } from './format';
import type { Role } from './types';

const COOKIE = 'ledger_session';

function same(a: string, b: string) {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

type Login = { isPin: (pin: string) => boolean; key: string };
type Config = Login & { secret: string; staff: Login | null };

// Only six digits, so the hash also needs the server's secret to be of any use.
const hashPin = (pin: string, salt: string, secret: string) =>
  `${salt}:${scryptSync(pin, `${salt}:${secret}`, 32).toString('hex')}`;

/** Null until the settings are in place, and then nobody can sign in. */
async function config(): Promise<Config | null> {
  const secret = process.env.SESSION_SECRET ?? '';
  if (secret.length < 32) return null;
  const [row] = await query(
    `select pin_hash as hash, session_epoch as epoch, staff_pin_hash as "staffHash", staff_on as "staffOn", staff_epoch as "staffEpoch"
     from settings where id=1`,
  );
  const hash: string | null = row?.hash ?? null;
  const first = process.env.APP_PIN ?? '';
  if (!hash && !/^\d{6}$/.test(first)) return null;
  const matches = (h: string | null, plain: string) => (pin: string) =>
    h ? same(hashPin(pin, h.split(':')[0], secret), h) : same(pin, plain);
  const staffHash: string | null = row?.staffHash ?? null;
  const staffFirst = process.env.STAFF_PIN ?? '';
  const staffOpen = row?.staffOn && (staffHash || /^\d{6}$/.test(staffFirst));
  return {
    secret,
    isPin: matches(hash, first),
    // Changing the PIN or raising the epoch changes the key, which ends every session.
    key: `${secret}:${hash ?? first}${row?.epoch ? `:${row.epoch}` : ''}`,
    staff: staffOpen
      ? { isPin: matches(staffHash, staffFirst), key: `${secret}:staff:${staffHash ?? staffFirst}:${row.staffEpoch}:${row.epoch}` }
      : null,
  };
}

export const isConfigured = async () => (await config()) !== null;

const sign = (text: string, c: Login) => createHmac('sha256', c.key).update(text).digest('hex');

/** Who is signed in, or null. Every session ends at midnight in India. A staff session begins with "s" and is signed with its own key. */
export async function getRole(): Promise<Role | null> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return null;
  const c = await config();
  const role: Role = value.startsWith('s') ? 'staff' : 'owner';
  const login = role === 'staff' ? c?.staff : c;
  if (!login) return null;
  const [start, mac = ''] = value.split('.');
  const end = Number(start.replace(/^s/, ''));
  // One that would last beyond midnight is from before this rule
  return same(mac, sign(start, login)) && end > Date.now() && end <= nextMidnight() ? role : null;
}

export const isOwner = async () => (await getRole()) === 'owner';

async function startSession(login: Login, role: Role = 'owner') {
  const end = nextMidnight();
  const start = `${role === 'staff' ? 's' : ''}${end}`;
  (await cookies()).set(COOKIE, `${start}.${sign(start, login)}`, {
    httpOnly: true,
    secure: !!process.env.VERCEL,
    sameSite: 'lax',
    path: '/',
    maxAge: Math.ceil((end - Date.now()) / 1000),
  });
}

/** Finds whose PIN this is, with a limit on tries. */
async function checkPin(pin: string, c: Config): Promise<Role | { error: string }> {
  const h = await headers();
  const ip = h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local';
  // Recorded before checking, so parallel guesses cannot slip past the limit.
  const [attempt] = await query('insert into login_attempts (ip) values ($1) returning id', [ip]);
  const [n] = await query(
    `select count(*) filter (where ip = $1 and at > now() - interval '15 minutes')::int as mine,
            count(*) filter (where ip = $1)::int as today,
            count(*) filter (where at > now() - interval '1 hour')::int as everyone
     from login_attempts where at > now() - interval '1 day'`,
    [ip],
  );
  if (n.today > 20) return { error: 'Too many wrong tries today. Please try again tomorrow.' };
  if (n.mine > 5 || n.everyone > 60) return { error: 'Too many tries. Please wait 15 minutes.' };
  if (!c.isPin(pin)) {
    if (!c.staff?.isPin(pin)) return { error: 'That PIN is not right. Try again.' };
    // Only this try is forgiven. Otherwise the staff PIN could be used to go on guessing the owner's.
    await query('delete from login_attempts where id=$1', [attempt.id]);
    return 'staff';
  }
  await query(`delete from login_attempts where ip = $1 or at < now() - interval '1 day'`, [ip]);
  return 'owner';
}

export async function signIn(pin: string): Promise<{ error: string } | null> {
  const c = await config();
  if (!c) return { error: 'The app is not set up yet. APP_PIN and SESSION_SECRET are missing.' };
  const who = await checkPin(pin, c);
  if (typeof who === 'object') return who;
  await startSession(who === 'staff' ? c.staff! : c, who);
  return null;
}

/** Changes the PIN. This device stays signed in and every other one is signed out. */
export async function setPin(current: string, next: string): Promise<{ error: string } | null> {
  const c = await config();
  if (!c) return { error: 'The app is not set up yet.' };
  if (!/^\d{6}$/.test(next)) return { error: 'The new PIN must be 6 digits.' };
  if (/^(\d)\1{5}$/.test(next) || '01234567890'.includes(next) || '09876543210'.includes(next))
    return { error: 'That PIN is too easy to guess. Choose another.' };
  const who = await checkPin(current, c);
  if (typeof who === 'object') return who.error.startsWith('That PIN') ? { error: 'The current PIN is not right.' } : who;
  if (who !== 'owner') return { error: 'The current PIN is not right.' };
  if (c.isPin(next)) return { error: 'The new PIN is the same as the current one.' };
  if (c.staff?.isPin(next)) return { error: 'Staff use that PIN. Choose another.' };
  await query('update settings set pin_hash=$1 where id=1', [hashPin(next, randomBytes(16).toString('hex'), c.secret)]);
  await stopAlerts();
  await startSession((await config())!);
  return null;
}

/** Sets the staff PIN, lets staff in, and signs out staff phones that used the old one. */
export async function setStaffPin(next: string): Promise<{ error: string } | null> {
  const c = await config();
  if (!c) return { error: 'The app is not set up yet.' };
  if (!/^\d{6}$/.test(next)) return { error: 'The staff PIN must be 6 digits.' };
  if (c.isPin(next)) return { error: 'That is your own PIN. Staff need a different one.' };
  await query('update settings set staff_pin_hash=$1, staff_on=true, staff_epoch=staff_epoch+1 where id=1', [
    hashPin(next, randomBytes(16).toString('hex'), c.secret),
  ]);
  return null;
}

/** Turning staff off signs their phones out at once. */
export const setStaffOn = (on: boolean) =>
  query('update settings set staff_on=$1, staff_epoch=staff_epoch+1 where id=1', [on]);

// A signed-out phone must not go on showing case names. The current one asks for alerts again.
const stopAlerts = () => query('delete from push_subscriptions');

export async function signOutOthers() {
  await query('update settings set session_epoch=session_epoch+1 where id=1');
  await stopAlerts();
  await startSession((await config())!);
}

export async function getProfile(role: Role) {
  const [row] = await query(
    `select owner_name as name, upi_id as upi, auto_check as auto, show_serial as "showSerial", show_rulings as "showRulings", show_notes as "showNotes", staff_on as "staffOn", staff_pin_hash is not null as "staffPin"
     from settings where id=1`,
  );
  const owner = role === 'owner';
  return {
    role,
    name: (row?.name ?? process.env.OWNER_NAME?.trim() ?? '') as string,
    upi: (owner ? (row?.upi ?? '') : '') as string,
    /** Null until there is a staff PIN */
    staffOn: owner && (row?.staffPin || /^\d{6}$/.test(process.env.STAFF_PIN ?? '')) ? !!row?.staffOn : null,
    showSerial: owner && !!row?.showSerial,
    showRulings: owner && row?.showRulings !== false,
    showNotes: owner && row?.showNotes !== false,
    /** The Groq key is in place */
    ai: owner && !!process.env.GROQ_API_KEY,
    /** Null until the ecourtsindia.com key is added */
    autoCheck: owner && process.env.ECOURTS_API_KEY ? !!row?.auto : null,
  };
}

// The iPhone may open a calendar file or PDF in Safari, where he is not signed in. So the link
// itself carries permission, for one entry (p: a case's promise, h: a court date, f: a file) and ten minutes.
export type LinkKind = 'p' | 'h' | 'f';

export async function linkToken(kind: LinkKind, id: number) {
  const c = await config();
  if (!c) throw new Error('Not set up');
  const expires = Date.now() + 10 * 60000;
  return `${kind}${id}-${expires}-${sign(`link:${kind}${id}:${expires}`, c)}`;
}

/** What a link is for, or null when the link is wrong or old. */
export async function readLinkToken(token: string) {
  const m = /^([phf])(\d{1,9})-(\d{13})-([0-9a-f]{64})$/.exec(token);
  const c = m && (await config());
  if (!m || !c || !same(m[4], sign(`link:${m[1]}${m[2]}:${m[3]}`, c)) || Number(m[3]) < Date.now()) return null;
  return { kind: m[1] as LinkKind, id: Number(m[2]) };
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
}
