// Drives the built app in Chrome at iPhone size, on a throwaway local database.
// Run `npm run build` first. Set SHOTS to a folder to keep screenshots.
import { spawn } from 'node:child_process';
import { createECDH, createHmac, randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ece from 'http_ece';
import jsQR from 'jsqr';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { generateVAPIDKeys } from 'web-push';
import { findNextDate, needsCheck, readCourtAnswer, readDetails, readFound } from '../lib/ecourts.ts';
import { cleanCnr, cleanMobile } from '../lib/format.ts';
import { readMyCases, sameCase } from '../lib/mycases.ts';
import { important, loadOf, overfills } from '../lib/load.ts';
import { layout, pages } from '../lib/paper.ts';
import { hinduDate } from '../lib/panchang.ts';

const PORT = 3199;
const URL = `http://localhost:${PORT}`;
const chrome = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((p) => p && existsSync(p));

// Stands in for Apple's push service, and opens the messages as the phone would.
const phone = createECDH('prime256v1');
phone.generateKeys();
const phoneAuth = randomBytes(16);
const alerts = [];
const pushServer = createServer((req, res) => {
  const parts = [];
  req.on('data', (d) => parts.push(d)).on('end', () => {
    alerts.push({ to: req.url, auth: req.headers.authorization ?? '', ...JSON.parse(ece.decrypt(Buffer.concat(parts), { version: 'aes128gcm', privateKey: phone, authSecret: phoneAuth })) });
    res.writeHead(req.url === '/gone' ? 410 : 201).end();
  });
}).listen(3198);
const vapid = generateVAPIDKeys();

// Stands in for ecourtsindia.com, answering in the format of its documentation. It counts what would be charged.
const court = { known: {}, state: {}, refreshes: [], reads: [], keys: new Set(), broke: false, searches: [], results: [], slow: 0 };
const caseAnswer = (cnr, k) => ({
  courtCaseData: {
    cnr, courtName: 'District and Sessions Court', caseTypeRaw: 'CS', registrationNumber: '77/2026', caseStatus: 'PENDING',
    purpose: 'Arguments', nextHearingDate: k.next, businessOnDateEntries: k.business ?? [], ...k.more,
  },
  entityInfo: { cnr, nextDateOfHearing: k.next && `${k.next}T00:00:00Z` },
});
const courtServer = createServer((req, res) => {
  let sent = '';
  req.on('data', (d) => (sent += d)).on('end', () => {
    const reply = (status, data, code) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(code ? { error: { code, message: code, details: null }, meta: {} } : { data, meta: {} }));
    };
    court.keys.add(req.headers.authorization);
    const at = new globalThis.URL(req.url, 'http://x');
    const send = (data) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); };
    if (at.pathname.endsWith('/court-structure/states')) return send([{ state: 'RJ', stateName: 'Rajasthan' }, { state: 'DL', stateName: 'Delhi' }]);
    if (at.pathname.endsWith('/v2/facets/search'))
      return send({ groups: at.searchParams.get('q').toLowerCase() === 'jaipur' ? [{ field: 'districtCode', options: [{ value: '9', label: 'Jaipur', parents: { stateCode: 'RJ' } }] }] : [] });
    if (at.pathname.endsWith('/v2/search')) {
      if (court.broke) return reply(402, null, 'INSUFFICIENT_CREDITS');
      court.searches.push(at.search);
      const page = Number(at.searchParams.get('page'));
      const size = at.searchParams.get('pageSize') === '100' ? 100 : 2;
      return reply(200, { results: court.results.slice((page - 1) * size, page * size), totalHits: court.results.length, hasNextPage: court.results.length > page * size,
        enumDescriptions: { enumLookup: { courtCode: { RJJP01: 'Civil Judge, Jaipur' } } } });
    }
    const path = req.url.replace('/api/partner/case/', '');
    if (path === 'bulk-refresh-status')
      return reply(200, { results: JSON.parse(sent).cnrs.map((cnr) => {
        const s = court.state[cnr];
        if (!s) return { cnr, status: 'NOT_REQUESTED', completedAt: null, failureReason: null };
        if (Date.now() - s.at < 250) return { cnr, status: 'PENDING', completedAt: null, failureReason: null };
        return court.known[cnr]
          ? { cnr, status: 'COMPLETED', completedAt: new Date(s.at).toISOString(), failureReason: null }
          : { cnr, status: 'FAILED', completedAt: null, failureReason: 'CNR_NOT_FOUND', refunded: true };
      }) });
    if (court.broke) return reply(402, null, 'INSUFFICIENT_CREDITS');
    const cnr = path.slice(0, 16);
    if (path.endsWith('/refresh') && req.method === 'POST') {
      court.refreshes.push(cnr);
      court.state[cnr] = { at: Date.now() };
      return reply(202, { cnr, status: 'QUEUED' });
    }
    court.reads.push(cnr);
    return court.known[cnr] ? reply(200, caseAnswer(cnr, court.known[cnr])) : reply(404, null, 'CASE_NOT_FOUND');
  });
}).listen(3197);

rmSync('.data-test', { recursive: true, force: true });
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', PORT], {
  env: {
    ...process.env, DATABASE_URL: '', LOCAL_DB_DIR: './.data-test', DEMO_DATA: '1',
    APP_PIN: '482915', STAFF_PIN: '864209', SESSION_SECRET: 'x'.repeat(40), OWNER_NAME: 'Test Owner',
    VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey, BLOB_STORE_ID: '', BLOB_READ_WRITE_TOKEN: '',
    ECOURTS_API_KEY: 'eci_live_test', ECOURTS_API_URL: 'http://localhost:3197', VERCEL: '',
  },
});
let log = '';
server.stdout.on('data', (d) => (log += d));
server.stderr.on('data', (d) => (log += d));

