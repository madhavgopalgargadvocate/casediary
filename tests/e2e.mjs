// Drives the built app in Chrome at iPhone size, on a throwaway local database.
// Run `npm run build` first. Set SHOTS to a folder to keep screenshots.
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { existsSync, rmSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const PORT = 3199;
const URL = `http://localhost:${PORT}`;
const chrome = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((p) => p && existsSync(p));

rmSync('.data-test', { recursive: true, force: true });
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', PORT], {
  env: {
    ...process.env, DATABASE_URL: '', LOCAL_DB_DIR: './.data-test', DEMO_DATA: '1',
    APP_PIN: '482915', SESSION_SECRET: 'x'.repeat(40), OWNER_NAME: 'Test Owner',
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

  // Locked
  const locked = await fetch(URL + '/api/export', { redirect: 'manual' });
  check('export is locked without PIN', locked.status === 302 && locked.headers.get('location').endsWith('/login'));
  await page.goto(URL);
  check('app opens on the PIN screen', page.url().endsWith('/login') && !(await body()).includes('Sharma'));
  await shot('1-pin');
  await page.type('#pin', '111111');
  check('wrong PIN refused', await sees('That PIN is not right'));
  await page.type('#pin', '482915');
  check('right PIN opens cases', await sees('Gupta Builders Agreement'));
  await shot('2-cases');
  check('cases fit the screen', await fits());

  // Add a case
  await page.click('.add');
  await tap('Save', 'dialog');
  check('empty name refused', await sees('Enter the case name.'));
  await type('Case name', 'Test & Sons <b>');
  await type('Total amount', '1250000');
  check('commas while typing', (await (await field('Total amount')).evaluate((e) => e.value)) === '12,50,000');
  check('amount in words', await sees('= 12.5 lakh'));
  await type('Description (optional)', '=1+1 note');
  await shot('3-new-case');
  await page.$eval('dialog form', (f) => { f.requestSubmit(); f.requestSubmit(); });
  check('case saved and opened', (await sees('Case saved')) && (await sees('No payment yet.')));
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

  await tap('UPI');
  await type('Amount received', '100000.50');
  await tap('Save', 'dialog');
  await sees('₹11,49,999.50');
  check('edit payment, with paise', (await total()) === '₹11,49,999.50', await total());
  await tap('UPI');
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
  const oldMac = createHmac('sha256', `${'x'.repeat(40)}:482915`).update(`calendar:${id}:${old}`).digest('hex');
  const goodMac = createHmac('sha256', `${'x'.repeat(40)}:482915`).update(`calendar:${id}:${end}`).digest('hex');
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
  check('export has promised dates', csv.includes(`"${until(1)}"`) && lines.every((l) => l.length === 11));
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
  await tap('Evidence', 'dialog');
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
  await tap('Order', 'dialog');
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
  await other.type('#pin', '735102');
  check('new PIN works', await other.waitForSelector('.tabbar').then(() => true));
  await tap('Sign out other devices', 'main');
  await page.$eval('.confirm .button', (e) => e.click());
  await sees('Other devices are signed out');
  await other.goto(URL);
  await page.reload();
  check('sign out others keeps this device', other.url().endsWith('/login') && !page.url().endsWith('/login'));
  await page.goto(URL);

  // Small iPhone, crore amounts, dark mode
  await page.click('.add');
  await type('Case name', 'Very Long Name Infrastructure Development Corporation Limited');
  await type('Total amount', '999999999999');
  await tap('Save', 'dialog');
  await sees('Case saved');
  await page.setViewport({ width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const smallDetail = await fits();
  await page.goto(URL);
  const smallList = await fits();
  await shot('9-small');
  await page.goto(URL + '/?tab=overview');
  await shot('9-small-overview');
  const small = [smallDetail, smallList, await fits()];
  await page.goto(URL + '/?tab=diary');
  small.push(await fits());
  await shot('20-small-diary');
  await page.goto(URL + '/?tab=settings');
  small.push(await fits());
  check('every screen fits a small iPhone', small.every(Boolean), small.join());
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await page.goto(URL);
  await shot('10-dark');
  await page.setViewport({ width: 1200, height: 800 });
  await shot('11-desktop');

  // Lock, then guess
  await page.goto(URL + '/?tab=settings');
  await tap('Lock the app');
  await page.waitForSelector('#pin');
  await page.goto(URL);
  check('lock signs out', page.url().endsWith('/login'));
  for (let i = 0; i < 5; i++) {
    await page.waitForSelector('#pin');
    await page.type('#pin', '00000' + i);
    await page.waitForFunction(() => document.querySelector('#pin-message').textContent !== 'Opening…' && document.querySelector('#pin').value === '');
  }
  await page.type('#pin', '735102');
  check('guessing locks the PIN screen', await sees('Too many tries'));

  const real = errors.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e));
  check('no browser errors', !real.length, real.join(' | '));
  check('no server errors', !/⨯|Error:/.test(log), log.slice(-800));
} catch (e) {
  failed++;
  console.log('STOPPED', e.message, '\n', log.slice(-800));
  if (process.env.SHOTS && browser) await (await browser.pages()).at(-1).screenshot({ path: process.env.SHOTS + '/stopped.png' });
} finally {
  await browser?.close();
  server.kill();
}
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
