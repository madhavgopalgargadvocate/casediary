import { isKruti, krutiToUnicode } from './kruti.ts';

/** One paragraph of a Word file */
export type Line = {
  text: string;
  bold?: boolean;
  center?: boolean;
  /** Numbered by Word itself, so a new entry begins here */
  item?: boolean;
};

type Run = { text: string; font: string; bold: boolean };
type Paragraph = { runs: Run[]; center: boolean; item: boolean };

/** Reads a Word file, both today's .docx and the old .doc. Runs on the phone itself, so the size of the file does not matter. */
export async function readWord(file: ArrayBuffer): Promise<Line[]> {
  const b = new Uint8Array(file);
  const old = b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
  if (!old && !(b[0] === 0x50 && b[1] === 0x4b)) throw new Error('not word');
  const lines = (old ? readDoc(b) : await readDocx(b)).flatMap(toLines);
  // A row of dots only divides, and one empty line is as good as ten
  for (const l of lines) if (!/[\p{L}\p{N}]/u.test(l.text)) l.text = '';
  return lines.filter((l, i) => l.text || lines[i - 1]?.text).slice(lines[0]?.text ? 0 : undefined);
}

function toLines({ runs, center, item }: Paragraph): Line[] {
  let text = '';
  let bold = 0, all = 0;
  // Joined first, as a letter and its matra can stand in two runs
  for (let i = 0; i < runs.length; ) {
    const hindi = isKruti(runs[i].font);
    let part = '';
    for (; i < runs.length && isKruti(runs[i].font) === hindi; i++) {
      part += runs[i].text;
      const n = runs[i].text.trim().length;
      all += n;
      if (runs[i].bold) bold += n;
    }
    text += hindi ? part.split(/([\t\n\f]| {2,})/).map((t, k) => (k % 2 ? t : krutiToUnicode(t))).join('') : part;
  }
  return text.split(/[\n\f]/).map((t, i) => ({
    text: t.replace(/[\u0000-\u0008\u000e-\u001f\u00ad\ufeff]/g, '').replace(/\s+/g, ' ').trim(),
    ...(all && bold > all * 0.6 && { bold: true }),
    ...(center && t.trim() && { center }),
    ...(item && !i && { item }),
  }));
}

/* .docx: XML files in a zip */

async function unzip(b: Uint8Array) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not word');
  const files = new Map<string, () => Promise<string>>();
  let at = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    const method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true);
    const name = v.getUint16(at + 28, true), start = v.getUint32(at + 42, true);
    files.set(new TextDecoder().decode(b.subarray(at + 46, at + 46 + name)), async () => {
      const from = start + 30 + v.getUint16(start + 26, true) + v.getUint16(start + 28, true);
      const data = b.slice(from, from + size);
      if (!method) return new TextDecoder().decode(data);
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    });
    at += 46 + name + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return files;
}

const unescape = (s: string) =>
  s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(lt|gt|amp|quot|apos));/gi, (_, x, d, n) =>
    n ? { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[n as 'lt']! : String.fromCodePoint(x ? parseInt(x, 16) : Number(d)));

type Look = { font?: string; bold?: boolean; center?: boolean; item?: boolean };
const on = (xml: string, tag: string) => {
  const m = xml.match(new RegExp(`<w:${tag}(?:\\s[^>]*)?/?>`));
  return m ? !/w:val="(?:0|false|none)"/.test(m[0]) : undefined;
};
const look = (xml: string): Look => ({
  font: xml.match(/<w:rFonts\b[^>]*?w:ascii="([^"]*)"/)?.[1],
  bold: on(xml, 'b'),
  center: xml.match(/<w:jc\b[^>]*w:val="([^"]*)"/)?.[1] === undefined ? undefined : /<w:jc\b[^>]*w:val="center"/.test(xml),
  item: /<w:numId\b[^>]*w:val="(?!0")/.test(xml) || undefined,
});
const merge = (...looks: (Look | undefined)[]) => {
  const out: Look = {};
  for (const l of looks) for (const [k, x] of Object.entries(l ?? {})) if (x !== undefined) (out as any)[k] = x;
  return out;
};