let failed = 0;
const check = (name, ok, extra = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + extra}`);
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// Small rules, checked directly
const NOW = '2026-12-28';
const dates = [
  ['Next Hearing Date: 04-01-2027 Stage: Evidence. Filed 12-03-2024', '2027-01-04'],
  ['Next date 4th January 2027. Order dated 10/02/2027', '2027-01-04'],
  ['Hearing on 15.02.2027', '2027-02-15'],
  ['Last listed 01-12-2026, disposed', null],
  ['Next date 31-02-2027', null],
  ['no dates here', null],
];
check('finds the next date in eCourts text', dates.every(([t, want]) => findNextDate(t, NOW) === want), dates.map(([t]) => findNextDate(t, NOW)).join());
check('Hindu dates as published', [
  ['2026-12-29', 'Paush Krishna Shashthi 2083'], ['2026-09-04', 'Bhadrapad Krishna Ashtami 2083'], ['2025-10-02', 'Ashwin Shukla Dashami 2082'],
  ['2026-05-17', 'Adhik Jyeshtha Shukla Pratipada 2083'], ['2024-04-09', 'Chaitra Shukla Pratipada 2081'], ['2027-01-22', 'Paush Shukla Purnima 2083'],
].every(([day, name]) => { const h = hinduDate(day); return `${h.english} ${h.samvat}` === name; }));
check('mobile numbers', [['98765 43210', '919876543210'], ['+91-98765-43210', '919876543210'], ['09876543210', '919876543210'], ['919876543210', '919876543210'], ['+1 415 555 0100', '14155550100'], ['12345', null], ['1234567890', null], ['', '']].every(([a, b]) => cleanMobile(a) === b));
check('CNR numbers', cleanCnr('mhau01-999999-2015') === 'MHAU019999992015' && cleanCnr('MHAU01') === null && cleanCnr('') === '');

{
  const cnr = 'DLND020047882015';
  const read = (next, more, now = NOW) => readCourtAnswer(caseAnswer(cnr, { next, more }), cnr, now);
  check('reads the eCourts answer', read('2027-01-04').next === '2027-01-04' && read('2027-01-04').caseNo === 'CS 77/2026' && read('2026-12-01').next === null
    && read(null).next === null && read('2027-01-04', { caseStatus: 'DISPOSED' }).next === null && read('2027-01-04', { cnr: 'DLND020047882016' }) === null && readCourtAnswer(null, cnr, NOW) === null);
}

// One case as the official eCourts app writes it in its export
const exported = (cnr, a, b, more) => ({ cino: cnr, type_name: 'CS', case_no: '200100000772026', reg_year: 2026, reg_no: 77, petparty_name: a, resparty_name: b, fil_year: '2026', fil_no: '90',
  establishment_name: 'Civil Courts, Jaipur, ', establishment_code: 'RJJP01', state_code: '9', district_code: '8', date_next_list: null, date_of_decision: null, date_last_list: null,
  updated: true, court_no_desg_name: 'Civil Judge No. 2', note: '', disp_name: '', purpose_name: 'Evidence ', ...more });
{
  const rows = [exported('RJJP010000012026', 'RAM LAL', 'State of Rajasthan', { date_next_list: '2027-01-04', date_last_list: '2026-12-01' }), exported('RJJP010000022026', 'A', 'B', { date_next_list: '2026-12-20', date_last_list: '2026-11-20' }),
    exported('RJJP010000032026', 'C', 'D', { date_next_list: '2027-02-01', date_of_decision: '2026-12-02', reg_no: 0 })];
  const ways = [JSON.stringify(rows.map((x) => JSON.stringify(x))), '\uFEFF' + JSON.stringify(rows), rows.map((x) => JSON.stringify(x)).join('\r\n')].map((x) => readMyCases(x, NOW));
  const [one, two, three] = ways[0];
  check('reads the export of the eCourts app', ways.every((w) => JSON.stringify(w) === JSON.stringify(ways[0])) && one.name === 'Ram Lal V/S State of Rajasthan' && one.caseNo === 'CS 77/2026' && one.next === '2027-01-04' && one.last === '2026-12-01'
    && one.purpose === 'Evidence' && one.court === 'Civil Judge No. 2, Civil Courts, Jaipur' && two.next === null && two.last === '2026-12-20' && three.over && three.next === null && three.caseNo === 'CS 90/2026', JSON.stringify(ways[0]));
  check('other files give no cases', ['', 'hello', '[]', '{"a":1}', '[1,null,"x"]', '%PDF-1.4'].every((x) => readMyCases(x, NOW).length === 0));
  const mine = [{ cnr: '', name: 'Ram Lal Versus State of Rajasthan' }, { cnr: 'RJJP010000022026', name: 'Other' }];
  check('a case already here is known by CNR or by both names', sameCase(one, mine) === mine[0] && sameCase(two, mine) === mine[1] && !sameCase(three, mine) && !sameCase(one, [mine[0], mine[0]]));
}

{
  const data = (more) => ({ courtCaseData: { cnr: 'X', caseStatus: 'PENDING', nextHearingDate: '2027-01-04', ...more } });
  const d = readDetails(data({ petitioners: ['MR.ARUN JAITLEY', 'B'], respondents: ['McDonald Ltd'] }), 'X', NOW);
  check('names read as they should be written', d.parties.join('|') === 'Mr.Arun Jaitley & Anr.|McDonald Ltd' && d.next === '2027-01-04' && d.details === 'Status: Pending', JSON.stringify(d));
  check('odd search answers do no harm', readDetails(null, 'X', NOW) === null && readFound(null, NOW).length === 0 && readFound({ results: [null, {}, { cnr: 'Y' }] }, NOW)[0].name === 'Names not given');
}

{
  const mm = (t) => t.length * 2;
  const line = (party, purpose) => ({ court: 'ADJ-1', party, purpose });
  const short = layout([line('Ramesh V/S Indira', 'Order')], mm, 'legal');
  const long = layout([line('Ramesh V/S Indira', 'x'.repeat(55)), line('B'.repeat(30), 'Order'), line('A V/S B', 'y'.repeat(85))], mm, 'legal');
  check('columns fill the paper exactly', [short, long].every((l) => Math.abs(l.columns.reduce((a, b) => a + b) - 200) < 0.01), JSON.stringify([short, long]));
  check('short texts are not made smaller', Object.values(short.sizes[0]).every((s) => s === 1));
  check('a long purpose takes width from the names, then gets smaller, never under 70 percent',
    long.columns[3] > 75 && long.sizes[0].purpose < 1 && long.sizes[0].purpose >= 0.7 && long.sizes[1].purpose === 1 && long.sizes[2].purpose === 0.7 && long.sizes[0].party === 1 && long.sizes[1].party < 1, JSON.stringify(long));
  check('pages always have 45 rows', [1, 45, 46, 100].map((n) => pages(Array(n).fill(1)).map((p) => p.length).join('+')).join() === '45,45,45+45,45+45+45' && pages([]).length === 0);
}

{
  let id = 0;
  const h = (date, purpose) => ({ id: ++id, date, purpose });
  const day = (...purposes) => [{ name: 'x', hearings: purposes.map((p) => h('2027-01-05', p)) }];
  const stars = ['Evidence', 'Arguments'], D = '2027-01-05';
  const three = day('Evidence', 'arguments', 'Evidence', 'Reply', ''), four = day('Evidence', 'Arguments', 'Evidence', 'Evidence'), five = day('Evidence', 'Arguments', 'Evidence', 'Evidence', 'Evidence');
  const own = four[0].hearings[0], plain = { id: 99, date: D, purpose: 'Reply' };
  check('three important cases are fine, four orange, five red', [0, 3, 4, 5, 9].map(loadOf).join() === ',,nearly,full,full' && important(three, stars, D).length === 3);
  check('the full diary asks at the right moment', [
    [three, 'Evidence', undefined, false], [four, 'Evidence', undefined, true], [four, 'Reply', undefined, false], [five, 'Reply', undefined, true], [five, '', undefined, true],
    [four, 'Arguments', own, false], [four, 'Evidence', plain, true], [five, 'Reply', plain, false], [five, 'Evidence', { ...own, id: 98, date: '2027-01-06' }, true],
  ].every(([cases, purpose, old, want]) => overfills(cases, stars, D, purpose, old) === want) && !overfills(five, [], D, 'Evidence'));
}

{
  // [last checked, open dates, eCourts status, wanted]
  const c = [
    [null, ['2026-12-27'], '', true], ['2026-12-27', ['2026-12-24'], '', true], ['2026-12-28', ['2026-12-27'], '', false],
    ['2026-12-25', ['2026-12-10'], '', false], ['2026-12-21', ['2026-12-10'], '', true], [null, ['2027-01-04'], '', false],
    [null, ['2026-12-28'], '', false], [null, [], '', true], ['2026-12-10', [], '', false], ['2026-11-20', [], '', true],
    [null, ['2026-12-27'], 'DISPOSED', false],
  ].map(([ecourtsOn, open, ecourtsStatus, want]) => needsCheck({ cnr: 'X', ecourtsOn, ecourtsStatus, hearings: open.map((date) => ({ date, closed: false })) }, NOW) === want);
  check('credit is used only when a check is due', c.every(Boolean), c.join());
}

let browser;
try {
  for (let i = 0; i < 60 && !(await fetch(URL + '/login').catch(() => null)); i++) await pause(250);
  browser = await puppeteer.launch({ executablePath: chrome, headless: true });
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  // As on a phone over plain http
  await page.evaluateOnNewDocument(() => { delete Crypto.prototype.randomUUID; });
  await browser.defaultBrowserContext().overridePermissions(URL, ['notifications']);
  // The browser's own push service needs the internet, so the phone's side is stood in for here.
  await page.evaluateOnNewDocument((sub) => {
    Notification.requestPermission = async () => 'granted';
    const made = { ...sub, toJSON: () => sub, unsubscribe: async () => { localStorage.removeItem('sub'); return true; } };
    Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', { get: () => ({
      getSubscription: async () => (localStorage.getItem('sub') ? made : null),
      subscribe: async () => { localStorage.setItem('sub', '1'); return made; },
    }) });
  }, { endpoint: 'http://localhost:3198/phone', keys: { p256dh: phone.getPublicKey('base64url'), auth: phoneAuth.toString('base64url') } });
  // Every kind of request the owner's screens make, to try again later as staff
  const ownerCalls = new Map();
  page.on('request', (r) => {
    const id = r.headers()['next-action'];
    if (id && r.postData()) ownerCalls.set(id + (r.postData().match(/"(case|payment|hearing|file|promise)"/)?.[1] ?? ''), { headers: r.headers(), body: r.postData() });
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  const body = () => page.evaluate(() => document.body.innerText);
  const sees = (t) => page.waitForFunction((t) => document.body.innerText.includes(t), {}, t).then(() => true, () => false);
  const tap = async (t, scope = '') => {
    const h = await page.waitForSelector(`${scope} ::-p-text(${t})`, { visible: true });
    await h.evaluate((e) => (e.closest('button,a') ?? e).click());
  };
  const field = (label) => page.waitForSelector(`dialog ::-p-aria([name="${label}"])`);
  const type = async (label, text) => {
    const h = await field(label);
    await h.evaluate((e) => e.select?.());
    await h.type(text);
  };
  const shot = async (name) => {
    if (process.env.SHOTS) { await pause(400); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); }
  };
  // Measured element by element: mobile Chrome widens the page to hide overflow from scrollWidth.
  const fits = () => page.evaluate((w) => ![...document.querySelectorAll('main *, header *, nav *')].some((e) => {
    const r = e.getBoundingClientRect();
    return r.width && !e.classList.contains('sr') && (r.right > w + 1 || r.left < -1);
  }), page.viewport().width);
  const total = () => page.$eval('.hero-number', (e) => e.textContent);

  check('page may talk to this site only', (await fetch(URL + '/login')).headers.get('content-security-policy')?.includes("connect-src 'self'"));

  // Locked
  const locked = await fetch(URL + '/api/export', { redirect: 'manual' });
  check('export is locked without PIN', locked.status === 302 && locked.headers.get('location').endsWith('/login'));
  await page.goto(URL);
  check('app opens on the PIN screen', page.url().endsWith('/login') && !(await body()).includes('Sharma'));
  await shot('1-pin');
  const phoneSize = page.viewport();
  const filled = [];
  for (const width of [1093, 1366, 1920, 2560]) {
    await page.setViewport({ width, height: 700 });
    filled.push(await page.$eval('.login', (e) => { const r = e.getBoundingClientRect(); return r.left === 0 && r.right === document.documentElement.clientWidth; }));
  }
  await page.setViewport(phoneSize);
  await page.waitForSelector('#pin');
  check('PIN screen fills a laptop screen', filled.every(Boolean), filled.join());
  await page.type('#pin', '111111');
  check('wrong PIN refused', await sees('That PIN is not right'));
  await page.type('#pin', '482915');
  check('right PIN opens cases', await sees('Gupta Builders Agreement'));
  await shot('2-cases');
  check('cases fit the screen', await fits());

  // Add a case
  await page.click('.add');
  await tap('Save', 'dialog');
  check('empty name refused', await sees('Enter the first party.'));
  await type('First party', 'Test & Sons <b>');
  await type('Total amount (optional)', '1250000');
  check('commas while typing', (await (await field('Total amount (optional)')).evaluate((e) => e.value)) === '12,50,000');
  check('amount in words', await sees('= 12.5 lakh'));
  await type('Description (optional)', '=1+1 note');
  await shot('3-new-case');
  await page.$eval('dialog form', (f) => { f.requestSubmit(); f.requestSubmit(); });
  check('case saved and opened', (await sees('Case saved')) && (await sees('No payment yet.')));
  {
    check('serial numbers are hidden at first', !/No\. \d+ ·/.test(await body()));
    await page.goto(URL);
    check('and in the list', await sees('Test & Sons') && !(await page.$('.ledger .serial')));
    await shot('3-no-serial');
    await page.goto(URL + '/?tab=settings');
    const press = async () => (await page.waitForSelector('#serial-switch')).evaluate((e) => e.click());
    await press();
    check('Settings turns them on', await sees('Serial numbers are shown'));
    await page.goto(URL);
    check('the list has them after opening again', await page.waitForSelector('.ledger .serial').then(() => true, () => false));
    await page.goto(URL + '/?tab=settings');
    await press();
    await sees('Serial numbers are hidden');
    await tap('Cases', 'nav');
    check('and off again at once', !(await page.$('.ledger .serial')));
    await tap('Settings', 'nav');
    await press();
    await sees('Serial numbers are shown');
    await page.goto(URL);
    await tap('Test & Sons', '.ledger');
    await sees('No payment yet.');
  }
  check('serial number is next', (await body()).includes('No. 8 ·'));

  // Payments
  const paymentRows = () => page.$$eval('.block', (l) => l.find((e) => e.querySelector('h2')?.innerText === 'Payments received').querySelectorAll('li').length);
  await tap('Add payment');
  await type('Amount received', '500000');
  await type('Description (optional)', 'UPI');
  await shot('4-payment');
  await page.$eval('dialog form', (f) => { f.requestSubmit(); f.requestSubmit(); });
  await sees('Payment saved');
  check('double tap saves once', (await paymentRows()) === 1);
  check('pending goes down', (await total()) === '₹7,50,000', await total());
  await shot('5-case');
  check('case fits the screen', await fits());
  const wa = decodeURIComponent(await page.$eval('a[href*="wa.me"]', (a) => a.href));
  check('WhatsApp statement', wa.includes('Pending: ₹7,50,000') && wa.includes(': ₹5,00,000'));

  await tap('Add payment');
  await tap('Full pending', 'dialog');
  check('full pending fills in', (await (await field('Amount received')).evaluate((e) => e.value)) === '7,50,000');
  await type('Amount received', '800000');
  check('too much is pointed out', await sees('₹50,000 more than what is pending'));
  await page.$eval('dialog input[type=date]', (e) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '2099-01-01');
    e.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await tap('Save', 'dialog');
  check('future date refused', await sees('This date is in the future.'));
  await tap('Cancel', 'dialog');

  await tap('UPI', '.rows');
  await type('Amount received', '100000.50');
  await tap('Save', 'dialog');
  await sees('₹11,49,999.50');
  check('edit payment, with paise', (await total()) === '₹11,49,999.50', await total());
  await tap('UPI', '.rows');
  await tap('Delete payment', 'dialog');
  check('delete asks first', (await page.$eval('.confirm', (e) => e.innerText)).includes('₹1,00,000.50'));
  await tap('Cancel', '.confirm');
  await tap('Delete payment', '.sheet');
  await page.$eval('.confirm .button', (e) => e.click());
  await sees('Payment deleted');
  check('delete payment', (await total()) === '₹12,50,000', await total());
  await tap('Undo');
  await sees('Restored');
  check('undo brings it back', (await total()) === '₹11,49,999.50', await total());

  // No internet: the form must stay open with what he typed
  await tap('Add payment');
  await type('Amount received', '7000');
  await page.setOfflineMode(true);
  await tap('Save', 'dialog');
  const told = await sees('Check the internet connection');
  const kept = await (await field('Amount received')).evaluate((e) => e.value);
  await page.setOfflineMode(false);
  await tap('Save', 'dialog');
  await sees('Payment saved');
  check('offline keeps the entry, retry saves it once', told && kept === '7,000' && (await paymentRows()) === 2);

  // Promised payment date
  const until = (days) => {
    const d = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const setDate = (label, day) => field(label).then((h) => h.evaluate((e, day) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, day);
    e.dispatchEvent(new Event('input', { bubbles: true }));
  }, day));
  const promiseRow = () => page.$$eval('.rows button', (l) => l.find((e) => e.innerText.includes('Promised payment date'))?.innerText);
  await tap('Promised payment date', 'main');
  await setDate('Payment promised on', until(-3));
  await tap('Save', 'dialog');
  check('past promise refused', await sees('Choose today or a later date.'));
  await tap('7 days', 'dialog');
  await shot('12-promise');
  await tap('Save', 'dialog');
  await sees('Promised date saved');
  check('promise saved', (await promiseRow()).includes('In 7 days'), await promiseRow());
  await tap('Add payment');
  await type('Amount received', '1000');
  const carried = await (await field('Next payment promised on (optional)')).evaluate((e) => e.value);
  await shot('13-payment-next');
  await tap('Clear date', 'dialog');
  await tap('Save', 'dialog');
  await sees('Not set');
  check('payment keeps a later promise until cleared', carried === until(7) && (await promiseRow()).includes('Not set'), carried);
  await tap('Add payment');
  await type('Amount received', '1000');
  await tap('Tomorrow', 'dialog');
  await tap('Save', 'dialog');
  await page.waitForFunction(() => !document.querySelector('dialog'));
  check('payment sets the next promise', (await promiseRow()).includes('Tomorrow'), await promiseRow());
  await shot('14-case-promise');

  // Calendar file, fetched without the sign-in cookie, as Safari would
  const asked = page.waitForRequest((r) => r.url().includes('/api/calendar/'));
  await tap('Add to iPhone Calendar');
  const link = (await asked).url();
  const file = await fetch(link);
  const ics = await file.text();
  const day = until(1).replaceAll('-', '');
  check('calendar file opens without sign-in', file.status === 200 && file.headers.get('content-type').startsWith('text/calendar'));
  check('calendar event is 10 am India time with an alert', ics.includes(`DTSTART:${day}T043000Z`) && ics.includes(`DTEND:${day}T050000Z`) && ics.includes('BEGIN:VALARM'), ics);
  check('calendar file is well formed', ics.endsWith('END:VCALENDAR\r\n') && !/[^\r]\n/.test(ics)
    && ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75) && ics.replaceAll('\r\n ', '').includes('Pending ₹11\\,40\\,999.50'), ics);
  const [, id, end, mac] = link.match(/calendar\/(p\d+)-(\d+)-(\w+)/);
  const status = (t) => fetch(`${URL}/api/calendar/${t}/promise.ics`).then((r) => r.status);
  const old = Date.now() - 1000;
  const oldMac = createHmac('sha256', `${'x'.repeat(40)}:482915`).update(`link:${id}:${old}`).digest('hex');
  const goodMac = createHmac('sha256', `${'x'.repeat(40)}:482915`).update(`link:${id}:${end}`).digest('hex');
  check('calendar link works for one case only, and expires', goodMac === mac
    && (await status(`p5-${end}-${mac}`)) === 404 && (await status(`${id}-${old}-${oldMac}`)) === 404);
  check('app stays open after the calendar', (await promiseRow())?.includes('Tomorrow'));

  // Navigation and search
  await page.goBack();
  check('swipe back returns to the list', await page.waitForSelector('.search input', { visible: true }).then(() => true));
  await page.type('.search input', 'gupta');
  check('search', (await page.$$('.ledger li')).length === 1);
  await page.$eval('.search input', (e) => e.select());
  await page.type('.search input', 'zzz');
  check('search with no match', await sees('No case matches'));

  // Overview, compared with the database's own rows from the export
  await tap('Overview');
  await sees('Still to receive');
  await shot('6-overview');
  check('overview fits the screen', await fits());
  const block = (title) => page.$$eval('.block', (l, title) => l.find((e) => e.querySelector('h2')?.innerText === title)?.innerText ?? '', title);
  const [lateText, soonText, waitText] = [await block('Promised but late'), await block('Promised in the next 7 days'), await block('Waiting longest')];
  check('late promises listed', lateText.includes('Khan') && lateText.includes('5 days late') && !lateText.includes('Rao'), lateText);
  check('coming promises listed, soonest first', soonText.indexOf('Test & Sons') > 0 && soonText.indexOf('Test & Sons') < soonText.indexOf('Rao') && !soonText.includes('Mehta'), soonText);
  check('no case listed twice', !waitText.includes('Khan') && !waitText.includes('Rao') && waitText.includes('Mehta'), waitText);
  const remind = decodeURIComponent(await page.$eval('a[aria-label*="Khan"]', (a) => a.href));
  check('reminder mentions the promised date', remind.includes('Promised date: '));
  const csv = await page.evaluate(() => fetch('/api/export').then((r) => r.text()));
  const lines = csv.trim().split('\r\n').slice(1).map((l) => l.match(/"(?:[^"]|"")*"|[^,]+/g));
  const pendingSum = lines.reduce((s, l) => s + (l[5] === '""' ? 0 : Number(l[5])), 0);
  const shown = Number((await total()).replace(/[₹,]/g, ''));
  check('overview total equals the export', shown === pendingSum && shown > 0, `${shown} vs ${pendingSum}`);
  check('export has promised dates', csv.includes(`"${until(1)}"`) && lines.every((l) => l.length === 17));
  check('export blocks formulas', csv.includes(`"'=1+1 note"`));
  await page.evaluate(() => scrollTo(0, 620));
  await shot('7-overview-lower');
  await page.evaluate(() => scrollTo(0, 0));
  await page.click('[aria-label="Hide amounts"]');
  const covered = await body();
  check('hide amounts hides every figure', !/₹[\d]/.test(covered) && !/lakh|crore/.test(covered), covered.match(/.*(₹\d|lakh|crore).*/)?.[0]);
  await shot('8-hidden');
  await page.click('[aria-label="Hide amounts"]');

  // Delete a case and undo
  await tap('Cases', 'nav');
  await page.$eval('.search input', (e) => e.select());
  await page.type('.search input', 'Test');
  await tap('Test & Sons');
  await tap('Delete case', 'main');
  await page.$eval('.confirm .button', (e) => e.click());
  await sees('Case deleted');
  check('delete case', !(await page.$$eval('.ledger li', (l) => l.map((e) => e.innerText).join())).includes('Test & Sons'));
  await tap('Undo');
  await sees('Restored');
  check('undo delete case', (await body()).includes('Test & Sons'));

  // Diary
  const setIn = (label, value, event = 'input') => field(label).then((h) => h.evaluate((e, value, event) => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, value);
    e.dispatchEvent(new Event(event, { bubbles: true }));
  }, value, event));
  await tap('Diary', 'nav');
  check('diary shows today', await sees('2 in court'));
  await shot('15-diary');
  check('diary fits the screen', await fits());
  const list = decodeURIComponent(await page.$eval('a[href*="Court%20list"]', (a) => a.href));
  check('day list for WhatsApp', list.includes('1. *Sharma') && list.includes('2. *Khan') && list.includes('District Court, Room 7'));
  check('missed date is pointed out', (await block('Next date not entered')).includes('Mehta'));
  await page.click('[aria-label="After court: Mehta Textiles Recovery"]');
  await tap('Save', 'dialog');
  check('next date cannot be forgotten', await sees('Choose the next date, or tick'));
  await type('What happened (optional)', 'Reply filed');
  await setIn('Next date', until(1));
  check('says how busy the day is', await sees('1 other case that day'));
  await setIn('Next date', until(14));
  await (await field('Next purpose (optional)')).select('Evidence');
  await shot('16-after-court');
  await tap('Save', 'dialog');
  await sees('Next date ');
  await page.waitForFunction(() => !document.querySelector('dialog'));
  const coming = await block('Coming up');
  check('next date entered, court carried over', coming.includes('In 14 days') && coming.includes('Commercial Court · Evidence') && !(await block('Next date not entered')), coming);
  await page.click('.add');
  await tap('Save', 'dialog');
  check('court date needs a case', await sees('Choose the case.'));
  const bansal = await page.$$eval('dialog option', (l) => l.find((o) => o.text.includes('Bansal')).value);
  await (await field('Case')).select(bansal);
  await setIn('Court date', until(1));
  await (await field('Purpose (optional)')).select('Order');
  await page.$eval('dialog form', (f) => { f.requestSubmit(); f.requestSubmit(); });
  await sees('Court date saved');
  check('court date saved once', (await block('Coming up')).split('Bansal').length === 2);
  await tap('Bansal Steel Notice', 'main');
  await sees('Tell client');
  await shot('17-case-dates');
  check('case with dates fits the screen', await fits());
  const tell = decodeURIComponent(await page.$eval('a[href*="next%20court"]', (a) => a.href));
  check('client message has the date', tell.includes('The next court date in Bansal Steel Notice is *'));
  const askedCourt = page.waitForRequest((q) => q.url().includes('/api/calendar/h'));
  await tap('Calendar', '.row-chips');
  const courtIcs = await fetch((await askedCourt).url()).then((q) => q.text());
  check('court date calendar file', courtIcs.includes('SUMMARY:Court: Bansal Steel Notice') && courtIcs.includes(`DTSTART:${until(1).replaceAll('-', '')}T043000Z`) && courtIcs.split('BEGIN:VALARM').length === 3, courtIcs);
  await page.$eval('.rows .end .when', (e) => e.closest('button').click());
  await tap('Delete court date', 'dialog');
  await page.$eval('.confirm .button', (e) => e.click());
  await sees('Court date deleted');
  check('court date deleted', (await body()).includes('No court date yet.'));
  await page.goBack();

  // Settings
  await tap('Settings', 'nav');
  await sees('Restore');
  await shot('18-settings');
  check('settings fit the screen', await fits());
  check('deleted court date is listed', (await block('Recently deleted')).includes('Bansal'));
  await tap('Restore', 'main');
  check('restored from settings', await sees('Nothing deleted.'));
  const dates = await page.evaluate(() => fetch('/api/export?what=dates').then((q) => q.text()));
  check('court dates download', dates.includes('"Reply filed"') && dates.includes(`"${until(1)}",7,"Bansal Steel Notice"`), dates);
  await tap('Name', 'main');
  await (await field('Name')).evaluate((e) => e.select());
  await type('Name', 'Ankur Garg');
  await tap('Save', 'dialog');
  await sees('Name saved');
  await page.reload();
  check('name kept', await sees(', Ankur'));

  const other = await (await browser.createBrowserContext()).newPage();
  await other.goto(URL);
  await other.type('#pin', '482915');
  await other.waitForSelector('.tabbar');
  const changePin = async (current, next, again) => {
    for (const [label, value] of [['Current PIN', current], ['New PIN (6 digits)', next], ['New PIN again', again]]) await setIn(label, value);
    await tap('Save', 'dialog');
  };
  await tap('Change PIN', 'main');
  await changePin('482915', '735102', '735103');
  check('new PINs must match', await sees('The two new PINs do not match.'));
  await changePin('482915', '123456', '123456');
  check('easy PIN refused', await sees('too easy to guess'));
  await changePin('999999', '735102', '735102');
  check('current PIN needed', await sees('The current PIN is not right.'));
  await shot('19-pin');
  await changePin('482915', '735102', '735102');
  check('PIN changed', await sees('PIN changed'));
  await page.reload();
  check('this device stays signed in', await page.waitForSelector('.tabbar').then(() => true));
  await other.goto(URL);
  check('other devices are signed out', other.url().endsWith('/login'));
  await other.type('#pin', '482915');
  check('old PIN stops working', await other.waitForFunction(() => document.body.innerText.includes('That PIN is not right')).then(() => true));
  const hindi = await fetch(URL, { headers: { cookie: `ledger_session=${Date.now() + 1e6}.${encodeURIComponent('१'.repeat(64))}` }, redirect: 'manual' });
  check('odd characters do not break sign-in', hindi.status === 307, hindi.status);
  await other.type('#pin', '735102');
  check('new PIN works', await other.waitForSelector('.tabbar').then(() => true));
  await tap('Sign out other devices', 'main');
  await page.$eval('.confirm .button', (e) => e.click());
  await sees('Other devices are signed out');
  await other.goto(URL);
  await page.reload();
  check('sign out others keeps this device', other.url().endsWith('/login') && !page.url().endsWith('/login'));
  await page.goto(URL);

  // Client details
  await tap('Khan Partnership Matter', 'main');
  await tap('Add client mobile and CNR');
  await type('Client name', 'Imran Khan');
  await type('Client mobile', '12345');
  await tap('Save', 'dialog');
  check('wrong mobile refused', await sees('Check the mobile number.'));
  await setIn('Client mobile', '098765 43210');
  await type('CNR no.', 'mhau01-999999');
  await tap('Save', 'dialog');
  check('wrong CNR refused', await sees('Check the CNR number.'));
  await setIn('CNR no.', 'mhau01-999999-2015');
  await type('Case no.', 'CS 214/2025');
  await shot('21-client-form');
  await tap('Save', 'dialog');
  await sees('CNR MHAU019999992015');
  const hrefs = await page.$$eval('main a', (l) => l.map((a) => decodeURIComponent(a.href)));
  check('call, chat and eCourts SMS links', hrefs.includes('tel:+919876543210') && hrefs.includes('https://wa.me/919876543210') && hrefs.includes('sms:9766899899?&body=ECOURTS MHAU019999992015'), hrefs.join(' '));
  check('statement opens in his chat', hrefs.some((h) => h.startsWith('https://wa.me/919876543210?text=*Khan')));
  await shot('22-client');
  check('client details fit the screen', await fits());
  await tap('Add date', 'main');
  await type('Paste the eCourts SMS to find the date (optional)', `Next Date: ${until(40).split('-').reverse().join('-')} Evidence`);
  check('date read from the eCourts SMS', (await (await field('Court date')).evaluate((e) => e.value)) === until(40) && (await sees('Please check it.')));
  await tap('Cancel', 'dialog');

  // UPI
  await tap('UPI QR', 'main');
  await type('Your UPI ID', 'not a upi');
  await tap('Save', 'dialog');
  check('wrong UPI ID refused', await sees('does not look like a UPI ID'));
  await setIn('Your UPI ID', 'ankur.test@okhdfcbank');
  await tap('Save', 'dialog');
  await sees('UPI ID saved');
  await tap('UPI QR', 'main');
  await setIn('Amount', '50000.50');
  await pause(500);
  const png = Buffer.from((await page.$eval('.qr img', (i) => i.src)).split(',')[1], 'base64');
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const qr = jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data;
  check('QR pays the right ID and amount', qr === 'upi://pay?pa=ankur.test@okhdfcbank&pn=Ankur%20Garg&am=50000.50&cu=INR&tn=Khan%20Partnership%20Matter', qr);
  await shot('23-upi');
  await tap('Received', 'dialog');
  check('received amount goes to the payment', (await (await field('Amount received')).evaluate((e) => e.value)) === '50,000.50');
  await tap('Save', 'dialog');
  await sees('Send receipt');
  const receipt = decodeURIComponent(await page.$eval('.toast a', (a) => a.href));
  check('receipt', receipt.includes('wa.me/919876543210') && receipt.includes('₹50,000.50 on ') && receipt.includes('Pending: ₹3,09,999.50'), receipt);

  // Photos and papers
  const dir = mkdtempSync(join(tmpdir(), 'ledger-'));
  const noise = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: '#fff', noise: { type: 'gaussian', mean: 200, sigma: 25 } } }).png({ compressionLevel: 1 }).toBuffer();
  writeFileSync(join(dir, 'order.png'), noise);
  writeFileSync(join(dir, 'Court order.pdf'), '%PDF-1.4\n%test\n');
  writeFileSync(join(dir, 'fake.pdf'), 'MZ this is not a pdf');
  writeFileSync(join(dir, 'huge.pdf'), Buffer.concat([Buffer.from('%PDF-1.4'), Buffer.alloc(4.2 * 1048576)]));
  const add = async (...names) => (await page.$('input[type=file]')).uploadFile(...names.map((n) => join(dir, n)));
  await add('order.png', 'Court order.pdf');
  check('two files added', await sees('2 files added'));
  await add('fake.pdf');
  check('false PDF refused', await sees('Only photos and PDF files can be added.'));
  await add('huge.pdf');
  check('PDF over 4 MB refused', await sees('huge.pdf is over 4 MB'));
  await page.$$eval('.heading h2', (l) => l.find((e) => e.innerText === 'Photos and papers').scrollIntoView());
  await shot('24-files');
  check('files fit the screen', await fits());
  await tap('Photo ', 'main');
  await page.waitForSelector('.preview');
  await shot('25-photo');
  const photoLink = await page.$eval('.pair a', (a) => a.href);
  const photo = await fetch(photoLink);
  const small = Buffer.from(await photo.arrayBuffer());
  const meta = await sharp(small).metadata();
  console.log(`      photo: ${(noise.length / 1048576).toFixed(1)} MB became ${(small.length / 1048576).toFixed(2)} MB`);
  check('photo is made smaller', meta.width === 2000 && meta.height === 1500 && meta.format === 'jpeg' && small.length < 1.5 * 1048576);
  const fileMac = photoLink.match(/files\/(f\d+)-(\d+)-(\w+)\/(.*)/);
  const tryFile = (t) => fetch(`${URL}/api/files/${t}/x`).then((q) => q.status);
  check('file links are private', (await tryFile(`f99-${fileMac[2]}-${fileMac[3]}`)) === 404 && (await tryFile('1')) === 404
    && (await fetch(`${URL}/api/calendar/${fileMac.slice(1, 4).join('-')}/event.ics`)).status === 404
    && (await fetch(`${URL}/api/files?case=5&key=${'0'.repeat(36)}`, { method: 'POST', body: '%PDF-1.4' })).status === 401);
  await setIn('Name', 'Stay order');
  await tap('Save', 'dialog');
  await sees('File saved');
  check('file renamed', (await block('Photos and papers')).includes('Stay order'));
  await tap('Stay order', 'main');
  await tap('Delete file', 'dialog');
  await page.$eval('.confirm .button', (e) => e.click());
  await sees('File deleted');
  check('deleted file stops opening', (await fetch(photoLink)).status === 404 && !(await block('Photos and papers')).includes('Stay order'));
  await tap('Undo');
  await sees('Restored');
  check('file restored', (await block('Photos and papers')).includes('Stay order') && (await fetch(photoLink)).status === 200);
  rmSync(dir, { recursive: true });

  // Court dates from eCourts
  const tapIn = (title, label) => page.waitForFunction((title, label) => {
    const section = [...document.querySelectorAll('main section')].find((s) => s.querySelector('h2')?.textContent === title);
    const button = [...(section?.querySelectorAll('button') ?? [])].find((b) => b.textContent.includes(label));
    button?.click();
    return !!button;
  }, {}, title, label);
  const newCase = async (name, cnr, ...dates) => {
    await page.goto(URL);
    await page.click('.add');
    await type('First party', name);
    await type('Total amount (optional)', '1000');
    await tap('Save', 'dialog');
    await sees('Add client mobile and CNR');
    await tap('Add client mobile and CNR');
    await type('CNR no.', cnr);
    await tap('Save', 'dialog');
    await sees(`CNR ${cnr}`);
    for (const d of dates) {
      await tap('Add date', 'main');
      await setIn('Court date', d);
      await tap('Save', 'dialog');
      await page.waitForFunction(() => !document.querySelector('dialog'));
    }
  };
  const checkNow = async () => {
    await tapIn('Client and court', 'Get date from eCourts');
    await page.waitForFunction(() => document.body.innerText.includes('Checking, up to'));
    await page.waitForFunction(() => !document.body.innerText.includes('Checking, up to'), { timeout: 30000 });
  };
  const [A, B, C, D] = ['DLND020000012026', 'DLND020000022026', 'DLND020000032026', 'DLND020000042026'];
  court.known[A] = { next: until(21), business: [{ date: until(-2), business: 'Reply\nfiled' }] };
  await newCase('Check Passed', A, until(-2));
  await checkNow();
  let rows = await block('Court dates');
  check('eCourts gives the next date and closes the last', rows.includes('Arguments') && rows.includes('From eCourts') && rows.includes('Reply filed'), rows);
  check('eCourts answer shown on the case', (await block('Client and court')).includes('Next on eCourts:') && (await body()).includes('CS 77/2026'));
  await shot('27-ecourts');
  check('case with eCourts answer fits the screen', await fits());
  await checkNow();
  check('a second check soon after pays for no new refresh', court.refreshes.length === 1 && (await block('Court dates')) === rows);

  court.known[B] = { next: until(30) };
  await newCase('Check Own Date', B, until(12));
  const mine = await block('Court dates');
  await checkNow();
  check('his own date is not changed', (await block('Court dates')) === mine && (await block('Client and court')).includes('Use '), await block('Court dates'));
  await shot('28-ecourts-choose');
  await tapIn('Client and court', 'Use ');
  await sees('Court date changed');
  rows = await block('Court dates');
  check('he can take the eCourts date', rows.includes('From eCourts') && rows !== mine && !(await block('Client and court')).includes('Use '), rows);

  await newCase('Check Wrong CNR', C);
  await checkNow();
  check('unknown CNR explained', (await block('Client and court')).includes('eCourts does not know this CNR'));
  court.broke = true;
  court.known[D] = { next: until(25) };
  await newCase('Check Evening', D, until(-1));
  await checkNow();
  check('no credit explained', await sees('credit is finished'));
  court.broke = false;
  check('key is sent only as a bearer token', [...court.keys].join() === 'Bearer eci_live_test' && !(await page.content()).includes('eci_live_test'));

  // A new case found on eCourts and filled in from there
  {
    const [F, G, H] = ['RJJP010000772026', 'RJJP010000782026', 'RJJP010000792026'];
    const hit = (cnr, a, b, more) => ({ cnr, caseType: 'CS', caseStatus: 'PENDING', registrationNumber: `${cnr.slice(8, 12)}/2026`, petitioners: [a], respondents: [b], nextHearingDate: until(18), ...more });
    court.results = [hit(F, 'ABHINAV KUMAR', 'KHEMCHAND'), hit(A, 'ALREADY', 'THERE'), hit(H, 'THIRD', 'ONE', { caseStatus: 'DISPOSED' })];
    court.known[F] = { next: until(18), more: { petitioners: ['ABHINAV KUMAR'], respondents: ['KHEMCHAND', 'SURESH', 'MAHESH'],
      petitionerAdvocates: ['ANKUR GARG'], respondentAdvocates: ['Shri Test Kumar Owner'], filingDate: '2026-02-11', actsAndSections: 'CPC | Order 39', courtName: 'Civil Judge, Jaipur' } };
    court.known[G] = { next: until(0), more: { petitioners: ['Today'], respondents: ['Listed'] } };
    const value = async (label) => (await field(label)).evaluate((e) => e.value);
    await page.goto(URL);
    await page.click('.add');
    const paidFor = court.reads.length;
    await tap('Find on eCourts', 'dialog');
    await page.waitForFunction(() => document.querySelectorAll('.finder option').length === 3);
    await tap('Advocate name', '.finder');
    check('his own name is ready for finding his cases', (await value('Search by advocate name')).length > 0);
    await type('Search by advocate name', 'Test Owner');
    await (await field('State')).select('RJ');
    await type('District (optional)', 'Nowhere');
    await page.keyboard.press('Enter');
    check('a district that is not found is explained and costs nothing', await sees('No district called Nowhere') && !court.searches.length && !!(await page.$('dialog')));
    await type('District (optional)', 'Jaipur');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.found-cases b');
    const asked = new URLSearchParams(court.searches[0]);
    check('search asks for his name, district and running cases', court.searches.length === 1 && asked.get('advocates') === 'Test Owner' && asked.get('stateCodes') === 'RJ' && asked.get('districtCodes') === '9' && asked.get('caseStatuses') === 'PENDING', court.searches.join());
    const hits = await page.$eval('.found-cases', (e) => e.innerText);
    check('results show names, number and next date', hits.includes('Abhinav Kumar V/S Khemchand') && hits.includes('CS 0077/2026') && hits.includes('Next ') && hits.includes('Already in your cases'), hits);
    await shot('50-finder');
    check('search fits the screen', await fits());
    await tap('Show more', '.finder');
    check('more results are added below', await sees('Third V/S One') && (await page.$$('.found-cases b')).length === 3 && (await body()).includes('Disposed'));
    await tap('Abhinav Kumar', '.finder');
    await sees('Filled in from eCourts');
    const form = [];
    for (const l of ['First party', 'Second party', 'Date', 'Purpose (optional)', 'Case no.', 'CNR no.', 'Client name', 'Court (optional)', 'Description (optional)']) form.push(await value(l));
    check('the form is filled in from eCourts, with his own side as the client', form.slice(0, 8).join('|') === `Abhinav Kumar|Khemchand & Ors.|${until(18)}|Arguments|CS 77/2026|${F}|Abhinav Kumar|`, form.join('|'));
    check('the rest goes in the description', form[8].includes('Court: Civil Judge, Jaipur') && form[8].includes('Filed on: 11 Feb 2026') && form[8].includes('Acts: CPC | Order 39') && form[8].includes('First party advocate: ANKUR GARG'), form[8]);
    check('one case is paid for once', court.reads.length === paidFor + 1);
    await shot('51-filled');
    await tap('Save', 'dialog');
    await sees('Case saved');
    const made = await block('Court dates');
    check('next date and purpose go in the diary', made.includes('Arguments') && (await body()).includes('Abhinav Kumar V/S Khemchand & Ors.'), made);

    // By CNR, and in court this very day
    await page.goto(URL);
    await page.click('.add');
    await tap('Find on eCourts', 'dialog');
    await type('Search by party name', G.toLowerCase());
    await page.keyboard.press('Enter');
    await sees('Filled in from eCourts');
    await tap('Save', 'dialog');
    await sees('Case saved');
    check('a CNR alone is enough, and a date today goes in the diary', (await block('Court dates')).includes('Arguments') && (await body()).includes('Today V/S Listed'), await block('Court dates'));

    await tap('Edit case', 'main');
    await type('First party', 'My Own Name');
    await setIn('CNR no.', '');
    await tap('Find on eCourts', 'dialog');
    await tap('CNR no.', '.finder .chips');
    await type('Search by CNR no.', G);
    await page.keyboard.press('Enter');
    await sees('Filled in from eCourts');
    check('a saved case keeps what he wrote', (await value('First party')) === 'My Own Name' && (await value('CNR no.')) === G && !(await page.$('.finder')));
    await tap('Cancel', 'dialog');

    // Wrong CNR and no credit
    await page.goto(URL);
    await page.click('.add');
    await tap('Find on eCourts', 'dialog');
    await type('Search by party name', 'RJJP010000992026');
    await page.keyboard.press('Enter');
    check('unknown CNR explained in the search', await sees('eCourts does not know this CNR'));
    court.broke = true;
    await type('Search by party name', 'Sharma');
    await page.keyboard.press('Enter');
    check('no credit explained in the search', await sees('credit is finished'));
    court.broke = false;
    await tap('Cancel', 'dialog');

    // The free way: the file from the official eCourts app
    const [I, J, K] = ['RJJP020000012026', 'RJJP020000022026', 'RJJP020000032026'];
    const box = mkdtempSync(join(tmpdir(), 'ledger-'));
    const bring = async (rows) => {
      writeFileSync(join(box, 'myCases.txt'), typeof rows === 'string' ? rows : JSON.stringify(rows.map((x) => JSON.stringify(x))));
      await page.goto(URL + '/?tab=settings');
      await tap('Bring in all your cases', 'main');
      await (await page.waitForSelector('dialog input[type=file]')).uploadFile(join(box, 'myCases.txt'));
    };
    const spent = [court.searches.length, court.reads.length, court.refreshes.length].join();
    await bring('not a case list');
    check('a wrong file is explained', await sees('No cases were found in this file'));
    const first = [exported(I, 'IMPORT ONE', 'STATE', { date_next_list: until(33), date_last_list: until(-9) }), exported(J, 'Import Two', 'State', { date_next_list: until(34), court_no_desg_name: 'ACJM 3' }),
      exported(K, 'Import Done', 'State', { date_of_decision: until(-40), date_last_list: until(-40) })];
    await bring(first);
    check('finished cases start unticked', await sees('New: 2 of 3 chosen'));
    await (await page.waitForSelector('.short-courts .field:last-of-type input')).type('MJM');
    await page.$eval('dialog .found-cases', (e) => e.scrollIntoView());
    await shot('52-import');
    check('import fits the screen', await fits());
    await tap('Import', 'dialog header .strong');
    check('cases come in from the file', await sees('2 cases added'));
    await page.goto(URL);
    await tap('Import One V/S State', 'main');
    await sees('Court dates');
    const dates1 = await block('Court dates');
    check('an imported case has its dates, purpose, CNR and court', dates1.includes('Evidence') && dates1.includes('MJM') && (await page.$$eval('.block', (l) => l.find((e) => e.querySelector('h2')?.innerText === 'Court dates').querySelectorAll('li').length)) === 2 && (await body()).includes(`CNR ${I}`) && (await body()).includes('CS 77/2026'), dates1);
    await shot('53-imported');
    await bring([{ ...first[0], date_next_list: until(47), purpose_name: 'Final Arguments' }, first[1]]);
    check('a later file only checks the cases already here', await sees('2 cases already in the app') && await sees('No new cases in this file'));
    await tap('Import', 'dialog header .strong');
    await sees('2 cases checked for new dates');
    await page.goto(URL);
    check('nothing is added twice', (await page.$$eval('main a, main button', (l) => l.filter((e) => e.innerText.includes('Import Two')).length)) === 1);
    await tap('Import One V/S State', 'main');
    await sees('Court dates');
    check('a changed date is offered, not forced', (await block('Client and court')).includes('Use ') && (await block('Court dates')) === dates1);
    check('the import costs nothing', spent === [court.searches.length, court.reads.length, court.refreshes.length].join());
    rmSync(box, { recursive: true });

    // Leave the lists as the next checks expect them
    for (const name of ['Abhinav Kumar', 'Today V/S', 'Import One', 'Import Two']) {
      await page.goto(URL);
      await tap(name, 'main');
      await sees('Court dates');
      await tap('Edit case', 'main');
      await tap('Delete case', 'dialog');
      await page.waitForSelector('.confirm .button');
      await page.$eval('.confirm .button', (e) => e.click());
      await sees('deleted');
    }
  }

  await page.goto(URL + '/?tab=settings');
  await sees('checks used so far');
  await tapIn('Automatic court dates', 'Turn on');
  check('sharing CNRs is asked first', await sees('a private company'));
  await shot('29-auto-ask');
  await page.$eval('.confirm .button', (e) => e.click());
  check('automatic dates turned on', await sees('Automatic court dates are on'));
  const paidBefore = court.reads.length;

  // Evening alert
  await page.goto(URL + '/?tab=settings');
  await tapIn('Evening alert', 'Turn on');
  check('alert turned on', await sees('Evening alert is on'));
  await tap('Send tonight’s alert now', 'main');
  await sees('Sent. It should appear');
  const evening = alerts.at(-1);
  check('alert says who is in court tomorrow', evening?.title === 'Tomorrow: 2 in court' && evening.body.includes('Gupta Builders Agreement') && evening.body.includes('Bansal Steel Notice') && evening.body.includes('Payment promised: Test & Sons <b>'), JSON.stringify(evening));
  check('alert shows no amounts', !/₹|\d{4}/.test(evening.title + evening.body) && evening.auth.startsWith('vapid '));
  const runEvening = (planned, type = 'com.vercel.schedule.v1beta') => fetch(URL + '/api/evening', { method: 'POST', headers: { 'ce-type': type, 'ce-vssscheduledat': new Date(planned).toISOString() } });
  const results = [];
  for (const planned of [Date.now() - 5 * 3600000, Date.now(), Date.now()]) results.push((await (await runEvening(planned)).json()).sent);
  check('8 pm job: skips when hours late, sends once a day', results.join() === '0,1,0' && (await runEvening(Date.now(), 'x')).status === 400, results.join());
  const paid = court.reads.slice(paidBefore);
  check('8 pm job fills in the next date, once', paid.join() === D && alerts.at(-1).body.includes('New date from eCourts: Check Evening'), paid.join() + ' ' + JSON.stringify(alerts.at(-1)));
  await tap('Sign out other devices', 'main');
  await page.$eval('.confirm .button', (e) => e.click());
  await sees('Other devices are signed out');
  await tap('Send tonight’s alert now', 'main');
  await page.waitForFunction(() => document.body.innerText.includes('Sent. It should appear'));
  check('this phone keeps its alerts after others are signed out', alerts.length === 3, alerts.length);
  await shot('26-settings');
  await tapIn('Evening alert', 'Turn off');
  await sees('Evening alert is off');
  check('settings show storage used', (await block('File storage')).includes('2 files'));
  await page.goto(URL);
  await page.type('.search input', '98765');
  check('search by mobile', (await page.$$('.ledger li')).length === 1);

  // Staff: everything except money
  const money = /₹|"(total|received|pending)":[1-9]|"amount":|"promised":"/;
  const staffContext = await browser.createBrowserContext();
  const staff = await staffContext.newPage();
  await staff.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const staffSees = (t) => staff.waitForFunction((t) => document.body.innerText.includes(t), { timeout: 8000 }, t).then(() => true, () => false);
  const staffTap = async (t, scope = '') => (await staff.waitForSelector(`${scope} ::-p-text(${t})`, { visible: true, timeout: 8000 })).evaluate((e) => (e.closest('button,a') ?? e).click());
  const staffShot = async (name) => { if (process.env.SHOTS) { await pause(400); await staff.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
  const staffFits = () => staff.evaluate(() => ![...document.querySelectorAll('main *, header *, nav *')].some((e) => { const r = e.getBoundingClientRect(); return r.width && !e.classList.contains('sr') && r.right > 391; }));
  const heard = [];
  staff.on('response', (r) => r.url().startsWith(URL) && !/\.(js|css|png)/.test(r.url()) && r.text().then((t) => heard.push(t), () => {}));
  await staff.goto(URL);
  await staff.type('#pin', '864209');
  check('staff PIN opens the app', await staff.waitForSelector('.tabbar').then(() => true, () => false));
  const staffHtml = await (await fetch(URL, { headers: { cookie: (await staffContext.cookies()).map((c) => `${c.name}=${c.value}`).join('; ') } })).text();
  check('no amount is sent to the staff phone', staffHtml.includes('Khan Partnership Matter') && !money.test(staffHtml.replaceAll('\\"', '"')), staffHtml.replaceAll('\\"', '"').match(money)?.[0]);
  check('staff have no Overview tab', !(await staff.$eval('.tabbar', (e) => e.innerText)).includes('Overview'));
  check('staff see no serial numbers', !(await staff.$('.serial')) && !/"no":[1-9]/.test(staffHtml.replaceAll('\\"', '"')) && staffHtml.replaceAll('\\"', '"').includes('"no":0'));
  const staffScreens = [await staffFits()];
  await staffShot('30-staff-cases');
  await staff.goto(URL + '/?tab=overview');
  check('Overview address shows staff the cases', (await staff.$eval('h1', (e) => e.textContent)) === 'Cases');
  await staff.goto(URL + '/?tab=settings');
  const staffSettings = await staff.$eval('main', (e) => e.innerText);
  check('staff settings only log out', staffSettings.includes('Log out') && !/Change|staff PIN|UPI|Download|deleted/i.test(staffSettings), staffSettings);
  staffScreens.push(await staffFits());
  await staff.goto(URL);
  await staffTap('Khan Partnership Matter', 'main');
  await staffSees('Photos and papers');
  const staffCase = await staff.$eval('main', (e) => e.innerText);
  check('case page has no serial number for staff', !/No\. \d+ ·/.test(await staff.$eval('body', (e) => e.innerText)));
  check('case page has no money or delete for staff', !/₹|payment|pending|received|UPI|Delete/i.test(staffCase) && staffCase.includes('Court dates'), staffCase);
  staffScreens.push(await staffFits());
  await staffShot('31-staff-case');
  await staffTap('Edit', 'header');
  await staff.waitForSelector('dialog');
  check('staff edit form has no amount', !(await staff.$eval('dialog', (e) => e.innerText)).includes('amount'));
  check('staff edit form has no description', !(await staff.$('dialog textarea')) && !staffHtml.includes('waiting for papers') && !staffCase.includes('waiting for papers'));
  await staffTap('Save', 'dialog');
  await staffSees('Case saved');
  await staffTap('Add date', 'main');
  await staff.waitForSelector('dialog input[type=date]');
  await staff.$eval('dialog input[type=date]', (e, day) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, day); e.dispatchEvent(new Event('input', { bubbles: true })); }, until(50));
  await staffTap('Save', 'dialog');
  check('staff can add a court date', await staffSees('Court date saved'));
  check('every screen fits for staff', staffScreens.every(Boolean), staffScreens.join());
  await staff.goto(URL + '/?tab=diary');
  await staffShot('32-staff-diary');

  await page.goto(URL + '/?tab=overview');
  const before = await total();
  await page.goto(URL);
  await tap('Khan Partnership Matter', 'main');
  check('total stays as it was after a staff edit', (await body()).includes('Dissolution, waiting for papers') && (await body()).includes('received of ₹4,80,000'), await body());

  // The same requests the owner makes, sent with the staff login
  const staffCookie = (await staffContext.cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
  const leaks = [];
  for (const [id, { headers, body: sent }] of ownerCalls) {
    const r = await fetch(URL, { method: 'POST', redirect: 'manual', headers: { 'next-action': headers['next-action'], 'content-type': headers['content-type'], accept: 'text/x-component', cookie: staffCookie }, body: sent });
    const t = await r.text();
    if (money.test(t)) leaks.push(`${id} ${t.match(money)[0]}`);
  }
  check(`no owner request gives staff an amount (${ownerCalls.size} tried)`, ownerCalls.size > 15 && !leaks.length, leaks.join(' | '));
  check('nothing the staff phone received has an amount', heard.length > 3 && !heard.some((t) => money.test(t.replaceAll('\\"', '"'))));
  const staffExports = await Promise.all(['', '?what=dates'].map((q) => fetch(URL + '/api/export' + q, { headers: { cookie: staffCookie }, redirect: 'manual' })));
  check('staff cannot download', staffExports.every((r) => r.status === 302 || r.status === 307), staffExports.map((r) => r.status).join());
  await page.goto(URL + '/?tab=overview');
  check('those requests changed no money', (await total()) === before, `${before} ${await total()}`);

  await page.goto(URL + '/?tab=settings');
  await tapIn('Staff login', 'Change staff PIN');
  await setIn('Staff PIN (6 digits)', '735102');
  await setIn('Staff PIN again', '735102');
  await tap('Save', 'dialog');
  check('staff PIN cannot be the owner PIN', await sees('That is your own PIN'));
  await setIn('Staff PIN (6 digits)', '246813');
  await setIn('Staff PIN again', '246813');
  await tap('Save', 'dialog');
  await sees('Staff PIN saved');
  await staff.goto(URL);
  check('new staff PIN signs out staff', staff.url().endsWith('/login'));
  await staff.type('#pin', '864209');
  check('old staff PIN stops working', await staffSees('That PIN is not right'));
  await staff.type('#pin', '246813');
  await staff.waitForSelector('.tabbar');
  await shot('33-settings-staff');
  await tapIn('Staff login', 'Turn off');
  await page.$eval('.confirm .button', (e) => e.click());
  await sees('Staff are signed out');
  await staff.goto(URL);
  await staff.type('#pin', '246813');
  check('staff login turned off', await staffSees('That PIN is not right'));
  await tapIn('Staff login', 'Turn on');
  check('staff login turned on again', await sees('Staff can open the app'));

  // A case without an amount, added by staff
  await staff.waitForFunction(() => document.querySelector('#pin').value === '');
  await staff.type('#pin', '246813');
  await staff.waitForSelector('.tabbar');
  await staff.click('.add');
  await staff.waitForSelector('dialog input');
  check('staff new case form has no amount', !(await staff.$eval('dialog', (e) => e.innerText)).toLowerCase().includes('amount'));
  await staff.type('dialog input', 'Staff Added Case');
  check('staff new case form has no description', !(await staff.$('dialog textarea')) && !(await staff.$eval('dialog', (e) => e.innerText)).includes('escription'));
  const setCaseDate = (p, day) => p.$eval('dialog input[type=date]', (e, day) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, day); e.dispatchEvent(new Event('input', { bubbles: true })); }, day);
  await setCaseDate(staff, until(41));
  check('form says a later date goes in the Diary', await staffSees('Also goes in the Diary'));
  await staffShot('35-staff-new');
  await staffTap('Save', 'dialog');
  await staffSees('Case saved');
  check('staff can add a case', (await staff.$eval('h1', (e) => e.textContent)) === 'Staff Added Case');
  await staff.goto(URL);
  check('staff see no card colours', (await staff.$$('.owed, .paid')).length === 0 && !(await staff.$eval('main', (e) => e.innerText)).includes('Enter the amount'));

  const beforeBlank = await page.goto(URL + '/?tab=overview').then(total);
  check('overview lists cases without an amount', (await block('Amount not entered')).includes('Staff Added Case'));
  await page.goto(URL);
  const card = (name) => page.$$eval('.ledger li', (l, name) => { const e = l.find((x) => x.innerText.includes(name)); return e && { css: e.className, text: e.innerText }; }, name);
  const blankCard = await card('Staff Added Case');
  check('card asks the admin for the amount', blankCard.css === '' && blankCard.text.includes('Enter the amount') && !blankCard.text.includes('Pending'), JSON.stringify(blankCard));
  await shot('36-cards');
  await tap('Staff Added Case', 'main');
  const courtRows = () => page.$$eval('.block', (l) => l.find((e) => e.querySelector('h2')?.innerText === 'Court dates').querySelectorAll('li').length);
  const inDiary = async () => { await page.goto(URL + '/?tab=diary'); const n = (await body()).split('Staff Added Case').length - 1; await page.goto(URL); await tap('Staff Added Case', 'main'); await sees('Court dates'); return n; };
  const moveCase = async (day) => { await tap('Edit', 'header'); await page.waitForSelector('dialog'); await setCaseDate(page, day); await tap('Save', 'dialog'); await sees('Case saved'); await page.waitForFunction(() => !document.querySelector('dialog[open]')); };
  const first = [await courtRows(), await inDiary()];
  check('a later case date is in the Diary', first[0] === 1 && first[1] >= 1, first.join());
  const cell = async (day) => { // the number shown on that day of the calendar
    await page.goto(URL + '/?tab=diary');
    const label = `${Number(day.slice(8))} ${new Date(day + 'T00:00Z').toLocaleString('en', { month: 'short', timeZone: 'UTC' })} ${day.slice(0, 4)}`;
    for (let i = 0; i < 3; i++) {
      const n = await page.$$eval('.days button', (l, label) => l.find((b) => b.getAttribute('aria-label').includes(label + ','))?.getAttribute('aria-label'), label);
      if (n) { await page.goto(URL); await tap('Staff Added Case', 'main'); await sees('Court dates'); return Number(n.match(/(\d+) in court/)[1]); }
      await page.click('[aria-label="Next month"]');
    }
  };
  const [was41, was43] = [await cell(until(41)), await cell(until(43))];
  await moveCase(until(43));
  const moved = [await courtRows(), await cell(until(41)), await cell(until(43))];
  check('changing the case date moves its Diary entry', moved[0] === 1 && moved[1] === was41 - 1 && moved[2] === was43 + 1, `${was41},${was43} -> ${moved}`);
  await moveCase(until(43));
  check('saving again adds no second entry', (await courtRows()) === 1);
  await moveCase(until(-5));
  check('a past case date leaves the Diary', (await courtRows()) === 0 && (await inDiary()) === 0);
  await shot('37-no-amount');
  const pay = async (n) => {
    await tap('Add payment', 'main');
    await setIn('Amount received', String(n));
    await tap('Save', 'dialog');
    await sees('Payment saved');
    await page.waitForFunction(() => !document.querySelector('dialog'));
  };
  await pay(100);
  const early = decodeURIComponent(await page.$eval('.toast a', (a) => a.href));
  check('receipt without a total says nothing about pending', early.includes('₹100') && !/pending/i.test(early), early);
  check('payment is kept before the amount is known', (await body()).includes('received so far'));
  await tap('Enter the amount', 'main');
  await type('Total amount (optional)', '0');
  await tap('Save', 'dialog');
  check('zero is refused', await sees('Check the total amount'));
  await setIn('Total amount (optional)', '1000');
  await tap('Save', 'dialog');
  await page.waitForFunction(() => !document.querySelector('dialog'));
  await pay(899);
  await page.goto(URL);
  const oneLeft = await card('Staff Added Case');
  check('card is red with one rupee pending', oneLeft.css === 'owed' && /₹1$/.test(oneLeft.text.trim()), JSON.stringify(oneLeft));
  await tap('Staff Added Case', 'main');
  await pay(1);
  await page.goto(URL);
  check('card is green when all is received', (await card('Staff Added Case')).css === 'paid');
  await shot('38-cards');
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await shot('39-cards-dark');
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  const thin = await page.$$eval('.ledger li', (l) => {
    const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    const lum = (c) => { const [r, g, b] = rgb(c); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    return l.flatMap((li) => { const bg = lum(getComputedStyle(li.className ? li : li.parentElement).backgroundColor); return [...li.querySelectorAll('small,.money,strong,.enter,.warn')].map((e) => { const t = lum(getComputedStyle(e).color); return [(Math.max(bg, t) + 0.05) / (Math.min(bg, t) + 0.05), e.className + e.textContent]; }); }).filter(([r]) => r < 4.5);
  });
  check('text on the coloured cards is easy to read', !thin.length, JSON.stringify(thin.slice(0, 4)));
  await page.goto(URL + '/?tab=overview');
  check('overview total unchanged once it is paid', (await total()) === beforeBlank && !(await block('Amount not entered')));
  await page.goto(URL + '/?tab=settings');
  await sees('Staff can open the app');

  // An update while the app is open
  const comeBack = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.evaluate(() => { window.old = true; });
  await comeBack();
  await pause(500);
  const stayed = await page.evaluate(() => window.old);
  await page.setRequestInterception(true);
  const answer = (r) => (r.url().endsWith('/api/version') ? r.respond({ status: 200, body: 'newer' }) : r.continue());
  page.on('request', answer);
  await tap('Name', 'main');
  await field('Name');
  await comeBack();
  await pause(500);
  const typing = await page.evaluate(() => window.old);
  await tap('Cancel', 'dialog');
  await page.waitForFunction(() => !document.querySelector('dialog'));
  await comeBack();
  const reloaded = await page.waitForFunction(() => !window.old && document.querySelector('.tabbar')).then(() => true, () => false);
  page.off('request', answer);
  await page.setRequestInterception(false);
  check('an open app takes an update by itself, but not while typing', stayed && typing && reloaded, [stayed, typing, reloaded].join());

  // Small iPhone, crore amounts, dark mode
  await page.click('.add');
  await type('First party', 'Very Long Name Infrastructure Development Corporation Limited');
  await type('Total amount (optional)', '999999999999');
  await tap('Save', 'dialog');
  await sees('Case saved');
  await page.setViewport({ width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const smallDetail = await fits();
  await page.goto(URL);
  const smallList = await fits();
  await shot('9-small');
  await page.goto(URL + '/?tab=overview');
  await shot('9-small-overview');
  const smallFits = [smallDetail, smallList, await fits()];
  await page.goto(URL + '/?tab=diary');
  smallFits.push(await fits());
  await shot('20-small-diary');
  await page.goto(URL + '/?tab=settings');
  smallFits.push(await fits());
  check('every screen fits a small iPhone', smallFits.every(Boolean), smallFits.join());
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.goto(URL);
  await shot('10-dark');
  await page.setViewport({ width: 1200, height: 800 });
  await shot('11-desktop');
  await tap('Khan Partnership Matter', 'main');
  await sees('Photos and papers');
  const side = await page.$eval('.tabbar', (e) => { const r = e.getBoundingClientRect(); return r.left === 0 && r.top === 0 && r.width < 260 && r.height >= 800; });
  await tap('Diary', 'nav');
  await sees('in court');
  const wide = [];
  for (const width of [1000, 1366, 1920]) for (const tab of ['cases', 'diary', 'overview', 'settings']) {
    await page.setViewport({ width, height: 800 });
    await page.goto(`${URL}/?tab=${tab}`);
    wide.push(await fits());
  }
  check('laptop: menu at the side, works inside a case, every screen fits', side && wide.every(Boolean), `${side} ${wide}`);

  // The list of courts, and the filters
  {
    const settle = () => page.waitForFunction(() => !document.querySelector('dialog'));
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(URL + '/?tab=settings');
    const addCourt = async (name) => { await tap('Add court', 'main'); await type('Court name', name); await tap('Save', 'dialog'); };
    await addCourt('Tis Hazari');
    await settle();
    await sees('Tis Hazari');
    check('a court is added in Settings', (await block('Courts')).includes('Tis Hazari'));
    await shot('47-courts');
    check('courts fit the screen', await fits());
    await addCourt('tis hazari');
    await settle();
    check('the same court is not listed twice', (await block('Courts')).toLowerCase().split('tis hazari').length === 2);
    await tap('District Court, Room 7', 'main');
    await page.waitForSelector('dialog');
    check('a court in use cannot be removed', !(await page.$eval('dialog', (e) => e.innerText)).includes('Remove from the list'));
    await setIn('Court name', 'Commercial Court');
    await tap('Save', 'dialog');
    check('two courts cannot get the same name', await sees('This court is already in the list.'));
    await tap('Cancel', 'dialog');
    await settle();
    await tap('Tis Hazari', 'main');
    await page.waitForSelector('dialog');
    await setIn('Court name', 'Saket Court');
    await tap('Save', 'dialog');
    await settle();
    check('a court can be renamed', (await block('Courts')).includes('Saket Court') && !(await block('Courts')).includes('Tis Hazari'));

    // Chosen in a new case, whose later date goes to the diary with it
    await page.goto(URL);
    await page.click('.add');
    await page.waitForSelector('dialog');
    await type('First party', 'Aaa Filter');
    const listed = await page.$$eval('dialog select option', (l) => l.map((o) => o.text));
    check('the case form lists the courts', listed.includes('Saket Court') && listed.at(-1).startsWith('Add a new court'), listed.join());
    await (await field('Court (optional)')).select('Saket Court');
    await setIn('Date', until(3));
    await tap('Save', 'dialog');
    await sees('Case saved');
    await settle();
    check('the case and its court date have the court', (await page.$eval('.hero', (e) => e.innerText)).includes('Saket Court') && (await block('Court dates')).includes('Saket Court'));

    // Cases
    await page.goto(URL);
    const names = () => page.$$eval('.ledger strong', (l) => l.map((e) => e.innerText));
    const allCases = await names();
    check('filters are folded on a phone', !(await page.$eval('.filters', (e) => e.getClientRects().length)));
    await page.click('.filter');
    const choose = (label, value) => page.select(`main select[aria-label="${label}"]`, value);
    await choose('Court', 'Saket Court');
    check('cases by court', (await names()).join() === 'Aaa Filter' && (await body()).includes(`1 of ${allCases.length} cases`), (await names()).join());
    await shot('48-filters-phone');
    check('filters fit a phone', await fits());
    await choose('Court', '');
    await choose('Court date', '7');
    const week = await names();
    check('cases by coming date', week.includes('Aaa Filter') && week.length < allCases.length, week.join());
    await choose('Court date', 'range');
    const setRange = (n, day) => page.$$eval('.range input', (l, n, day) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(l[n], day); l[n].dispatchEvent(new Event('input', { bubbles: true })); }, n, day);
    await setRange(0, until(3)); await setRange(1, until(3));
    await page.waitForFunction(() => document.querySelectorAll('.ledger li').length === 1);
    check('cases between two dates', (await names()).join() === 'Aaa Filter');
    check('the date boxes fit a phone', await fits());
    await tap('Clear filters', 'main');
    check('filters clear', (await names()).length === allCases.length);
    await choose('Order', 'az');
    const az = await names();
    check('cases A to Z', az[0] === 'Aaa Filter' && az.join('|') === [...az].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })).join('|'), az.join('|'));
    await choose('Order', 'za');
    check('cases Z to A', (await names()).join('|') === [...az].reverse().join('|'));
    await choose('Order', '');
    await choose('Amount', 'cleared');
    check('cases that are cleared', (await names()).includes('Verma Family Settlement') && (await page.$$('.ledger .owed')).length === 0);

    // Overview and diary
    await page.goto(URL + '/?tab=overview');
    const sumAll = await total();
    await choose('Court', 'Commercial Court');
    check('overview by court', (await total()) !== sumAll && (await page.$eval('main', (e) => e.innerText)).includes('Mehta') && !(await page.$eval('main', (e) => e.innerText)).includes('Bansal'), `${sumAll} ${await total()}`);
    await page.goto(URL + '/?tab=diary');
    const marks = () => page.$$eval('.days i', (l) => l.reduce((a, e) => a + Number(e.innerText), 0));
    const marksAll = await marks();
    const paperRows = () => page.$$eval('.printout tbody tr:not(.empty-row)', (l) => l.map((e) => e.children[2].textContent));
    const paperAll = await paperRows();
    await choose('Order', 'za');
    check('diary and paper Z to A', paperAll.length > 1 && (await paperRows()).join('|') === [...paperAll].sort((a, b) => b.localeCompare(a)).join('|'), (await paperRows()).join('|'));
    await choose('Court', 'District Court, Room 4');
    check('diary and paper by court', (await paperRows()).join() === 'Sharma Property Dispute' && (await marks()) < marksAll, `${await paperRows()} ${await marks()} ${marksAll}`);
    await shot('49-diary-filter');
    const across = [];
    for (const width of [320, 390, 768, 1000, 1366, 1920]) for (const tab of ['cases', 'diary', 'overview', 'settings']) {
      await page.setViewport({ width, height: 800 });
      await page.goto(`${URL}/?tab=${tab}`);
      across.push(await fits());
    }
    check('filters and courts fit every width', across.every(Boolean), across.join());
    await page.setViewport({ width: 1366, height: 800 });
    await page.goto(URL);
    check('a laptop shows the filters at once', !!(await page.$eval('.filters', (e) => e.getClientRects().length)));
    await shot('50-filters-laptop');

    // Unused again after its only case is gone
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(URL);
    await tap('Aaa Filter', 'main');
    await tap('Delete', '.actions');
    await page.click('.confirm .button');
    await sees('Case deleted');
    await page.goto(URL + '/?tab=settings');
    await tap('Saket Court', 'main');
    await tap('Remove from the list', 'dialog');
    await sees('Court removed');
    check('an unused court can be removed', !(await block('Courts')).includes('Saket Court'));
  }

  // The list of purposes, in Settings, a new case and a saved one
  {
    const closed = () => page.waitForFunction(() => !document.querySelector('dialog'));
    const options = async (label) => (await field(label)).evaluate((e) => [...e.options].map((o) => o.text));
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(URL + '/?tab=settings');
    await sees('Purposes');
    check('the usual purposes are there from the start', (await block('Purposes')).includes('Evidence') && (await block('Purposes')).includes('Appearance'), await block('Purposes'));
    const addPurpose = async (name) => { await tap('Add purpose', 'main'); await type('Purpose name', name); await tap('Save', 'dialog'); await closed(); };
    await addPurpose('Charge Framing');
    await sees('Charge Framing');
    await addPurpose('charge framing');
    check('a purpose is added once', (await block('Purposes')).toLowerCase().split('charge framing').length === 2);
    await page.$$eval('.block h2', (l) => l.find((e) => e.innerText === 'Purposes').scrollIntoView());
    await shot('56-purposes');
    check('purposes fit the screen', await fits());

    await page.goto(URL);
    await page.click('.add');
    await type('First party', 'Aab Purpose');
    const offered = await options('Purpose (optional)');
    check('a new case offers the purposes', offered.includes('Charge Framing') && offered.at(-1).startsWith('Add a new purpose'), offered.join());
    await setIn('Date', until(-3));
    await page.waitForFunction(() => ![...document.querySelectorAll('dialog label > span')].some((e) => e.innerText === 'Purpose (optional)'));
    check('a past date asks for no purpose', true);
    await setIn('Date', until(41));
    await (await field('Purpose (optional)')).select('Charge Framing');
    await shot('57-new-case-purpose');
    check('new case with a purpose fits the screen', await fits());
    await tap('Save', 'dialog');
    await sees('Case saved');
    check('the purpose goes in the diary with the date', (await block('Court dates')).includes('Charge Framing') && (await block('Court dates')).includes('In 41 days'), await block('Court dates'));

    // Edited: another purpose, a new one typed in
    await closed();
    await tap('Edit case', 'main');
    check('the case form shows its purpose', (await (await field('Purpose (optional)')).evaluate((e) => e.value)) === 'Charge Framing' && await sees('For the court date '));
    await (await field('Purpose (optional)')).select('+');
    await type('Purpose (optional)', 'Bail Hearing');
    await tap('Save', 'dialog');
    await closed();
    const changed = await block('Court dates');
    check('a saved case gets a purpose by editing it', changed.includes('Bail Hearing') && !changed.includes('Charge Framing') && changed.split('In 41 days').length === 2, changed);

    // The date moves, and its purpose with it
    await tap('Edit case', 'main');
    await setIn('Date', until(43));
    await (await field('Purpose (optional)')).select('Evidence');
    await tap('Save', 'dialog');
    await closed();
    const moved = await block('Court dates');
    check('a new date and purpose are saved together', moved.includes('Evidence') && moved.includes('In 43 days') && !moved.includes('In 41 days'), moved);

    // In court today
    await page.goto(URL);
    await page.click('.add');
    await type('First party', 'Aac Today');
    await (await field('Purpose (optional)')).select('Reply');
    await tap('Save', 'dialog');
    await sees('Case saved');
    check('a purpose for today puts today in the diary', (await block('Court dates')).includes('Reply'), await block('Court dates'));

    // Important purposes, and a day that fills up
    {
      const D = until(75);
      const badge = () => page.$eval('.days [aria-pressed="true"]', (e) => [e.getAttribute('aria-label'), e.querySelector('i')?.className ?? '', e.querySelector('i') && getComputedStyle(e.querySelector('i')).backgroundColor].join('|'));
      const toDay = async () => {
        await page.goto(URL + '/?tab=diary');
        const label = `${Number(D.slice(8))} ${new Date(D + 'T00:00Z').toLocaleString('en', { month: 'short', timeZone: 'UTC' })} ${D.slice(0, 4)},`;
        for (let i = 0; i < 5; i++) {
          if (await page.$$eval('.days button', (l, label) => { const b = l.find((x) => x.getAttribute('aria-label').includes(label)); b?.click(); return !!b; }, label)) break;
          await page.click('[aria-label="Next month"]');
        }
        await page.waitForSelector('.days [aria-pressed="true"]');
      };
      const start = async (name, purpose) => {
        await page.goto(URL);
        await page.click('.add');
        await type('First party', name);
        await setIn('Date', D);
        await (await field('Purpose (optional)')).select(purpose);
        await tap('Save', 'dialog');
      };
      await page.goto(URL + '/?tab=settings');
      for (const p of ['Evidence', 'Arguments']) {
        await (await page.waitForSelector(`[aria-label="${p} is important"]`)).evaluate((e) => e.click());
        await page.waitForSelector(`[aria-label="${p} is important"][aria-pressed="true"]`);
      }
      await page.$$eval('.block h2', (l) => l.find((e) => e.innerText === 'Purposes').scrollIntoView({ block: 'center' }));
      await shot('58-stars');
      check('stars fit the screen', await fits());
      for (const [name, p] of [['Full A', 'Evidence'], ['Full B', 'Arguments'], ['Full C', 'Evidence'], ['Full Plain', 'Order']]) { await start(name, p); await sees('Case saved'); }
      await toDay();
      check('three important cases leave the day as it is', !(await badge()).includes('nearly') && !(await page.$('.load')) && (await body()).includes('★ Evidence'), await badge());
      await start('Full D', 'Arguments');
      check('the fourth is saved without a question', await sees('Case saved'));
      await toDay();
      check('four important cases turn the day orange', (await badge()).includes('4 important, nearly full|nearly|rgb(245, 158, 11)') && await sees('Nearly full.'), await badge());
      await shot('59-orange');
      await start('Full E', 'Evidence');
      check('the fifth is asked about first', await sees('Your diary is full') && await sees('already has 4 important cases') && await sees('Do you really want to add this one?'));
      await shot('60-full');
      await tap('Cancel', '.confirm');
      await page.waitForFunction(() => !document.querySelector('.confirm') && document.querySelector('dialog.sheet .strong')?.innerText === 'Save');
      check('Cancel goes back to the form with nothing lost', (await (await field('First party')).evaluate((e) => e.value)) === 'Full E' && !(await body()).includes('Case saved'));
      await tap('Save', 'dialog.sheet header');
      await tap('Add anyway', '.confirm');
      check('Add anyway saves it', await sees('Case saved'));
      await toDay();
      check('five important cases turn the day red', (await badge()).includes('5 important, full|full|rgb(217, 45, 32)') && await sees('The diary is full.'), await badge());
      await shot('61-red');
      check('a full day fits the screen', await fits());
      // Any case on a red day, here from the diary's own form and by moving a date
      await page.click('.add');
      await page.waitForSelector('dialog');
      await (await field('Case')).select(await page.$$eval('dialog option', (l) => l.find((o) => o.text.includes('Bansal')).value));
      await setIn('Court date', D);
      await tap('Save', 'dialog');
      check('a red day asks for every new case', await sees('already has 5 important cases'));
      await tap('Cancel', '.confirm');
      await tap('Cancel', 'dialog.sheet');
      await page.waitForFunction(() => !document.querySelector('dialog'));
      const plainBox = '[aria-label="Purpose: Full Plain"]';
      await page.select(plainBox, 'Evidence');
      check('making a case important on a full day asks too', await sees('Your diary is full'));
      await tap('Cancel', '.confirm');
      await page.waitForFunction((q) => !document.querySelector('.confirm') && document.querySelector(q).value === 'Order', {}, plainBox);
      check('Cancel leaves the purpose as it was', !(await page.$$eval('.toast', (l) => l.map((e) => e.innerText).join())).includes('Saved'));
      for (const name of ['Full A', 'Full B', 'Full C', 'Full Plain', 'Full D', 'Full E']) {
        await page.goto(URL);
        await tap(name, 'main');
        await sees('Court dates');
        await tap('Delete', '.actions');
        await page.click('.confirm .button');
        await sees('Case deleted');
      }
      await page.goto(URL + '/?tab=settings');
      for (const p of ['Evidence', 'Arguments']) {
        await (await page.waitForSelector(`[aria-label="${p} is important"]`)).evaluate((e) => e.click());
        await page.waitForSelector(`[aria-label="${p} is important"][aria-pressed="false"]`);
      }
    }

    // Renamed and removed
    await page.goto(URL + '/?tab=settings');
    check('a purpose typed in a case joins the list', (await block('Purposes')).includes('Bail Hearing'));
    await tap('Bail Hearing', 'main');
    await setIn('Purpose name', 'evidence');
    await tap('Save', 'dialog');
    check('two purposes cannot get the same name', await sees('This purpose is already in the list.'));
    await tap('Remove from the list', 'dialog');
    await sees('Purpose removed');
    check('a purpose can be removed', !(await block('Purposes')).includes('Bail Hearing'));
    await tap('Reply', 'main');
    await setIn('Purpose name', 'Written Reply');
    await tap('Save', 'dialog');
    await closed();
    await page.goto(URL);
    await tap('Aac Today', 'main');
    await sees('Court dates');
    check('a renamed purpose changes in the cases too', (await block('Court dates')).includes('Written Reply'));
    for (const name of ['Aac Today', 'Aab Purpose']) {
      await page.goto(URL);
      await tap(name, 'main');
      await sees('Court dates');
      await tap('Delete', '.actions');
      await page.click('.confirm .button');
      await sees('Case deleted');
    }
  }

  // Two parties, joined as one name
  {
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(URL);
    await page.click('.add');
    await page.waitForSelector('dialog');
    await type('First party', 'Ram Lal');
    await page.keyboard.press('Enter');
    check('Enter goes on to the second party', await page.evaluate(() => !!document.querySelector('dialog') && document.activeElement === document.querySelectorAll('.parties input')[1]));
    await page.keyboard.type('Shyam Lal');
    await shot('46-parties');
    await tap('Save', 'dialog');
    await sees('Case saved');
    const title = () => page.$eval('.hero h1', (e) => e.innerText);
    check('two parties make one name', (await title()) === 'Ram Lal V/S Shyam Lal', await title());
    await tap('Edit', 'header');
    await page.waitForSelector('dialog');
    const both = await page.$$eval('.parties input', (l) => l.map((e) => e.value));
    check('editing shows both parties apart', both.join('|') === 'Ram Lal|Shyam Lal', both.join('|'));
    await setIn('Second party', '');
    await setIn('First party', 'State versus Mohan');
    await tap('Save', 'dialog');
    await page.waitForFunction(() => !document.querySelector('dialog'));
    await tap('Edit', 'header');
    await page.waitForSelector('dialog');
    const split = await page.$$eval('.parties input', (l) => l.map((e) => e.value));
    await setIn('Client name', 'Mohan').catch(() => {});
    await tap('Save', 'dialog');
    await page.waitForFunction(() => !document.querySelector('dialog'));
    check('an older name is split, and kept as written', split.join('|') === 'State|Mohan' && (await title()) === 'State versus Mohan', `${split} ${await title()}`);
  }

  // Up to three mobile numbers. The first is the one on paper.
  {
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(URL);
  await tap('Sharma Property Dispute', 'main');
  await tap('Edit', 'header');
  await page.waitForSelector('dialog');
  await page.$eval('dialog details', (e) => { e.open = true; });
  await setIn('Second mobile (optional)', '12345');
  await tap('Save', 'dialog');
  check('a wrong second mobile is refused', await sees('Check the second mobile number.'));
  await setIn('Client mobile', '');
  await setIn('Second mobile (optional)', '94657 12345');
  await setIn('Name for no. 1', 'Nobody');
  await tap('Save', 'dialog');
  check('a name without a number is asked about', await sees('Enter the mobile number of Nobody, or clear the name.'));
  await setIn('Name for no. 1', '');
  await setIn('Name for no. 2', 'Ramesh');
  await setIn('Third mobile (optional)', '+91 94657 12346');
  await setIn('Name for no. 3', 'Sunita Devi, his sister');
  await (await field('Name for no. 1')).evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await shot('43-mobile-names');
  await tap('Save', 'dialog');
  await sees('Case saved');
  await tap('Edit', 'header');
  await page.waitForSelector('dialog');
  const kept = await Promise.all(['Client mobile', 'Second mobile (optional)', 'Third mobile (optional)'].map(async (l) => (await field(l)).evaluate((e) => e.value)));
  check('an empty first mobile is filled from the next', kept.join() === '94657 12345,94657 12346,', kept.join());
  const names = await Promise.all([1, 2, 3].map(async (n) => (await field(`Name for no. ${n}`)).evaluate((e) => e.value)));
  check('each name moves up with its number', names.join('|') === 'Ramesh|Sunita Devi, his sister|', names.join('|'));
  await setIn('Third mobile (optional)', '9465712347');
  await tap('Save', 'dialog');
  await sees('94657 12347');
  await page.waitForFunction(() => !document.querySelector('dialog'));
  const calls = await page.$$eval('a[href^="tel:"]', (l) => l.map((a) => a.getAttribute('href')));
  const chats = await page.$$eval('a[href^="https://wa.me/9194657"]', (l) => l.map((a) => a.getAttribute('href')));
  check('each of three mobiles has Call and Chat', calls.join() === 'tel:+919465712345,tel:+919465712346,tel:+919465712347' && ['5', '6', '7'].every((n) => chats.includes(`https://wa.me/91946571234${n}`)), `${calls} ${chats}`);
  check('the name stands in brackets after its number', (await page.$$eval('.row-chips .number', (l) => l.map((e) => e.textContent))).join('|') === '94657 12345 (Ramesh)|94657 12346 (Sunita Devi, his sister)|94657 12347');
  check('the names are in the Excel file', await page.evaluate(async () => (await (await fetch('/api/export')).text()).includes('94657 12345 (Ramesh)')));
  await page.$eval('a[href^="tel:"]', (e) => e.scrollIntoView({ block: 'center' }));
  await shot('43-mobiles');
  const roomy = [];
  for (const width of [320, 390, 1000, 1366]) { await page.setViewport({ width, height: 800 }); roomy.push(await fits()); }
  check('three mobiles fit every width', roomy.every(Boolean), roomy.join());
  await page.goto(URL);
  await page.type('.search input', '9465712347');
  await page.waitForFunction(() => document.querySelectorAll('.ledger li').length === 1);
  check('search finds the third mobile', (await body()).includes('Sharma Property Dispute'));
  await page.$eval('.search input', (e) => e.select());
  await page.type('.search input', 'sunita devi');
  await page.waitForFunction(() => document.querySelectorAll('.ledger li').length === 1);
  check('and a name of a number', (await body()).includes('Sharma Property Dispute'));
  }

  // The day as on paper, every box changed in place, and the paper itself
  {
  const phoneSize = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  await page.setViewport(phoneSize);
  const pickDay = async (day) => {
    await page.goto(URL + '/?tab=diary');
    const label = `${Number(day.slice(8))} ${new Date(day + 'T00:00Z').toLocaleString('en', { month: 'short', timeZone: 'UTC' })} ${day.slice(0, 4)},`;
    for (let i = 0; i < 3; i++) {
      if (await page.$$eval('.days button', (l, label) => { const b = l.find((x) => x.getAttribute('aria-label').includes(label)); b?.click(); return !!b; }, label)) return;
      await page.click('[aria-label="Next month"]');
    }
  };
  const box = (what, name) => `.day-sheet :is(input, select)[aria-label="${what}: ${name}"]`;
  const valueOf = (q) => page.$eval(q, (e) => e.value);
  const setDate = (q, day) => page.$eval(q, (e, day) => { e.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, day); e.dispatchEvent(new Event('input', { bubbles: true })); }, day);
  const saved = async () => { const ok = await page.waitForFunction(() => document.querySelector('.toast')?.innerText.includes('Saved') && !document.querySelector('[aria-busy="true"]')).then(() => true, () => false); await page.waitForFunction(() => !document.querySelector('.toast')?.innerText.trim()); return ok; };
  await page.goto(URL + '/?tab=diary');
  const open1 = await page.$$eval('.day-sheet .c-next input', (l) => l.map((e) => e.getAttribute('aria-label').replace('Next date: ', '')));
  await page.$eval('.day-sheet', (e) => e.scrollIntoView({ block: 'start' }));
  await page.evaluate(() => scrollBy(0, -180));
  await shot('40-sheet-phone');
  const small = [];
  for (const width of [320, 390, 768, 1000, 1366, 1920]) {
    await page.setViewport({ width, height: 800 });
    small.push(await fits() && await page.$$eval('.day-sheet li', (l) => l.every((li) => [...li.querySelectorAll('.cell :is(input, select, button)')].every((e) => { const a = e.getBoundingClientRect(), b = li.getBoundingClientRect(); return a.width >= 80 && a.height >= 43 && a.right <= b.right + 1 && a.left >= b.left - 1; }))));
  }
  check('the boxes of the day fit every width', open1.length > 1 && small.every(Boolean), `${open1} ${small}`);
  await page.setViewport({ width: 1366, height: 800 });
  check('the screen has the columns of the paper', (await page.$$eval('.sheet-head span', (l) => l.map((e) => e.innerText).join())) === 'Next date,Court,Party Name,Purpose,Last date,Contact no.'
    && await page.$eval('.day-sheet li', (li) => { const x = ['next', 'court', 'party', 'purpose', 'last', 'contact'].map((c) => li.querySelector('.c-' + c).getBoundingClientRect()); return x.every((r, i) => Math.abs(r.top - x[0].top) < 1 && (!i || r.left >= x[i - 1].right - 1)); }));
  await page.$eval('.day-sheet', (e) => e.scrollIntoView({ block: 'center' }));
  await shot('41-sheet-laptop');

  // The next date opens a line for its purpose
  const nextForm = (name) => `.day-sheet .next-form[aria-label="Next date: ${name}"]`;
  await setDate(box('Next date', open1[0]), '2020-01-01');
  await page.waitForSelector(nextForm(open1[0]) + ' .button');
  await page.click(nextForm(open1[0]) + ' .button');
  check('an earlier next date is refused in the list', await sees('must be after this one'));
  await setDate(box('Next date', open1[0]), until(20));
  await page.select(nextForm(open1[0]) + ' select', '+');
  await (await page.waitForSelector(nextForm(open1[0]) + ' .field input')).type('Final hearing');
  await shot('41b-next-line');
  await page.keyboard.press('Enter');
  check('Enter saves the next date and purpose', await sees('Next date ') && (await valueOf(box('Next date', open1[0]))) === until(20));
  check('the cursor moves on to the next case', await page.evaluate(() => document.activeElement?.type === 'date' && !!document.activeElement.closest('.day-sheet')));
  await setDate(box('Next date', open1[1]), until(25));
  await page.click(nextForm(open1[1]) + ' .button');
  await page.waitForFunction((q) => !document.querySelector(q + ' .button'), {}, nextForm(open1[1]));
  await setDate(box('Next date', open1[1]), until(21));
  await page.select(nextForm(open1[1]) + ' select', 'Order');
  await page.click(nextForm(open1[1]) + ' .button');
  await page.waitForFunction((q) => !document.querySelector(q + ' .button'), {}, nextForm(open1[1]));
  await page.reload();
  check('a next date can be changed and stays', (await valueOf(box('Next date', open1[0]))) === until(20) && (await valueOf(box('Next date', open1[1]))) === until(21));
  await pickDay(until(25));
  check('the changed next date left its first day', !(await page.$(box('Court', open1[1]))));
  await pickDay(until(21));
  await page.waitForSelector(box('Purpose', open1[1]));
  check('it stands on the new day with its purpose', (await valueOf(box('Purpose', open1[1]))) === 'Order');

  // A coming day: court and purpose save on choice, the contact number on Enter
  const S1 = 'Sharma Property Dispute';
  await pickDay(until(20));
  await page.waitForSelector(box('Court', S1));
  check('a coming case shows what is known', (await valueOf(box('Court', S1))) === 'District Court, Room 4' && (await valueOf(box('Purpose', S1))) === 'Final hearing' && (await valueOf(box('Contact no.', S1))) === '94657 12345'
    && (await page.$eval('.day-sheet .c-last', (e) => e.innerText)).includes(`${until(0).slice(8)}/${until(0).slice(5, 7)}`));
  await page.select(box('Court', S1), '+');
  await (await page.waitForSelector(`.day-sheet input[aria-label="Court: ${S1}"]`)).type('MJM');
  await page.keyboard.press('Enter');
  check('a new court typed in the table is saved', await saved());
  await page.select(box('Purpose', S1), 'Order');
  await page.select(box('Court', S1), 'Commercial Court');
  await saved();
  await page.reload();
  await pickDay(until(20));
  await page.waitForSelector(box('Court', S1));
  check('two quick changes in one row are both kept', (await valueOf(box('Court', S1))) === 'Commercial Court' && (await valueOf(box('Purpose', S1))) === 'Order');
  await page.select(box('Court', S1), 'MJM');
  await saved();
  const contact = async (text) => { await page.$eval(box('Contact no.', S1), (e) => { e.focus(); e.select(); }); await page.keyboard.type(text); await page.keyboard.press('Enter'); };
  await contact('123');
  check('a wrong number is refused and kept to correct', await sees('It needs 10 digits') && (await valueOf(box('Contact no.', S1))) === '123');
  await contact('9465712399');
  check('a contact number is saved in the table', await saved() && (await valueOf(box('Contact no.', S1))) === '94657 12399');
  await contact('9465712345');
  await saved();
  const last = await page.$$eval('.printout tbody tr', (l) => l.map((e) => [...e.children].map((d) => d.textContent)).find((x) => x[2].startsWith('Sharma')));
  check('paper follows the table', last.join('|') === `|MJM|${last[2]}|Order|${until(0).slice(8)}/${until(0).slice(5, 7)}`, last.join('|'));
  await page.click(`[aria-label="Change date: ${S1}"]`);
  const moveForm = `.next-form[aria-label="Court date: ${S1}"]`;
  await page.waitForSelector(moveForm);
  await setDate(moveForm + ' input', until(22));
  await page.click(moveForm + ' .button');
  check('a coming date can be moved', await sees('Moved to '));
  await pickDay(until(22));
  await page.waitForSelector(box('Court', S1));
  check('it stands on its new day', (await valueOf(box('Court', S1))) === 'MJM' && (await valueOf(box('Purpose', S1))) === 'Order');
  await setDate(box('Next date', S1), until(40));
  await page.click(nextForm(S1) + ' .button');
  await page.waitForFunction((q) => !document.querySelector(q + ' .button'), {}, nextForm(S1));
  check('a coming case can already get its next date', (await valueOf(box('Next date', S1))) === until(40) && !!(await page.$(`[aria-label="Change date: ${S1}"]`)));

  // Paper
  await page.goto(URL + '/?tab=diary');
  await page.waitForSelector('.printout header p');
  await page.evaluate(() => { window.print = () => { window.printed = document.title; }; });
  await tap('Print', 'main');
  check('Print opens with the day as its name', (await page.evaluate(() => window.printed))?.startsWith('Case Diary '));
  const dm = (day) => `${day.slice(8)}/${day.slice(5, 7)}`;
  const onPaper = async () => {
    await page.emulateMediaType('print');
    await page.setViewport({ width: 816, height: 1344 }); // Legal
    const paper = await page.evaluate(() => {
      const mm = (n) => n * 25.4 / 96, r = (e) => e.getBoundingClientRect();
      const rows = [...document.querySelectorAll('.printout tbody tr')], h1 = r(document.querySelector('.paper h1')), p = r(document.querySelector('.paper header p'));
      return {
        heads: [...document.querySelectorAll('.printout thead tr > *')].slice(0, 6).map((e) => [e.innerText.trim(), getComputedStyle(e).textAlign, e.scrollWidth <= e.clientWidth + 1].join(' ')).join(),
        rows: rows.length, filled: rows.filter((e) => !e.matches('.empty-row')).length,
        dates: rows.flatMap((e) => [e.children[0].innerText, e.children[4].innerText]),
        sides: [...new Set(rows.filter((e) => !e.matches('.empty-row')).map((e) => [...e.children].map((d) => getComputedStyle(d).textAlign).join()))].join('|'),
        cut: rows.some((e) => [...e.children].some((d) => d.scrollWidth > d.clientWidth + 1)), tallest: mm(Math.max(...rows.map((e) => r(e).height))),
        height: mm(r(document.querySelector('.paper')).height), text: document.querySelector('.printout').innerText,
        title: document.querySelector('.paper h1').innerText, hindi: document.querySelector('.paper header p').innerText,
        middle: Math.abs((h1.left + h1.right) / 2 - innerWidth / 2), right: p.left >= h1.right && p.right <= innerWidth, top: mm(Math.max(h1.bottom, p.bottom)),
        alone: ['.topbar', '.tabbar', '.hero', '.diary'].every((q) => !document.querySelector(q)?.getClientRects().length),
        ink: getComputedStyle(document.querySelector('.printout td')).color, page: getComputedStyle(document.body).backgroundColor,
      };
    });
    const pdf = Buffer.from(await page.pdf({ preferCSSPageSize: true, displayHeaderFooter: false }));
    const boxes = [...new Set(pdf.toString('latin1').match(/\/MediaBox\s*\[[^\]]+\]/g))].join();
    paper.pages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
    paper.boxes = boxes;
    await page.emulateMediaType();
    await page.setViewport({ width: 1366, height: 800 });
    return [paper, pdf];
  };
  const [paper, pdf] = await onPaper();
  if (process.env.SHOTS) writeFileSync(process.env.SHOTS + '/diary.pdf', pdf);
  check('paper has five headings and no contact number, each centred on one line', paper.heads === ['Next date', 'Court', 'Party Name', 'Purpose', 'Last date'].map((h) => h + ' center true').join(), paper.heads);
  check('paper has 45 rows on one Legal page, empty after the cases', paper.rows === 45 && paper.filled >= 2 && paper.filled < 10 && paper.pages === 1 && /612 1008/.test(paper.boxes) && paper.height < 345 && paper.alone, JSON.stringify([paper.rows, paper.filled, paper.pages, paper.boxes, paper.height, paper.alone]));
  check('paper dates are DD/MM and everything fits', paper.dates.every((d) => /^(\d\d\/\d\d)?$/.test(d)) && paper.dates.includes(dm(until(22))) && paper.dates.includes(dm(until(21))) && !/94657/.test(paper.text) && !paper.cut, JSON.stringify([paper.dates, paper.cut]));
  check('date and Hindu date stand in one line at the top edge', /^(Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day, \d{1,2} [A-Z][a-z]+ \d{4}$/.test(paper.title) && /(Krishna|Shukla) \w+, Vikram Samvat 20\d\d/.test(paper.hindi) && /[\u0900-\u097f]/.test(paper.hindi) && paper.middle < 3 && paper.right && paper.top < 15 && !/Case Diary|Ankur Garg/.test(paper.text), JSON.stringify([paper.title, paper.hindi, paper.middle, paper.right, paper.top]));
  check('print columns are centred, only the purpose starts at the left', paper.sides === 'center,center,center,left,center', paper.sides);
  check('paper is black on white, also in dark mode', paper.ink === 'rgb(0, 0, 0)' && paper.page === 'rgb(255, 255, 255)', `${paper.ink} ${paper.page}`);

  // A long purpose, and A4
  const longer = 'Arguments on the application under Order 39 Rules 1 and 2 CPC and reply of the defendant to it, with documents';
  const S2 = open1.find((n) => n !== S1);
  const was = await valueOf(box('Purpose', S2));
  await page.select(box('Purpose', S2), '+');
  await (await page.waitForSelector(`.day-sheet input[aria-label="Purpose: ${S2}"]`)).type(longer);
  await page.keyboard.press('Enter');
  await saved();
  const [wide, widePdf] = await onPaper();
  if (process.env.SHOTS) writeFileSync(process.env.SHOTS + '/diary-long.pdf', widePdf);
  check('a long purpose is smaller, on two lines at most, and the page stays one', wide.text.includes(longer) && wide.tallest < 7.6 && !wide.cut && wide.pages === 1, JSON.stringify([wide.tallest, wide.cut, wide.pages]));
  await page.select('[aria-label="Paper size"]', 'a4');
  await page.reload();
  await page.waitForSelector('.printout header p');
  await page.waitForFunction(() => document.querySelector('[aria-label="Paper size"]').value === 'a4');
  const [a4, a4Pdf] = await onPaper();
  if (process.env.SHOTS) writeFileSync(process.env.SHOTS + '/diary-a4.pdf', a4Pdf);
  check('45 rows fit one A4 page too, and the size is remembered', a4.rows === 45 && a4.pages === 1 && /59[45]\S* 84[12]/.test(a4.boxes) && a4.height < 293, JSON.stringify([a4.pages, a4.boxes, a4.height]));
  await page.select('[aria-label="Paper size"]', 'legal');
  await page.select(box('Purpose', S2), was);
  await saved();
  await page.setViewport(phoneSize);
  }

  // Lock, then guess
  await page.goto(URL + '/?tab=settings');
  check('Log out is last in Settings', (await page.$$eval('main .settings button', (l) => l.at(-1).textContent)) === 'Log out');
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.evaluate(() => scrollTo(0, 1e5));
  await shot('34-logout');
  await tap('Log out');
  await page.waitForSelector('#pin');
  await page.goto(URL);
  check('lock signs out', page.url().endsWith('/login'));
  // A browser that saved the PIN fills it in on its own. That must not undo the log out.
  await page.waitForSelector('#pin');
  await page.$eval('#pin', (e) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '735102'); e.dispatchEvent(new Event('input', { bubbles: true })); });
  await new Promise((r) => setTimeout(r, 1500));
  // Five digits already there when the page becomes ready, then the last one typed
  const quick = await (await browser.createBrowserContext()).newPage();
  await quick.goto(URL);
  await quick.waitForSelector('#pin');
  await pause(500);
  await quick.$eval('#pin', (e) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '73510'); e.setSelectionRange(5, 5); });
  await quick.type('#pin', '2');
  check('typing that began before the page was ready still logs in', await quick.waitForSelector('.tabbar', { timeout: 8000 }).then(() => true, () => false));
  await quick.close();
  check('a PIN filled in by the browser does not log in by itself', page.url().endsWith('/login') && !!(await page.$('#pin')));
  await shot('38-filled');
  await page.click('.login button');
  await page.waitForSelector('.tabbar');
  check('Open logs in with the filled PIN', true);
  {
    // A thousand cases by his name
    const before = court.searches.length, readBefore = court.reads.length;
    court.results = Array.from({ length: 1000 }, (_, i) => ({ cnr: `RJJP03${String(i).padStart(6, '0')}2026`, caseType: 'CS', caseStatus: 'PENDING', registrationNumber: `${i + 1}/2026`,
      petitioners: [`BULK ${i}`], respondents: ['STATE'], nextHearingDate: until(60 + (i % 90)), courtCode: i % 2 ? 'RJJP01' : 'RJJP02' }));
    await page.goto(URL + '/?tab=settings');
    await tap('Bring in all your cases', 'main');
    await tap('Find my cases', 'dialog');
    check('one search says how many cases he has', await sees('1,000 cases found.') && court.searches.length === before + 1 && await sees('Get the other 900 (about ₹6)'));
    await tap('Get the other 900', 'dialog');
    check('a thousand cases take ten searches', await sees('New: 1000 of 1000 chosen') && court.searches.length === before + 10 && court.reads.length === readBefore, String(court.searches.length - before));
    await page.select('.import-list select', 'RJJP02');
    await tap('Untick all', 'dialog');
    check('one court can be unticked at once', await sees('New: 500 of 1000 chosen'));
    await tap('Tick all', 'dialog');
    await page.$eval('dialog .import-list', (e) => e.scrollIntoView({ block: 'center' }) || e.querySelector('h3').scrollIntoView({ block: 'center' }));
    await shot('54-bulk');
    check('bulk import fits the screen', await fits());
    const began = Date.now();
    await tap('Import', 'dialog header .strong');
    await page.waitForFunction(() => document.body.innerText.includes('1,000 cases added'), { timeout: 60000 });
    console.log(`      1,000 cases saved in ${((Date.now() - began) / 1000).toFixed(1)} s`);
    let at = Date.now();
    await page.goto(URL);
    await sees('Bulk 999');
    const serials = await page.$$eval('.ledger .serial', (l) => l.map((e) => Number(e.lastChild.textContent)));
    check('serial numbers run from 1 without gaps, though cases were deleted', serials.length > 1000 && serials.every((n, i) => n === serials.length - i), serials.slice(-12).join());
    console.log(`      list of 1,000 cases opened in ${Date.now() - at} ms`);
    at = Date.now();
    await page.type('input[type=search]', 'Bulk 777');
    await page.waitForFunction(() => !document.body.innerText.includes('Bulk 999'));
    check('the app stays quick with a thousand cases', Date.now() - at < 4000 && await sees('Bulk 777'), `${Date.now() - at} ms`);
    await shot('55-thousand');
    await page.goto(URL + '/?tab=diary');
    check('the diary opens with a thousand cases', await sees('in court') && await fits());
  }
  await page.goto(URL + '/?tab=settings');
  await tap('Log out');
  await page.waitForSelector('#pin');
  await page.goto(URL);
  for (let i = 0; i < 5; i++) {
    await page.waitForSelector('#pin');
    await page.type('#pin', '00000' + i);
    await page.waitForFunction(() => document.querySelector('#pin-message').textContent !== 'Opening…' && document.querySelector('#pin').value === '');
    if (i) continue;
    // A staff login in between must not clear the count.
    await page.type('#pin', '246813');
    await page.waitForSelector('.tabbar');
    await page.goto(URL + '/?tab=settings');
    await tap('Log out');
  }
  await page.type('#pin', '735102');
  check('guessing locks the PIN screen', await sees('Too many tries'));

  const real = errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|status of 415/.test(e));
  check('no browser errors', !real.length, real.join(' | '));
  check('no server errors', !/⨯|Error:/.test(log), log.slice(-800));
} catch (e) {
  failed++;
  console.log('STOPPED', e.message, '\n', log.slice(-800));
  if (process.env.SHOTS && browser) await (await browser.pages()).at(-1).screenshot({ path: process.env.SHOTS + '/stopped.png' });
} finally {
  await browser?.close();
  server.kill();
  pushServer.close();
  courtServer.close();
}
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
