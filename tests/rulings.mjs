// Rulings, voice, languages and colours, in Chrome at iPhone size on a throwaway local database.
// Run `npm run build` first. Set SHOTS to a folder to keep screenshots.
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import puppeteer from 'puppeteer-core';
import { answers, inText } from '../lib/find.ts';
import { hindi } from '../lib/hindi.ts';
import { inHindi, setSpellings } from '../lib/names.ts';
import { krutiToUnicode } from '../lib/kruti.ts';
import { copyText, Library, pack, read } from '../lib/rulings.ts';
import { courtPages } from '../lib/paper.ts';
import { nextMidnight } from '../lib/format.ts';
import { fit, spokenNumber } from '../lib/speech.ts';
import { readWord } from '../lib/word.ts';

const PORT = 3201;
const URL = `http://localhost:${PORT}`;
const chrome = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((p) => p && existsSync(p));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, extra = '') => {
  if (!ok) failed++;
  console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : extra);
};

/** A small Word file. Each paragraph is [text, look], where look can hold b for bold, c for centred and k for Kruti Dev. */
function wordFile(paragraphs) {
  const xml = `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraphs.map(([text, look = '']) =>
    `<w:p>${look.includes('c') ? '<w:pPr><w:jc w:val="center"/></w:pPr>' : ''}<w:r><w:rPr>${look.includes('k') ? '<w:rFonts w:ascii="Kruti Dev 010" w:hAnsi="Kruti Dev 010"/>' : ''}${look.includes('b') ? '<w:b/>' : ''}</w:rPr><w:t xml:space="preserve">${text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`;
  const parts = [], index = [];
  let at = 0;
  for (const [name, text] of [['[Content_Types].xml', '<Types/>'], ['word/document.xml', xml]]) {
    const raw = Buffer.from(text), data = deflateRawSync(raw), head = Buffer.alloc(30), dir = Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(8, 8); head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(name.length, 26);
    dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(20, 6); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(data.length, 20); dir.writeUInt32LE(raw.length, 24); dir.writeUInt16LE(name.length, 28); dir.writeUInt32LE(at, 42);
    parts.push(head, Buffer.from(name), data); index.push(dir, Buffer.from(name));
    at += 30 + name.length + data.length;
  }
  const dirs = Buffer.concat(index), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(2, 8); end.writeUInt16LE(2, 10); end.writeUInt32LE(dirs.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dirs, end]);
}
// Made up, like everything in these tests
const RULINGS = [
  ['U;k;ky; flfoy U;k;k/kh\'k] t;iqj', 'ck'], ['Jh jke yky cuke Jh \';ke yky', 'ck'], [''],
  ['1. AIR 1901 Rajasthan Page 11 (Para 4)', 'b'], ['Adverse possession must be proved with its starting date.'], [''],
  ['2. 1902 (2) RLR Page 22', 'b'], ['LFkkbZ fu"ks/kkKk ds fy, dCtk fl) djuk vko\';d gSA', 'k'], [''],
  ['IN THE COURT OF DISTRICT JUDGE', 'c'], ['Mohan V/s Sohan', 'c'], [''],
  ['1. AIR 1901 Rajasthan Page 11 (Para 4)', 'b'], ['Adverse possession must be proved with its starting date.'], [''],
  ['2. 1903 RLW Page 33', 'b'], ['Tenant who sublets the shop without consent is liable to eviction.'], [''],
  ['3. 1904 RLW Page 44', 'b'], ['Delay of ten days condoned as the advocate Chandra Prakash was ill.'],
];
{
  const file = wordFile(RULINGS);
  const lines = await readWord(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
  const book = read(1, 'Made up', pack(lines));
  check('a Word file is read, old Hindi fonts as normal Hindi', lines[1].text === 'श्री राम लाल बनाम श्री श्याम लाल' && lines[0].center && lines[3].bold && lines[7].text === 'स्थाई निषेधाज्ञा के लिए कब्जा सिद्ध करना आवश्यक है।', JSON.stringify(lines.slice(0, 8)));
  check('its lists and rulings are told apart', book.lists.map((l) => `${l.title}:${l.entries}`).join() === 'श्री राम लाल बनाम श्री श्याम लाल:2,Mohan V/s Sohan:3', JSON.stringify(book.lists));
  const lib = new Library([book]);
  const first = (q) => { const r = lib.search(q); return r.all && r.hits[0] ? copyText(r.hits[0].book.blocks[r.hits[0].block]).slice(0, 8).trim() + r.hits.length : ''; };
  const asked = [['adverse possession', 'AIR 19011'], ['प्रतिकूल कब्जा', 'AIR 19011'], ['injunction', '1902 (2)1'], ['इंजंक्शन', '1902 (2)1'], ['eviction', '1903 RLW1'], ['बेदखली', '1903 RLW1'],
    ['kirayedar', '1903 RLW1'], ['चन्द्र प्रकाश', '1904 RLW1'], ['1904', '1904 RLW1'], ['condonation of delay', '1904 RLW1'], ['aeroplane', '']].filter(([q, want]) => first(q) !== want);
  check('Hindi finds English and English finds Hindi', !asked.length, asked.map(([q, w]) => `${q}: ${first(q)} not ${w}`).join(' | '));
  check('the same ruling shows once, with a count', lib.search('starting date').hits[0].others === 1);
  check('the nearest rulings show when no one has all words', !lib.search('eviction aeroplane').all && lib.search('eviction aeroplane').hits.length === 1);
  check('old font letters', krutiToUnicode('fu"ks/kkKk') === 'निषेधाज्ञा' && krutiToUnicode('fganh') === 'हिंदी', krutiToUnicode('fganh'));
  check('names match across scripts, near names do not', answers('अजमेर', 'ajmer') && answers('sharma', 'शर्मा') && !answers('ram', 'raman'.slice(2)) && !answers('मोहन', 'mahin') && inText(['सुरेश'], 'Suresh Kumar V/S Bank') && !inText(['सुरेश'], 'Ramesh Kumar'));
  const bad = await Promise.all([Buffer.from('%PDF-1.4 hello'), Buffer.alloc(0), file.subarray(0, 90)].map((b) => readWord(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)).then(() => 'read', (e) => e.message)));
  check('other files are refused', bad.every((m) => m !== 'read'), bad.join());
}
{
  const said = [['डेढ़ लाख', 150000], ['ढाई लाख', 250000], ['साढ़े तीन हज़ार', 3500], ['दो लाख पचास हजार', 250000], ['पच्चीस हजार पांच सौ', 25500], ['2 lakh 50 thousand', 250000], ['twenty five thousand', 25000], ['₹2,50,000', 250000], ['२५०००', 25000], ['1.5 crore', 15000000], ['सवा लाख', 125000], ['पौने दो लाख', 175000], ['hello', null]]
    .filter(([t, n]) => spokenNumber(t) !== n);
  check('spoken amounts in Hindi and English', !said.length, said.map(([t]) => `${t}=${spokenNumber(t)}`).join());
  check('spoken words fit the field', fit('98290 12345', 'phone') === '9829012345' && fit('नौ आठ दो nine', 'phone') === '9829' && fit('ramesh kumar.', 'name') === 'Ramesh Kumar' && fit('CS 77 of 2026', 'line') === 'CS 77/2026' && fit('77 बटा 2026', 'search') === '77/2026');
  const wrong = Object.entries(hindi).filter(([en, hi]) => [...new Set(en.match(/\{\d\}/g))].sort().join() !== [...new Set(hi.match(/\{\d\}/g))].sort().join());
  check('every Hindi text keeps its values', Object.keys(hindi).length > 400 && !wrong.length, wrong.join(' | '));
}

{
  const groups = [{ list: Array(43).fill(0) }, { list: Array(60).fill(0) }, { list: [0] }];
  const sheets = courtPages(groups);
  check('long courts go on with their heading, and no heading stands last', sheets.every((s) => s.length <= 45 && s[0].at === -1 && s.at(-1).at >= 0) && sheets.flat().filter((r) => r.at >= 0).length === 104 && sheets[2][0].more, sheets.map((s) => s.length).join());
  check('one court needs no heading', courtPages([{ list: Array(46).fill(0) }]).map((s) => s.length).join() === '45,1');
}

check('midnight is that of India', ['2027-01-01T18:29:59Z', '2027-01-01T18:30:00Z', '2026-12-31T20:00:00Z'].map((t) => new Date(nextMidnight(Date.parse(t))).toISOString()).join() === '2027-01-01T18:30:00.000Z,2027-01-02T18:30:00.000Z,2027-01-01T18:30:00.000Z');

// Stands in for the AI
const told = [];
let aiSays = 200;
const ai = createServer((q, r) => {
  let text = '';
  q.on('data', (d) => (text += d)).on('end', () => {
    told.push({ key: q.headers.authorization, ...JSON.parse(text) });
    r.writeHead(aiSays, { 'Content-Type': 'application/json' });
    r.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ topics: [{ en: 'adverse possession', hi: 'प्रतिकूल कब्जा' }, { en: 'aeroplane', hi: 'हवाई जहाज' }, { en: 'permanent injunction', hi: 'स्थाई निषेधाज्ञा' }] }) } }] }));
  });
}).listen(3299);

const db = mkdtempSync(join(tmpdir(), 'case-diary-'));
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', PORT], {
  env: { ...process.env, DATABASE_URL: '', LOCAL_DB_DIR: join(db, 'db'), DEMO_DATA: '1', APP_PIN: '482915', SESSION_SECRET: 'x'.repeat(40), OWNER_NAME: 'Ankur', BLOB_STORE_ID: '', BLOB_READ_WRITE_TOKEN: '', ECOURTS_API_KEY: '', GROQ_API_KEY: 'made-up', GROQ_API_URL: 'http://localhost:3299', GROQ_MODEL: '' },
});
let log = '';
server.stdout.on('data', (d) => (log += d));
server.stderr.on('data', (d) => (log += d));

{
  const wrong = Object.entries({
    'Ramesh Kumar V/S State of Rajasthan & Ors.': 'रमेश कुमार बनाम राजस्थान राज्य व अन्य', 'M/s Gupta Builders': 'मैसर्स गुप्ता बिल्डर्स', 'R.K. Sharma': 'आर.के. शर्मा',
    'Khemchand Jain': 'खेमचंद जैन', 'OMPRAKASH V/S RAMLAL': 'ओमप्रकाश बनाम रामलाल', 'District Court, Room 4': 'जिला न्यायालय, कमरा 4', 'ADJ-1': 'एडीजे-1', MJM: 'एमजेएम',
    'Final Arguments': 'अंतिम बहस', 'Written Statement': 'जवाब दावा', Reply: 'जवाब', 'राम लाल': 'राम लाल', Bhuvnesh: 'भुवनेश', Ganeshpura: 'गणेशपुरा', '': '',
  }).filter(([en, hi]) => inHindi(en) !== hi);
  check('names and court words in Hindi', !wrong.length, wrong.map(([en]) => `${en}: ${inHindi(en)}`).join(' | '));
  const odd = ['x', 'Zzyzx Qwrt', "O'Brien-Smith", '=1+1 <b>', 'a'.repeat(3000), 'Case ₹5,000 (part) @ 10%'].filter((t) => typeof inHindi(t) !== 'string' || /[A-Za-z]/.test(inHindi(t)));
  check('no English letter is left in any text', !odd.length, odd.join(' | '));
  setSpellings([['kota', 'कोटा'], ['ramesh', 'रामेश']]);
  const own = inHindi('Ramesh Kumar');
  setSpellings([]);
  check('a spelling put right comes first', own === 'रामेश कुमार' && inHindi('Ramesh Kumar') === 'रमेश कुमार');
}

let browser;
try {
  for (let i = 0; i < 60 && !(await fetch(URL + '/login').catch(() => null)); i++) await pause(250);
  browser = await puppeteer.launch({ executablePath: chrome, headless: true });
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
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

  /** Changes the language in Settings and waits until the page has loaded in it */
  const turn = async (name, lang) => {
    await tap(name, '.segments button');
    for (let i = 0; i < 40 && (await page.evaluate(() => document.documentElement.lang).catch(() => '')) !== lang; i++) await pause(100);
    await page.waitForSelector('.tabbar');
  };

  await page.goto(URL);
  await page.waitForSelector('#pin');
  await Promise.all([page.waitForNavigation(), tap('हिन्दी')]);
  check('the PIN screen turns to Hindi', await sees('अपना 6 अंकों का पिन डालें') && await sees('केस डायरी'));
  await shot('59-pin-hindi');
  await Promise.all([page.waitForNavigation(), tap('English')]);
  await sees('Enter your 6-digit PIN');
  await page.type('#pin', '482915');
  await page.waitForSelector('.tabbar');
  await page.goto(URL + '/?tab=settings');
  await tap('Set a staff PIN');
  await type('Staff PIN (6 digits)', '246813');
  await type('Staff PIN again', '246813');
  await tap('Save', 'dialog');
  await sees('Staff PIN saved');

  const dir = mkdtempSync(join(tmpdir(), 'rulings-'));
  const path = join(dir, 'Made up.docx'), second = join(dir, 'made up.docx'), wrong = join(dir, 'photo.doc');
  writeFileSync(path, wordFile(RULINGS));
  writeFileSync(wrong, 'not a Word file');
  const speech = () => page.evaluateOnNewDocument(() => {
    // Stands in for the phone's listening. It hears what the test puts in window.say.
    window.heardIn = [];
    window.SpeechRecognition = window.webkitSpeechRecognition = class {
      start() {
        window.heardIn.push(this.lang);
        const say = window.say;
        setTimeout(() => {
          if (say.error) this.onerror({ error: say.error });
          else for (let i = 1; i <= say.length; i++) this.onresult({ results: [Object.assign([{ transcript: say.slice(0, i).join(' ') }], { isFinal: i === say.length })] });
          this.onend();
        }, 60);
      }
      stop() { this.onend?.(); }
      abort() {}
    };
  });
  await speech();
  await page.goto(URL + '/?tab=rulings');
  check('Rulings starts by asking for a Word file', await sees('Add your Word file of rulings') && await fits());
  await shot('60-rulings-empty');
  const choose = async (file) => (await page.waitForSelector('#word-file')).uploadFile(file);
  await choose(wrong);
  check('a file that is not Word is refused', await sees('This is not a Word file'));
  await choose(path);
  check('the Word file is added', await sees('Made up added, 5 rulings') && await sees('Your Word files'), await body());
  await shot('61-rulings');
  const ask = async (q) => { const box = await page.waitForSelector('.rulings input[type=search]'); await box.evaluate((e) => e.select()); await box.type(q); await pause(250); };
  await ask('injunction');
  check('an English word finds the Hindi ruling', await sees('1 ruling found') && (await page.$eval('.hits', (e) => e.innerText)).includes('निषेधाज्ञा') && (await page.$eval('.hits mark', (e) => e.textContent)) === 'निषेधाज्ञा' && await fits());
  await ask('प्रतिकूल कब्जा');
  check('Hindi words find the English ruling, once', await sees('Also in 1 other list') && (await page.$$('.hits li')).length === 1 && (await page.$eval('.hits mark', (e) => e.textContent)) === 'Adverse possession');
  await shot('62-found');
  await ask('Sohan');
  check('a list is found by its parties', await sees('Your lists') && (await page.$eval('.contents', (e) => e.innerText)).includes('Mohan V/s Sohan'));
  await page.evaluate(() => { window.say = ['tenant', 'eviction']; });
  await page.evaluate(() => document.querySelector('.rulings .mic').click());
  check('speaking searches', await sees('sublets the shop') && (await page.$eval('.rulings input[type=search]', (e) => e.value)) === 'tenant eviction' && (await page.evaluate(() => window.heardIn.join())) === 'en-IN', await page.evaluate(() => window.heardIn.join()));
  await tap('Read in the file');
  check('a ruling opens at its place in the file', await sees('Part 2 of 2') && (await page.$eval('.block-text.at', (e) => e.innerText)).includes('1903 RLW') && page.url().includes('doc=') && await fits());
  await ask('1901');
  check('finding inside the file counts the places', await sees('1 of 2') && (await page.$eval('.block-text.at', (e) => e.innerText)).includes('1901'), await body());
  await page.click('[aria-label="Next match"]');
  check('the arrow goes to the next place', await sees('2 of 2') && await sees('Part 2 of 2'));
  await shot('63-reader');
  await page.goBack();
  check('back returns to the results', await sees('sublets the shop') && (await page.$eval('.rulings input[type=search]', (e) => e.value)) === 'tenant eviction');
  await ask(' ');
  check('earlier searches are kept', await sees('Recent searches') && (await body()).includes('tenant eviction'));
  if (process.platform === 'win32' || !existsSync(second)) writeFileSync(second, wordFile(RULINGS.slice(0, 9)));
  await choose(second);
  check('the same name asks before replacing', await sees('Replace Made up?') || await sees('Replace made up?'));
  await tap('Replace', '.confirm button');
  check('the new file takes its place', await sees('added, 2 rulings') && (await page.$$('.files li')).length === 1);
  await page.click('.files button');
  check('a file shows its lists', await sees('श्री राम लाल बनाम श्री श्याम लाल'));
  await tap('Delete ', '.rulings');
  await tap('Delete', '.confirm button');
  check('a file can be deleted', await sees('Add your Word file of rulings') && await sees('File deleted'));
  await tap('Undo');
  check('and brought back', await sees('Your Word files') && await sees('Restored'));
  await shot('70-files');
  await page.click('.files .remove');
  check('the bin beside a file asks first', await sees('Its rulings will no longer be found.') && await fits());
  await tap('Cancel', '.confirm');
  check('Cancel keeps the file', (await page.$$('.files li')).length === 1);
  await page.click('.files .remove');
  await tap('Delete', '.confirm button');
  check('the bin deletes the file', await sees('Add your Word file of rulings'));
  await choose(second);
  check('the latest file can be added after that', await sees('added, 2 rulings') && (await page.$$('.files li')).length === 1);

  // His rulings on the page of a case
  {
    await page.goto(URL + '/');
    aiSays = 429;
    await tap('Sharma Property Dispute', '.ledger');
    check('when the free limit is used up it says so', await sees('The free AI limit is used up for now.') && await fits());
    aiSays = 200;
    await tap('Try again', '.case-rulings');
    await page.waitForSelector('.case-rulings h3');
    const points = await page.$$eval('.case-rulings h3', (l) => l.map((e) => e.textContent));
    check('a case shows his own rulings under each point, and no empty point', points.join('|') === 'adverse possession|permanent injunction' && (await page.$eval('.case-rulings', (e) => e.innerText)).includes('AIR 1901') && (await page.$eval('.case-rulings', (e) => e.innerText)).includes('निषेधाज्ञा') && await fits(), points.join('|'));
    const sent = told.at(-1), words = sent.messages[1].content;
    check('the AI hears the purpose and the matter, never a name', sent.key === 'Bearer made-up' && sent.model === 'openai/gpt-oss-120b' && words.includes('Arguments') && words.includes('boundary matter') && !/sharma/i.test(JSON.stringify(sent)), words);
    await page.$eval('.case-rulings', (e) => e.scrollIntoView());
    await shot('78-case-rulings');
    await page.click('.case-rulings li button');
    check('a ruling opens at its place', await page.waitForSelector('.block-text.at').then((e) => e.evaluate((x) => x.innerText.includes('AIR 1901')), () => false));
    await page.goBack();
    await page.waitForSelector('.case-rulings h3');
    check('back returns to the case, and the AI is not asked again', (await page.$eval('.hero h1', (e) => e.textContent)) === 'Sharma Property Dispute' && told.length === 2, String(told.length));
    check('the points are locked without PIN', (await fetch(URL + '/api/topics?case=1', { method: 'POST' })).status === 401);
    await page.goto(URL + '/?tab=rulings');
    await page.waitForSelector('.files li');
  }

  const outside = await fetch(URL + '/api/rulings');
  const post = await fetch(URL + '/api/rulings?name=x&key=00000000-0000-4000-8000-000000000000&entries=1', { method: 'POST', body: 'x' });
  check('rulings are locked without PIN', outside.status === 401 && post.status === 401 && (await fetch(URL + '/api/rulings/1')).status === 401);
  const again = await page.evaluate(async () => {
    const { files } = await (await fetch('/api/rulings')).json();
    const r = await fetch('/api/rulings/' + files[0].id);
    const tag = r.headers.get('etag');
    return [files.length, r.status, !!tag, (await fetch('/api/rulings/' + files[0].id, { headers: { 'If-None-Match': tag }, cache: 'no-store' })).status, (await fetch('/api/rulings/999999')).status, (await fetch('/api/rulings?name=x&key=00000000-0000-4000-8000-000000000000&entries=1', { method: 'POST', body: 'x' })).status].join();
  });
  check('text is sent once, bad files are refused', again === '1,200,true,304,404,400', again);

  const helperSpace = await browser.createBrowserContext();
  const helper = await helperSpace.newPage();
  await helper.goto(URL);
  await helper.type('#pin', '246813');
  await helper.waitForSelector('.tabbar');
  await helper.goto(URL + '/?tab=rulings');
  await helper.waitForSelector('.tabbar');
  check('staff have no Rulings', !/Rulings/.test(await helper.evaluate(() => document.body.innerText)) && !(await helper.$('#word-file')) && (await helper.$eval('h1', (e) => e.textContent)) === 'Cases');
  const asStaff = await helper.evaluate(async () => (await Promise.all([fetch('/api/rulings'), fetch('/api/topics?case=1', { method: 'POST' }), fetch('/api/rulings/1'), fetch('/api/rulings?name=x&key=00000000-0000-4000-8000-000000000000&entries=1', { method: 'POST', body: 'x' })])).map((r) => r.status).join());
  check('and the server refuses them', asStaff === '403,403,403,403', asStaff);
  await helper.goto(URL + '/?tab=settings');
  check('staff choose language and colours too', await helper.waitForFunction(() => document.body.innerText.includes('Language and colours')).then(() => true, () => false));
  check('staff have no switch for it', !(await helper.$('#rulings-switch')));

  // The order of the courts
  {
    const onPaper = () => page.$$eval('.printout tbody tr:not(.empty-row)', (l) => l.map((e) => e.children[1].textContent));
    const number = async (court, n) => {
      const box = await page.waitForSelector(`[aria-label="Serial no. of ${court}"]`);
      await box.evaluate((e) => { e.scrollIntoView({ block: 'center' }); e.focus(); e.select(); });
      if (n) await page.keyboard.type(n); else await page.keyboard.press('Backspace');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.body.innerText.includes('Order of courts saved'));
      await page.waitForFunction(() => !document.querySelector('.court-no[data-typed]'));
    };
    await page.goto(URL + '/?tab=diary');
    await page.waitForSelector('.printout tbody tr');
    const before = await onPaper();
    check('courts stand A to Z without numbers', before.join('|') === 'District Court, Room 4|District Court, Room 7' && await sees('Court A to Z'), before.join('|'));
    await page.goto(URL + '/?tab=settings');
    await number('District Court, Room 7', '1');
    await number('District Court, Room 4', '2');
    // No two courts share a number
    {
      const typeNo = async (court, n) => {
        const box = await page.waitForSelector(`[aria-label="Serial no. of ${court}"]`);
        await box.evaluate((e) => { e.focus(); e.select(); });
        await page.keyboard.type(n);
        await page.keyboard.press('Enter');
        await page.waitForSelector('.confirm');
        return page.$eval('.confirm', (e) => e.innerText);
      };
      const numbers = (want) => page.waitForFunction((want) => ['Commercial Court', 'District Court, Room 4', 'District Court, Room 7'].map((c) => document.querySelector(`[aria-label="Serial no. of ${c}"]`).value).join() === want && !document.querySelector('.confirm'), {}, want).then(() => true, () => false);
      const text = await typeNo('District Court, Room 4', '1');
      await shot('75-same-number');
      check('a number in use gives a pop-up naming its court', text.includes('Serial no. 1 is already used') && text.includes('It belongs to District Court, Room 7') && await fits(), text);
      await tap('Cancel', '.confirm');
      check('Cancel leaves both as they were', await numbers(',2,1'));
      await typeNo('District Court, Room 4', '1');
      await tap('Swap numbers', '.confirm');
      check('the two can be swapped', await numbers(',1,2'));
      await typeNo('Commercial Court', '1');
      await tap('Use it here', '.confirm');
      check('a court without a number can take it over', await numbers('1,,2'));
      await number('Commercial Court', '');
      await number('District Court, Room 7', '1');
      await number('District Court, Room 4', '2');
      await page.reload();
      check('the numbers are kept', await numbers(',2,1'));
    }
    // The cases by court, on the screen and on paper
    {
      await page.goto(URL + '/?tab=cases');
      await page.waitForSelector('.ledger li');
      await page.evaluate(() => { window.prints = []; window.print = () => window.prints.push(document.title); });
      const total = await page.$$eval('.ledger li', (l) => l.length);
      const paperRows = () => page.$$eval('.printout tbody tr', (l) => l.map((e) => e.classList.contains('court-head') ? `# ${e.textContent}` : e.children[2].textContent));
      await tap('By court', '.views');
      await page.waitForSelector('.rows.courts li');
      const rows = await page.$$eval('.rows.courts li', (l) => l.map((e) => [e.querySelector('b').textContent, parseInt(e.querySelector('small').textContent)]));
      check('the courts show how many cases each has, in his order', rows[0][0] === 'District Court, Room 7' && rows[1][0] === 'District Court, Room 4' && rows.reduce((n, r) => n + r[1], 0) === total && await fits(), JSON.stringify([rows, total]));
      check('nothing is laid out for paper before he prints', !(await page.$('.printout')));
      await shot('72-by-court');
      await tap('Print all', '.court-heading');
      const all = await paperRows();
      check('all courts print, each under its heading with the count', all[0] === '# District Court, Room 7: 1 case' && all.filter((r) => r[0] === '#').length === rows.length && all.length === rows.length + total && (await page.evaluate(() => window.prints[0])).startsWith('Cases by court'), all.join('|'));
      await page.emulateMediaType('print');
      const seen = await page.evaluate(() => [...document.querySelectorAll('.topbar, .tabbar, .search, .views, .rows.courts, .court-heading, .paper')].filter((e) => e.getClientRects().length).map((e) => e.className));
      check('only the page itself is printed', seen.length > 0 && seen.every((c) => c === 'paper'), seen.join('|'));
      await page.emulateMediaType();
      const pdf = Buffer.from(await page.pdf({ preferCSSPageSize: true })).toString('latin1');
      check('it is one Legal page', (pdf.match(/\/Type\s*\/Page\b/g) ?? []).length === 1 && /MediaBox\s*\[0 0 612 1008\]/.test(pdf));
      if (process.env.SHOTS) { await page.setViewport({ width: 816, height: 1344 }); await page.reload(); await page.waitForSelector('.ledger li'); await page.evaluate(() => { window.prints = []; window.print = () => window.prints.push(document.title); }); await tap('By court', '.views'); await tap('Print all', '.court-heading'); await page.emulateMediaType('print'); await shot('73-court-paper'); await page.emulateMediaType(); await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await page.reload(); await page.waitForSelector('.ledger li'); await page.evaluate(() => { window.prints = []; window.print = () => window.prints.push(document.title); }); await tap('By court', '.views'); }
      await (await page.waitForSelector('[aria-label="Print District Court, Room 4"]')).evaluate((e) => e.click());
      check('one court prints alone', (await paperRows()).join('|').includes('Sharma Property Dispute') && !(await paperRows()).some((r) => r[0] === '#') && (await page.$eval('.printout h1', (e) => e.textContent)) === 'District Court, Room 4' && (await page.evaluate(() => window.prints.at(-1))).startsWith('District Court, Room 4'), (await paperRows()).join('|'));
      await tap('District Court, Room 4', '.rows.courts');
      await page.waitForSelector('.ledger li');
      check('a court opens its cases', (await page.$$eval('.ledger strong', (l) => l.map((e) => e.textContent))).join('|') === 'Sharma Property Dispute' && (await page.$eval('.court-heading h2', (e) => e.textContent)) === 'District Court, Room 4' && await fits());
      await shot('74-one-court');
      await tap('By court', '.views');
      check('and By court goes back to the courts', !!(await page.waitForSelector('.rows.courts li')));
      await page.goto(URL + '/?tab=settings');
    }
    const listed = await page.$$eval('.rows li:has(.court-no) b', (l) => l.map((e) => e.innerText));
    check('Settings lists the courts by number', listed.slice(0, 2).join('|') === 'District Court, Room 7|District Court, Room 4' && listed.length > 2 && await fits(), listed.join('|'));
    await shot('71-court-order');
    await page.goto(URL + '/?tab=diary');
    await page.waitForSelector('.printout tbody tr');
    check('the print follows the numbers', (await onPaper()).join('|') === 'District Court, Room 7|District Court, Room 4' && await sees('Court by serial no.'), (await onPaper()).join('|'));
    check('and the day on the screen too', (await page.$$eval('.day-sheet .c-party b', (l) => l.map((e) => e.textContent))).join('|') === 'Khan Partnership Matter|Sharma Property Dispute');
    await page.goto(URL + '/?tab=settings');
    await number('District Court, Room 7', '');
    await page.goto(URL + '/?tab=diary');
    await page.waitForSelector('.printout tbody tr');
    check('a court without a number comes after the others', (await onPaper()).join('|') === 'District Court, Room 4|District Court, Room 7');
    await page.goto(URL + '/?tab=settings');
    await number('District Court, Room 4', '');
  }

  // The due list and the kacha diary
  {
    await page.goto(URL + '/?tab=diary');
    await tap('Due list', '.views');
    await page.waitForSelector('.due li');
    const names = await page.$$eval('.due li > button b', (l) => l.map((e) => e.textContent));
    check('the due list has the case whose date passed, and no other', names.join('|') === 'Mehta Textiles Recovery' && await sees('1 case due') && await fits(), names.join('|'));
    const rows = await page.$$eval('.printout tbody tr', (l) => l.map((e) => [...e.children].map((c) => c.textContent)));
    check('it prints under its court, the next date left empty', rows.length === 2 && rows[0][0] === 'Commercial Court: 1 case' && rows[1][1] === '' && rows[1][2] === 'Mehta Textiles Recovery' && /^\d\d\/\d\d\/\d\d$/.test(rows[1][4]) && (await page.$eval('.printout h1', (e) => e.textContent)) === 'Due list', JSON.stringify(rows));
    await shot('76-due');
    await page.evaluate(() => { window.prints = []; window.print = () => window.prints.push(document.title); });
    await tap('Print', '.due-heading');
    check('Print opens the print window', (await page.evaluate(() => window.prints.join())).startsWith('Due list'));
    await page.emulateMediaType('print');
    const seen = await page.evaluate(() => [...document.querySelectorAll('.topbar, .tabbar, .views, .filters, .block, .paper')].filter((e) => e.getClientRects().length).map((e) => e.className));
    check('only the due list is on the paper', seen.join() === 'paper', seen.join('|'));
    await page.emulateMediaType();
    await page.$eval('.due .next-form input[type=date]', (e) => {
      const d = new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, d);
      e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await tap('Save', '.due .next-form');
    check('with its next date the case leaves the list', await sees('Nothing is due'));

    await tap('Kacha diary', '.views');
    await tap('New note', '.due-heading');
    await type('Note', 'Ask Mehta for the ledger copy');
    await tap('Save', 'dialog');
    await sees('Note saved');
    await page.click('.tabbar .add');
    await type('Note', 'गवाह को सोमवार बुलाना');
    await tap('Save', 'dialog');
    await page.waitForFunction(() => document.querySelectorAll('.notes li').length === 2 && !document.querySelector('dialog'));
    check('notes are saved, newest first', (await page.$eval('.notes li', (e) => e.innerText)).includes('गवाह') && await fits());
    await shot('77-kacha');
    await (await page.waitForSelector('[aria-label="Search notes"]')).type('ledger');
    await page.waitForFunction(() => document.querySelectorAll('.notes li').length === 1);
    await tap('Ask Mehta', '.notes');
    await type('Note', 'Ledger copy received');
    await tap('Save', 'dialog');
    check('a note can be changed', await sees('Ledger copy received'));
    await tap('Ledger copy received', '.notes');
    await tap('Delete note', 'dialog');
    await sees('Note deleted');
    await tap('Undo', '.toast');
    check('a deleted note comes back', await sees('Ledger copy received'));
    const staffSees = () => helper.goto(URL + '/?tab=diary').then(() => helper.waitForSelector('.views')).then(() => helper.evaluate(() => [document.querySelector('.views').innerText, document.documentElement.innerHTML.includes('Ledger copy')]));
    const staffHas = await staffSees();
    check('staff have the due list and the kacha diary', staffHas[0].includes('Due list') && staffHas[0].includes('Kacha diary') && staffHas[1], staffHas.join());
    await helper.evaluate(() => [...document.querySelectorAll('.views button')].find((e) => e.textContent === 'Kacha diary').click());
    await helper.waitForSelector('.notes li');
    const reads = await helper.evaluate(() => ({ text: document.querySelector('.notes').parentElement.parentElement.innerText, rows: document.querySelectorAll('.notes li').length, buttons: document.querySelectorAll('.notes button, .due-heading button').length, add: document.querySelector('.tabbar .add').ariaLabel, wide: document.documentElement.scrollWidth <= innerWidth }));
    check('staff read every note but have no button to add, change or hide', reads.rows === 2 && reads.text.includes('Ledger copy received') && reads.buttons === 0 && reads.add !== 'New note' && reads.wide, JSON.stringify(reads));
    if (process.env.SHOTS) await helper.screenshot({ path: `${process.env.SHOTS}/78-kacha-staff.png` });
    // The same request the owner's phone sends to save a note, sent with the staff login
    let sent;
    const spy = (r) => { if (r.method() === 'POST' && r.headers()['next-action'] && r.postData()?.includes('Ledger sent by staff')) sent = { id: r.headers()['next-action'], body: r.postData() }; };
    page.on('request', spy);
    await tap('New note', '.due-heading');
    await type('Note', 'Ledger sent by staff');
    await tap('Save', 'dialog');
    await sees('Note saved');
    page.off('request', spy);
    await tap('Ledger sent by staff', '.notes');
    await tap('Delete note', 'dialog');
    await sees('Note deleted');
    const refused = await helper.evaluate(async ({ id, body }) => (await fetch('/?tab=diary', { method: 'POST', headers: { 'next-action': id, 'content-type': 'text/plain;charset=UTF-8', accept: 'text/x-component' }, body: body.replace('Ledger sent by staff', 'Ledger forced by staff') })).text(), sent);
    check('the server refuses a note written by staff', refused.includes('not available for staff') && !refused.includes('Ledger forced by staff'), refused.slice(0, 200));
    await tap('Hide', '.due-heading');
    check('he can hide the kacha diary', await sees('Kacha diary is hidden') && !(await page.$eval('.views', (e) => e.innerText)).includes('Kacha'));
    const hidden = await staffSees();
    check('hiding hides it from staff too', !hidden[0].includes('Kacha') && !hidden[1], hidden.join());
    await helperSpace.close();
    await page.goto(URL + '/?tab=settings');
    await page.waitForSelector('#notes-switch');
    check('hidden notes do not reach the phone', !(await page.content()).includes('Ledger copy'));
    await page.$eval('#notes-switch', (e) => e.click());
    await sees('Kacha diary is shown');
    await tap('Diary', '.tabbar');
    await tap('Kacha diary', '.views');
    check('and show it again with every note', await sees('Ledger copy received') && await sees('गवाह को सोमवार'));
  }

  // Every login ends at midnight
  {
    const cookie = (await page.cookies()).find((c) => c.name === 'ledger_session');
    check('the login ends at midnight', Math.abs(cookie.expires * 1000 - nextMidnight()) < 5000 && Number(cookie.value.split('.')[0]) === nextMidnight(), cookie.value.split('.')[0]);
    const open = async (end) => {
      const mac = createHmac('sha256', `${'x'.repeat(40)}:482915`).update(String(end)).digest('hex');
      return (await fetch(URL + '/', { redirect: 'manual', headers: { cookie: `ledger_session=${end}.${mac}` } })).status;
    };
    const tries = [await open(nextMidnight()), await open(nextMidnight() - 86400000), await open(Date.now() + 30 * 86400000)];
    check('last night\'s login and the old 30 day ones are refused', tries.join() === '200,307,307', tries.join());
    await page.goto(URL + '/');
    await page.waitForSelector('.ledger li');
    await page.evaluate(() => { window.before = true; const real = Date.now; Date.now = () => real() + 86400000; document.dispatchEvent(new Event('visibilitychange')); });
    check('a screen left open overnight loads again', await page.waitForFunction(() => !window.before && document.querySelector('.ledger li')).then(() => true, () => false));
  }

  // The owner hides the tab from himself
  await page.goto(URL + '/?tab=settings');
  await (await page.waitForSelector('#rulings-switch')).evaluate((e) => e.click());
  check('the owner can hide Rulings', await sees('Rulings are hidden') && !(await page.$eval('.tabbar', (e) => e.innerText)).includes('Rulings') && await fits());
  await shot('69-hidden');
  await page.goto(URL + '/?tab=rulings');
  await page.waitForSelector('.tabbar');
  check('it stays hidden, by its address too', (await page.$eval('h1', (e) => e.textContent)) === 'Cases' && !(await page.$('#word-file')));
  await page.goto(URL + '/?tab=settings');
  await (await page.waitForSelector('#rulings-switch')).evaluate((e) => e.click());
  await sees('Rulings are shown');
  await tap('Rulings', '.tabbar');
  check('and shows again with its files', await page.waitForSelector('.files li').then(() => true, () => false));

  // Speaking in the forms
  await page.goto(URL);
  await page.waitForSelector('.search .mic');
  await tap('', '.tabbar .add').catch(() => page.click('.tabbar .add'));
  await page.waitForSelector('dialog .mic');
  const speak = async (label, words) => {
    await page.evaluate((w) => { window.say = w; }, words);
    const input = await field(label);
    await input.evaluate((e) => e.closest('.mic-in').querySelector('.mic').click());
    await pause(200);
    return input.evaluate((e) => e.value);
  };
  const heard = [await speak('First party', ['ramesh', 'kumar']), await speak('Total amount (optional)', ['डेढ़', 'लाख']), await speak('Description (optional)', ['रास्ते', 'का', 'दावा'])];
  check('speaking fills names, amounts and texts', heard.join('|') === 'Ramesh Kumar|1,50,000|रास्ते का दावा', heard.join('|'));
  check('speaking again puts it right', (await speak('First party', ['suresh', 'kumar'])) === 'Suresh Kumar');
  await speak('Second party', { error: 'service-not-allowed' });
  check('it says so where speaking does not work', (await page.$eval('dialog', (e) => e.innerText)).includes('use the mic on the keyboard'));
  await shot('64-speak');
  await tap('Cancel', 'dialog');

  // Dark and light
  const colour = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.goto(URL + '/?tab=settings');
  const white = await colour();
  await tap('Dark', '.segments button');
  await page.waitForFunction((w) => getComputedStyle(document.body).backgroundColor !== w, {}, white);
  await pause(500);
  const black = await colour();
  await page.reload();
  await page.waitForSelector('.tabbar');
  check('dark stays after opening again', (await colour()) === black && black !== white);
  await shot('65-dark');
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }]);
  await tap('Light', '.segments button');
  await pause(500);
  check('light wins on a dark phone', (await colour()) === white);
  await tap('Automatic', '.segments button');
  await pause(500);
  check('automatic follows the phone', (await colour()) === black);
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);

  // Hindi
  await turn('हिन्दी', 'hi');
  check('the app turns to Hindi', await sees('भाषा और रंग') && await page.evaluate(() => document.documentElement.lang) === 'hi');
  for (const [name, q] of [['cases', ''], ['diary', '?tab=diary'], ['rulings', '?tab=rulings'], ['overview', '?tab=overview'], ['settings', '?tab=settings']]) {
    await page.goto(URL + '/' + q);
    await page.waitForSelector('.tabbar');
    await pause(500);
    const left = await page.evaluate(() => {
      const out = new Set(), walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const add = (t) => (t ?? '').match(/[A-Za-z][A-Za-z.']+/g)?.forEach((w) => out.add(w));
      while (walk.nextNode()) { const e = walk.currentNode.parentElement; if (!e.closest('script, style, .printout, [lang=en], .rulings .contents, .hits') && e.checkVisibility()) add(walk.currentNode.textContent); }
      for (const e of document.querySelectorAll('main [placeholder], main [aria-label], nav [aria-label]')) { add(e.getAttribute('placeholder')); add(e.getAttribute('aria-label')); }
      return [...out];
    });
    // Names of things that have no Hindi name, and the examples in the search box
    const plain = left.filter((w) => !/^(?:WhatsApp|UPI|ID|QR|PDF|CNR|CPC|Word|Excel|eCourts|ecourtsindia.com|SMS|MB|KB|key|Vercel|injunction|tenant|eviction|iPhone|Home|Legal|XL|ICS)$/.test(w));
    check(`Hindi: ${name} has no English left and fits`, !plain.length && await fits(), plain.join(' | '));
    await shot(`66-hindi-${name}`);
  }
  await page.goto(URL + '/');
  await page.click('.tabbar .add');
  await page.waitForSelector('dialog');
  await shot('67-hindi-form');
  check('Hindi: the form too', (await page.$eval('dialog', (e) => e.innerText)).includes('पहला पक्षकार'));
  await page.evaluate(() => { window.say = ['रमेश', 'कुमार']; window.heardIn = []; document.querySelector('dialog .mic').click(); });
  await pause(200);
  check('Hindi: listens in Hindi', (await page.evaluate(() => window.heardIn.join())) === 'hi-IN');
  await tap('रद्द करें', 'dialog');
  const boxes = await page.waitForSelector('.search input');
  await boxes.type('शर्मा');
  check('a Hindi search finds an English case name', await sees('शर्मा संपत्ति विवाद') && (await page.$$('.ledger li')).length < 3);
  await page.goto(URL + '/');
  await tap('शर्मा संपत्ति', '.ledger');
  await sees('दो गवाह');
  check('Hindi: the case page too', (await body()).includes('जिला न्यायालय, कमरा 4') && !/Sharma|Evidence|District/.test(await body()));
  await shot('68-hindi-case');
  await tap('बदलें', 'header');
  await page.waitForSelector('dialog');
  check('Hindi: the form keeps what was typed and shows it in Hindi', (await page.$eval('dialog input', (e) => e.value)) === 'Sharma Property Dispute' && (await page.$eval('dialog', (e) => e.innerText)).includes('शर्मा संपत्ति विवाद'));
  await tap('रद्द करें', 'dialog');
  await page.goto(URL + '/?tab=settings');
  await tap('नाम सही करें');
  await type('अंग्रेज़ी में नाम', 'Khan');
  check('Hindi: a name shows its spelling while typing', (await (await field('हिंदी में')).evaluate((e) => e.value)) === 'खान');
  await type('हिंदी में', 'Khaan');
  await tap('सेव करें', 'dialog');
  check('Hindi: the spelling must be in Hindi letters', await sees('हिंदी अक्षरों में लिखें।'));
  await type('हिंदी में', 'ख़ान');
  await tap('सेव करें', 'dialog');
  check('Hindi: the spelling is saved', await sees('नाम सही हो गया') && await sees('ख़ान'));
  await page.goto(URL + '/');
  check('Hindi: and used everywhere', await sees('ख़ान साझेदारी मामला'));
  await page.goto(URL + '/?tab=diary');
  // The Hindu date loads a moment after the page
  await page.waitForSelector('.printout header b');
  check('Hindi: the print too', await page.evaluate(() => /शर्मा संपत्ति विवाद/.test(document.querySelector('.printout').textContent) && !/[A-Za-z]{3}/.test(document.querySelector('.printout tbody').textContent)));
  await page.emulateMediaType('print');
  await page.setViewport({ width: 816, height: 1344 });
  await page.waitForSelector('.printout header b'); // the new size loads the page again
  const wide = await page.$$eval('.printout thead th', (l) => l.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.innerText).join());
  check('Hindi: the headings fit on paper, and the Hindu date is in Hindi', !wide && /विक्रम संवत 20\d\d/.test(await page.$eval('.paper header', (e) => e.innerText)) && !/[A-Za-z]{3}/.test(await page.$eval('.paper header', (e) => e.innerText)), wide);
  if (process.env.SHOTS) writeFileSync(process.env.SHOTS + '/hindi.pdf', Buffer.from(await page.pdf({ preferCSSPageSize: true })));
  await page.emulateMediaType();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(URL + '/?tab=settings');
  await turn('English', 'en-IN');
  await page.goto(URL + '/');
  check('in English the names are as they were typed', await sees('Khan Partnership Matter'));
  await page.goto(URL + '/?tab=settings');
  check('and back to English', await sees('Language and colours'));
  rmSync(dir, { recursive: true, force: true });
  
  const real = errors.filter((e) => !/status of (?:400|403|404)/.test(e));
  check('no browser errors', !real.length, real.join(' | '));
  check('no server errors', !/⨯|Error:/.test(log), log.slice(-800));
} catch (e) {
  failed++;
  console.log('STOPPED', e.message, e.stack?.split('\n').find((l) => l.includes('rulings.mjs')), '\n', log.slice(-800));
  if (process.env.SHOTS && browser) await (await browser.pages()).at(-1).screenshot({ path: process.env.SHOTS + '/stopped-rulings.png' });
} finally {
  await browser?.close();
  server.kill(); ai.close(); ai.closeAllConnections();
}
console.log(failed ? `${failed} failed` : 'All passed');
process.exit(failed ? 1 : 0);
