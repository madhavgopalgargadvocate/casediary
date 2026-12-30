/* Turns what was heard into what belongs in a field. */

const ONES = ('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen').split(' ');
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const HINDI = ('शून्य एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस ' +
  'तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास ' +
  'पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर ' +
  'सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उनासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी ' +
  'नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे').split(' ');
const same = (w: string) => w.normalize('NFD').replace(/\u093c/g, '').normalize('NFC').replace(/ँ/g, 'ं');
const SMALL = new Map<string, number>([
  ...ONES.map((w, n): [string, number] => [w, n]), ...Object.entries(TENS), ...HINDI.map((w, n): [string, number] => [same(w), n]),
  ['पाँच', 5], ['पाच', 5], ['छः', 6], ['छ', 6], ['छे', 6], ['पन्द्रह', 15], ['डेढ', 1.5], ['ढाई', 2.5], ['अढाई', 2.5],
]);
const BIG = new Map<string, number>([
  ['hundred', 100], ['सौ', 100], ['thousand', 1000], ['हजार', 1000], ['hazar', 1000], ['lakh', 1e5], ['lakhs', 1e5], ['lac', 1e5], ['lacs', 1e5], ['लाख', 1e5],
  ['crore', 1e7], ['crores', 1e7], ['करोड', 1e7],
]);

export const latinDigits = (text: string) => text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966));

/** "डेढ़ लाख", "2 lakh 50 thousand", "₹2,50,000" as a number, or null */
export function spokenNumber(text: string): number | null {
  const words = same(latinDigits(text).toLowerCase()).replace(/(\d),(?=\d)/g, '$1').match(/\d+(?:\.\d+)?|[a-z]+|[\u0900-\u097f]+/g) ?? [];
  let sum = 0, part = 0, any = false, half = 0;
  for (const w of words) {
    const small = /^\d/.test(w) ? Number(w) : SMALL.get(w);
    const big = BIG.get(w);
    if (small !== undefined) { part += small; any = true; }
    else if (big === 100) { part = ((part || 1) + half) * 100; half = 0; any = true; }
    else if (big) { sum += ((part || 1) + half) * big; part = 0; half = 0; any = true; }
    // साढ़े तीन is 3.5, सवा दो is 2.25, पौने दो is 1.75
    else if (w === 'साढे') half = 0.5;
    else if (w === 'सवा') half = 0.25;
    else if (w === 'पौने') half = -0.25;
  }
  return any ? Math.round((sum + part + half) * 100) / 100 : null;
}

export type FieldKind = 'amount' | 'phone' | 'name' | 'line' | 'text' | 'search';

/** What to put in the field after this was heard */
export function fit(heard: string, kind: FieldKind) {
  const text = heard.replace(/\s+/g, ' ').trim();
  if (kind === 'amount') return String(spokenNumber(text) ?? '');
  if (kind === 'phone') {
    const digits = latinDigits(text).replace(/\D/g, '');
    if (digits) return digits;
    return same(text.toLowerCase()).split(/[\s-]+/).map((w) => SMALL.get(w)).filter((n) => n !== undefined).join('');
  }
  if (kind === 'text') return text;
  // "77 of 2026" and "77 बटा 2026" are case numbers
  const line = latinDigits(text).replace(/[.।?]+$/, '').replace(/(\d+)\s*(?:of|slash|by|बटा|ऑफ|स्लैश|\/)\s*(\d{4})\b/gi, '$1/$2');
  return kind === 'name' ? line.replace(/(^|\s)([a-z])/g, (_, a, b) => a + b.toUpperCase()) : line;
}