async function readDocx(b: Uint8Array): Promise<Paragraph[]> {
  const files = await unzip(b);
  const body = await files.get('word/document.xml')?.();
  if (!body) throw new Error('not word');
  const styles = new Map<string, { based?: string; look: Look }>();
  const sheet = (await files.get('word/styles.xml')?.()) ?? '';
  let normal = '';
  for (const [xml] of sheet.matchAll(/<w:style\b[^]*?<\/w:style>/g)) {
    const id = xml.match(/w:styleId="([^"]*)"/)?.[1] ?? '';
    if (/^<w:style\b[^>]*w:default="1"/.test(xml) && /^<w:style\b[^>]*w:type="paragraph"/.test(xml)) normal = id;
    styles.set(id, { based: xml.match(/<w:basedOn\b[^>]*w:val="([^"]*)"/)?.[1], look: look(xml) });
  }
  const base = look(sheet.match(/<w:docDefaults>[^]*?<\/w:docDefaults>/)?.[0] ?? '');
  const style = (id?: string, deep = 0): Look => {
    const s = id && deep < 12 ? styles.get(id) : undefined;
    return s ? merge(style(s.based, deep + 1), s.look) : {};
  };

  const out: Paragraph[] = [];
  // Text boxes are written twice, once for old versions of Word
  for (const [xml] of body.replace(/<mc:Fallback>[^]*?<\/mc:Fallback>/g, '').matchAll(/<w:p(?:\s[^>]*)?(?:\/>|>[^]*?<\/w:p>)/g)) {
    const props = xml.match(/<w:pPr>[^]*?<\/w:pPr>/)?.[0] ?? '';
    const own = merge(base, style(props.match(/<w:pStyle\b[^>]*w:val="([^"]*)"/)?.[1] ?? normal));
    const para = merge(own, { center: look(props).center, item: look(props.replace(/<w:rPr>[^]*?<\/w:rPr>/, '')).item });
    const runs: Run[] = [];
    for (const [run] of xml.slice(props.length).matchAll(/<w:r(?:\s[^>]*)?>[^]*?<\/w:r>/g)) {
      const rp = run.match(/<w:rPr>[^]*?<\/w:rPr>/)?.[0] ?? '';
      if (on(rp, 'vanish')) continue;
      const l = merge(own, style(rp.match(/<w:rStyle\b[^>]*w:val="([^"]*)"/)?.[1]), look(rp));
      const text = [...run.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr|noBreakHyphen)\b[^>]*\/>|<w:sym\b[^>]*w:char="F0([0-9A-F]{2})"/gi)]
        .map((m) => (m[2] ? { tab: '\t', noBreakHyphen: '-' }[m[2] as 'tab'] ?? '\n' : m[3] ? ansi(parseInt(m[3], 16)) : unescape(m[1] ?? ''))).join('');
      runs.push({ text, font: l.font ?? '', bold: !!l.bold });
    }
    out.push({ runs, center: !!para.center, item: !!para.item });
  }
  return out;
}

/* .doc: the binary format of Word 97 to 2003, as Microsoft describes it in [MS-DOC] */

const HIGH = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
const ansi = (c: number) => (c >= 0x80 && c < 0xa0 ? HIGH[c - 0x80] : String.fromCharCode(c));

/** The named streams inside the file, which is built like a small disk */
function streams(b: Uint8Array) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u32 = (at: number) => v.getUint32(at, true);
  const size = 1 << v.getUint16(30, true), small = 1 << v.getUint16(32, true);
  const sector = (n: number) => (n + 1) * size;
  const fat: number[] = [];
  const tables: number[] = [];
  for (let i = 0; i < 109; i++) tables.push(u32(76 + i * 4));
  for (let next = u32(68), left = u32(72); left > 0 && next < 0xfffffffa; left--) {
    for (let i = 0; i < size / 4 - 1; i++) tables.push(u32(sector(next) + i * 4));
    next = u32(sector(next) + size - 4);
  }
  for (const t of tables) if (t < 0xfffffffa) for (let i = 0; i < size / 4; i++) fat.push(u32(sector(t) + i * 4));
  const chain = (first: number, links: number[], from: Uint8Array, place: (n: number) => number, unit: number) => {
    const parts: Uint8Array[] = [];
    for (let n = first; n < 0xfffffffa && parts.length <= links.length; n = links[n]) parts.push(from.subarray(place(n), place(n) + unit));
    const all = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
    let at = 0;
    for (const p of parts) { all.set(p, at); at += p.length; }
    return all;
  };
  const read = (first: number) => chain(first, fat, b, sector, size);
  const dir = read(u32(48)), dv = new DataView(dir.buffer);
  const mini = read(u32(60)), mv = new DataView(mini.buffer);
  const links = Array.from({ length: mini.length / 4 }, (_, i) => mv.getUint32(i * 4, true));
  const pool = read(dv.getUint32(116, true));
  return (name: string) => {
    for (let at = 0; at + 128 <= dir.length; at += 128) {
      const n = dv.getUint16(at + 64, true) / 2 - 1;
      let own = '';
      for (let i = 0; i < n; i++) own += String.fromCharCode(dv.getUint16(at + i * 2, true));
      if (own !== name) continue;
      const first = dv.getUint32(at + 116, true), length = dv.getUint32(at + 120, true);
      return (length < u32(56) ? chain(first, links, pool, (s) => s * small, small) : read(first)).slice(0, length);
    }
    return null;
  };
}

