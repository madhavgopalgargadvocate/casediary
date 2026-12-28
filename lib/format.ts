const ZONE = 'Asia/Kolkata';

/** Today in India as YYYY-MM-DD, wherever the server runs. */
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: ZONE });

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
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** 0 for Sunday */
export const weekday = (day: string) => new Date(day + 'T00:00:00Z').getUTCDay();
export const dayName = (day: string) => DAYS[weekday(day)];

/** "2026-12-28" -> "Mon, 28 Dec 2026" */
export const longDate = (day: string) => `${dayName(day).slice(0, 3)}, ${niceDate(day)}`;

export const isDay = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^(19|20)\d\d-\d\d-\d\d$/.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(v).toISOString().startsWith(v);

export const monthName = (month: string) => MONTHS[Number(month.slice(5, 7)) - 1];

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
  if (n < 0) return n === -1 ? '1 day late' : `${-n} days late`;
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`;
}

/** 1250000 -> "₹12,50,000" */
export const rupees = (n: number) =>
  '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });

/** 1250000 -> "12.5 lakh". Cuts instead of rounding up, so it never overstates. */
export function inWords(n: number) {
  const cut = (x: number) => String(Math.floor(x * 100 + 1e-6) / 100);
  if (n >= 1e7) return cut(n / 1e7) + ' crore';
  if (n >= 1e5) return cut(n / 1e5) + ' lakh';
  if (n >= 1e3) return cut(n / 1e3) + ' thousand';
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

export const parseAmount = (text: string) => Number(text.replace(/,/g, '') || NaN);
