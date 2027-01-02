import { tr, trn } from './i18n.ts';

const ZONE = 'Asia/Kolkata';

/** Today in India as YYYY-MM-DD, wherever the server runs. */
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: ZONE });

/** The coming midnight in India, in milliseconds. India has no summer time. */
export function nextMidnight(now = Date.now()) {
  const ahead = 5.5 * 3600000;
  return (Math.floor((now + ahead) / 86400000) + 1) * 86400000 - ahead;
}

export const hourNow = () =>
  Number(new Date().toLocaleString('en-GB', { timeZone: ZONE, hour: '2-digit', hour12: false }));

export function addDays(day: string, n: number) {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-28" -> "28 Dec 2026" */
export function niceDate(day: string) {
  const [y, m, d] = day.split('-').map(Number);
  return `${d} ${tr(MONTHS[m - 1])} ${y}`;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** 0 for Sunday */
export const weekday = (day: string) => new Date(day + 'T00:00:00Z').getUTCDay();
export const dayName = (day: string) => tr(DAYS[weekday(day)]);

/** "2026-12-28" -> "Mon, 28 Dec 2026" */
export const longDate = (day: string) => `${tr(DAYS[weekday(day)].slice(0, 3))}, ${niceDate(day)}`;

/** "+91 98765-43210", "09876543210" -> "919876543210". Null when it is not a mobile number. */
export function cleanMobile(text: string) {
  const digits = text.replace(/\D/g, '');
  if (!digits) return '';
  if (text.trim().startsWith('+') && !digits.startsWith('91')) return digits.length >= 8 && digits.length <= 15 ? digits : null;
  const local = digits.replace(/^(91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(local) ? '91' + local : null;
}

/** "919876543210" -> "98765 43210" */
export const showMobile = (m: string) =>
  /^91\d{10}$/.test(m) ? `${m.slice(2, 7)} ${m.slice(7)}` : m && `+${m}`;

/** "98765 43210 (Ramesh)" */
export const withName = (number: string, name = '') => (number && name ? `${number} (${name})` : number);

/** Upper case without spaces or dashes. Null when it is not 16 letters and digits. */
export function cleanCnr(text: string) {
  const cnr = text.replace(/[\s-]/g, '').toUpperCase();
  return !cnr || /^[A-Z0-9]{16}$/.test(cnr) ? cnr : null;
}

export const isUpi = (text: string) => /^[\w.-]{2,200}@[a-z][a-z0-9.]{1,60}$/i.test(text);

/** 2400000 -> "2.3 MB" */
export const fileSize = (bytes: number) =>
  bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export const isDay = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^(19|20)\d\d-\d\d-\d\d$/.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(v).toISOString().startsWith(v);

export const monthName = (month: string) => tr(MONTHS[Number(month.slice(5, 7)) - 1]);

const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "Tuesday, 29 December 2026" */
export const fullDate = (day: string) => `${dayName(day)}, ${Number(day.slice(8))} ${tr(FULL_MONTHS[Number(day.slice(5, 7)) - 1])} ${day.slice(0, 4)}`;

/** The last n months as YYYY-MM, oldest first. */
export function lastMonths(day: string, n: number) {
  const [y, m] = day.split('-').map(Number);
  return Array.from({ length: n }, (_, i) =>
    new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1)).toISOString().slice(0, 7),
  );
}

/** How a promised day reads today: "5 days late", "Today", "Tomorrow", "In 4 days" */
export function promiseWhen(day: string, now: string) {
  const n = daysBetween(now, day);
  if (n < 0) return trn(-n, '1 day late', '{0} days late');
  return n === 0 ? tr('Today') : n === 1 ? tr('Tomorrow') : tr('In {0} days', n);
}

/** 1250000 -> "₹12,50,000" */
export const rupees = (n: number) =>
  '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });

/** 1250000 -> "12.5 lakh". Cuts instead of rounding up, so it never overstates. */
export function inWords(n: number) {
  const cut = (x: number) => String(Math.floor(x * 100 + 1e-6) / 100);
  if (n >= 1e7) return cut(n / 1e7) + tr(' crore');
  if (n >= 1e5) return cut(n / 1e5) + tr(' lakh');
  if (n >= 1e3) return cut(n / 1e3) + tr(' thousand');
  return '';
}

/** 1250000 -> "₹12.5L", for chart labels */
export function shortRupees(n: number) {
  const cut = (x: number) => String(Math.floor(x * 10 + 1e-6) / 10);
  if (n >= 1e7) return `₹${cut(n / 1e7)}Cr`;
  if (n >= 1e5) return `₹${cut(n / 1e5)}L`;
  if (n >= 1e3) return `₹${cut(n / 1e3)}K`;
  return `₹${n}`;
}

/** Groups digits the Indian way while typing: "1250000" -> "12,50,000" */
export function groupDigits(raw: string) {
  const clean = raw.replace(/[^\d.]/g, '');
  const [whole, ...rest] = clean.split('.');
  const digits = whole.replace(/^0+(?=\d)/, '');
  const grouped = digits.replace(/(\d)(?=(\d\d)+\d$)/g, '$1,');
  return rest.length ? `${grouped || '0'}.${rest.join('').slice(0, 2)}` : grouped;
}

/** A saved amount as he would type it: 50000.5 -> "50,000.50" */
export const amountText = (n: number) => groupDigits(n % 1 ? n.toFixed(2) : String(n));

export const parseAmount = (text: string) => Number(text.replace(/,/g, '') || NaN);