/** Calls `each` for every formatting instruction */
function sprms(d: Uint8Array, from: number, to: number, each: (code: number, value: number) => void) {
  for (let at = from; at + 2 < to; ) {
    const code = d[at] | (d[at + 1] << 8);
    at += 2;
    let n = [1, 1, 2, 4, 2, 2, 0, 3][code >> 13];
    if (!n) { n = code === 0xd608 ? (d[at] | (d[at + 1] << 8)) + 1 : d[at] + 1; }
    each(code, d[at] | (n > 1 ? d[at + 1] << 8 : 0));
    at += n;
  }
}

type Format = { ftc?: number; bold?: boolean; center?: boolean; item?: boolean; style?: number; hidden?: boolean };

function format(d: Uint8Array, from: number, to: number, under: Format): Format {
  const f: Format = {};
  sprms(d, from, to, (code, x) => {
    if (code === 0x4a4f) f.ftc = x;
    // 0x80 is "as the style", 0x81 the opposite of it
    else if (code === 0x0835) f.bold = (x & 255) < 2 ? !!(x & 1) : (x & 1 ? !under.bold : under.bold);
    else if (code === 0x4a30) f.style = x;
    else if (code === 0x083c) f.hidden = !!(x & 1);
    else if (code === 0x2403 || code === 0x2461) f.center = (x & 255) === 1;
    else if (code === 0x460b) f.item = x > 0 && x < 0x7ff;
  });
  return f;
}

function readDoc(b: Uint8Array): Paragraph[] {
  const stream = streams(b);
  const w = stream('WordDocument');
  if (!w) throw new Error('not word');
  const wv = new DataView(w.buffer, w.byteOffset, w.byteLength);
  const flags = wv.getUint16(10, true);
  if (flags & 0x0100) throw new Error('locked');
  if (wv.getUint16(2, true) < 0xc1) throw new Error('too old');
  const t = stream(flags & 0x0200 ? '1Table' : '0Table');
  if (!t) throw new Error('not word');
  const tv = new DataView(t.buffer, t.byteOffset, t.byteLength);
  const u16 = (at: number) => tv.getUint16(at, true), u32 = (at: number) => tv.getUint32(at, true);
  const place = (i: number) => [wv.getUint32(0x9a + i * 8, true), wv.getUint32(0x9e + i * 8, true)];

  const fonts: string[] = [];
  {
    let [at] = place(15);
    const n = u16(at);
    at += 4;
    for (let i = 0; i < n; i++) {
      const size = t[at];
      let name = '';
      for (let k = at + 40; k < at + 1 + size && u16(k); k += 2) name += String.fromCharCode(u16(k));
      fonts.push(name);
      at += size + 1;
    }
  }

  const styles: Format[] = [];
  {
    const [from, length] = place(1);
    const head = u16(from);
    const count = u16(from + 2), size = u16(from + 4);
    const base: Format = { ftc: u16(from + 14) };
    const raw: { based: number; kind: number; parts: [number, number][] }[] = [];
    for (let i = 0, at = from + 2 + head; i < count && at < from + length; i++) {
      const n = u16(at);
      at += 2;
      if (!n) { raw.push({ based: 0xfff, kind: 0, parts: [] }); continue; }
      const kind = u16(at + 2) & 15, based = u16(at + 2) >> 4, many = u16(at + 4) & 15;
      let p = at + size;
      p += 2 + u16(p) * 2 + 2;
      const parts: [number, number][] = [];
      for (let k = 0; k < many && p < at + n; k++) {
        if ((p - at) % 2) p++;
        parts.push([p + 2, p + 2 + u16(p)]);
        p += 2 + u16(p);
      }
      raw.push({ based, kind, parts });
      at += n;
    }
    const make = (i: number, deep = 0): Format => {
      const s = raw[i];
      if (!s || deep > 12) return base;
      if (styles[i]) return styles[i];
      const under = s.based === 0xfff ? (s.kind === 2 ? {} : base) : make(s.based, deep + 1);
      let f = under;
      s.parts.forEach(([a, z], k) => { f = { ...f, ...format(t, s.kind === 1 && !k ? a + 2 : a, z, under) }; });
      return (styles[i] = f);
    };
    raw.forEach((_, i) => make(i));
  }

  // Formatting is kept in pages of 512 bytes, by place in the file
  const pages = (index: number, one: (page: number, i: number, n: number) => Format) => {
    const [from, length] = place(index);
    const n = (length - 4) / 8;
    const starts: number[] = [], looks: Format[] = [];
    for (let i = 0; i < n; i++) {
      const page = (u32(from + (n + 1 + i) * 4) & 0x3fffff) * 512;
      const many = w[page + 511];
      for (let k = 0; k < many; k++) { starts.push(wv.getUint32(page + k * 4, true)); looks.push(one(page, k, many)); }
    }
    let last = 0;
    return (fc: number) => {
      if (starts[last] > fc) last = 0;
      while (last + 1 < starts.length && starts[last + 1] <= fc) last++;
      return looks[last] ?? {};
    };
  };
  const paragraphAt = pages(13, (page, i, n) => {
    const at = page + w[page + (n + 1) * 4 + i * 13] * 2;
    if (at === page) return { style: 0 };
    const [from, size] = w[at] ? [at + 1, w[at] * 2 - 1] : [at + 2, w[at + 1] * 2];
    return { ...format(w, from + 2, from + size, {}), style: w[from] | (w[from + 1] << 8) };
  });
  // Bold can depend on the style, so the bytes are read again with it
  const letters: [number, number][] = [];
  const lettersAt = pages(12, (page, i, n) => {
    const at = page + w[page + (n + 1) * 4 + i] * 2;
    letters.push(at === page ? [0, 0] : [at + 1, at + 1 + w[at]]);
    return { style: letters.length - 1 };
  });

  // The text itself lies in pieces
  let [at, left] = place(33);
  const stop = at + left;
  while (at < stop && t[at] === 1) at += 3 + u16(at + 1);
  const n = (u32(at + 1) - 4) / 12;
  at += 5;
  const total = wv.getUint32(76, true); // without footnotes and headers

  const out: Paragraph[] = [];
  let run: { text: string; key: number }[] = [];
  let field = 0;
  let inside: boolean[] = [];
  for (let i = 0; i < n; i++) {
    const a = u32(at + i * 4), z = Math.min(u32(at + (i + 1) * 4), total);
    const raw = u32(at + (n + 1) * 4 + i * 8 + 2);
    const narrow = !!(raw & 0x40000000), start = narrow ? (raw & 0x3fffffff) / 2 : raw;
    for (let cp = a; cp < z; cp++) {
      const fc = start + (cp - a) * (narrow ? 1 : 2);
      let c = narrow ? w[fc] : wv.getUint16(fc, true);
      if (c >= 0xf000 && c <= 0xf0ff) c &= 255;
      if (c === 13 || c === 7) {
        const p = paragraphAt(fc);
        const under = styles[p.style ?? 0] ?? {};
        out.push({
          center: p.center ?? !!under.center, item: p.item ?? !!under.item,
          runs: run.map(({ text, key }) => {
            const [from, to] = letters[key] ?? [0, 0];
            const first = format(w, from, to, under);
            const own = first.style === undefined ? under : { ...under, ...styles[first.style] };
            const f = { ...own, ...format(w, from, to, own) };
            return { text: f.hidden ? '' : text, font: fonts[f.ftc ?? 0] ?? '', bold: !!f.bold };
          }),
        });
        run = [];
        continue;
      }
      // Of a field only the result counts, not its code
      if (c === 19) { inside.push(true); field++; continue; }
      if (c === 20) { if (inside.at(-1)) { inside[inside.length - 1] = false; field--; } continue; }
      if (c === 21) { if (inside.pop()) field--; continue; }
      if (field || c === 1 || c === 8) continue;
      const text = c === 11 ? '\n' : c === 30 ? '-' : c === 9 || c === 12 ? String.fromCharCode(c) : narrow ? ansi(c) : c < 256 ? ansi(c) : String.fromCharCode(c);
      const key = lettersAt(fc).style!;
      const last = run.at(-1);
      if (last?.key === key) last.text += text;
      else run.push({ text, key });
    }
  }
  return out;
}
