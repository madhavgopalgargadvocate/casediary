/**
 * Old Hindi fonts such as Kruti Dev 010 and DevLys 010 draw Hindi shapes over English letters: "U;k;ky;" looks like न्यायालय.
 * This turns such text into real Hindi, which can be read in any font and searched.
 */
export const isKruti = (font: string) => /kruti|dev\s?lys|devlys|kundli|chanakya010|krishna\s?010/i.test(font);

const PAIRS = `
ñ ॰|Q+Z फ़Z|sas ें|aa ं|)Z र्द्ध|ZZ Z|å ०|ƒ १|„ २|… ३|† ४|‡ ५|ˆ ६|‰ ७|Š ८|‹ ९
¶+ फ़्|d+ क़|[+k ख़|[+ ख़्|x+ ग़|T+ ज़्|t+ ज़|M+ ड़|<+ ढ़|Q+ फ़|;+ य़|j+ ऱ|u+ ऩ
Ùk त्त|Ù त्त्|Dr क्त|– दृ|— कृ|é न्न|™ न्न्|à ह्न|á ह्य|â हृ|ã ह्म|ºz ह्र|º ह्|í द्द|{k क्ष|{ क्ष्|=k त्रा|= त्र|« त्र्
Nî छ्य|Vî ट्य|Bî ठ्य|Mî ड्य|<î ढ्य|| द्य|K ज्ञ|} द्व
J श्र|Vª ट्र|Mª ड्र|<ª ढ्र|Nª छ्र|Ø क्र|Ý फ्र|nzZ र्द्र|æ द्र|ç प्र|Á प्र|xz ग्र|# रु|: रू
v‚ ऑ|vks ओ|vkS औ|vk आ|v अ|b± ईं|Ã ई|bZ ई|b इ|m उ|Å ऊ|,s ऐ|, ए|_ ऋ
ô क्क|d क|Dk क|D क्|£ ख|[k ख|[ ख्|x ग|Xk ग|X ग्|Ä घ|?k घ|? घ्|³ ङ
pkS चौ|p च|Pk च|P च्|N छ|t ज|Tk ज|T ज्|> झ|÷ झ्|¥ ञ
ê ट्ट|ë ट्ठ|V ट|B ठ|ì ड्ड|ï ड्ढ|M ड|< ढ|.k ण|. ण्
r त|Rk त|R त्|Fk थ|F थ्|) द्ध|n द|/k ध|/ ध्|èk ध|è ध्|Ë ध्|u न|Uk न|U न्
i प|Ik प|I प्|Q फ|¶ फ्|c ब|Ck ब|C ब्|Hk भ|H भ्|e म|Ek म|E म्
; य|¸ य्|j र|y ल|Yk ल|Y ल्|G ळ|o व|Ok व|O व्
'k श|' श्|"k ष|" ष्|l स|Lk स|L स्|g ह
È ीं|z ्र|Ì द्द|Í ट्ट|Î ट्ठ|Ï ड्ड|Ñ कृ|Ò भ|Ó ्य|Ô ड्ढ|Ö झ्|Ük श|Ü श्
‚ ॉ|ks ो|kS ौ|k ा|h ी|q ु|w ू|\` ृ|s े|S ै|a ं|¡ ँ|% :|W ॅ|• ऽ|· ऽ|~j ्र|~ ्|\\ ?|+ ़
^ ‘|* ’|Þ “|ß ”|( ;|¼ (|½ )|¿ {|À }|¾ =|A ।|- .|& -|Œ ॰|] ,|@ /`;

const map = new Map<string, string>();
for (const line of PAIRS.trim().split('\n'))
  // The letter "|" itself stands for द्य
  for (const pair of line.replace('|| ', '|\u0000 ').split('|')) {
    const [from, ...to] = pair.split(' ');
    map.set(from === '\u0000' ? '|' : from, to.join(' '));
  }
const LONGEST = 3;

const C = '[\u0915-\u0939\u0958-\u095f]\u093c?';
const CLUSTER = `(?:${C}्)*${C}`;
const MATRA = '[\u093e-\u094c\u0901-\u0903]*';

const RULES: [RegExp, string][] = [
  // f is typed before the letter, but the matra belongs after it
  [new RegExp(`f(a?)(${CLUSTER}(?:्र|्य)*)`, 'gu'), '$2ि$1'],
  [/ि(्(?:[रय]))/gu, '$1ि'],
  // Z is the र above, typed after its letter and matras
  [new RegExp(`(${CLUSTER})(${MATRA})Z(${MATRA})`, 'gu'), 'र्$1$2$3'],
];

export function krutiToUnicode(text: string) {
  let out = '';
  const src = text
    .replace(/±/g, 'Za').replace(/Æ/g, 'fZ').replace(/Ç/g, 'fa').replace(/É/g, 'fZa').replace(/Ê/g, 'hZ').replace(/\u00a0/g, ' ')
    // Word turns typed quotes into curly ones, which stand for the same letters
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
  for (let i = 0; i < src.length; ) {
    let n = LONGEST;
    while (n && !map.has(src.slice(i, i + n))) n--;
    // f must stay in front of its letter until the rules below
    if (src[i] === 'f' || src[i] === 'Z' || !n) out += src[i++];
    else { out += map.get(src.slice(i, i + n)); i += n; }
  }
  // "a" was turned into ं already, so put it after the matra
  out = out.replace(/fZ?ं/gu, (m) => (m.includes('Z') ? 'fZa' : 'fa'));
  out = out.replace(new RegExp(`fZ(a?)(${CLUSTER})`, 'gu'), 'र्$2ि$1');
  for (const [from, to] of RULES) out = out.replace(from, to);
  return out
    .replace(/a/g, 'ं')
    // The ्र under a round letter, typed after the matra
    .replace(/([\u093e-\u094c]*)ª/gu, '्र$1')
    .replace(/ाॅ/g, 'ॉ').replace(/आॅ/g, 'ऑ').replace(/([ाीोौ])े/g, (_, m) => (m === 'ा' ? 'ो' : m)).replace(/ेो/g, 'ो')
    .replace(/ाे/g, 'ो').replace(/ाै/g, 'ौ').replace(/ेा/g, 'ो').replace(/अा/g, 'आ').replace(/ंि/g, 'िं')
    .replace(/([ंँ])([ािीुूृेैोौॉ])/g, '$2$1')
    .replace(/([ािीुूृेैोौंः])\1+/g, '$1')
    .replace(/्([ािीुूेैोौ])/g, '$1')
    .replace(/(\d)\.(?=\s*$)/g, '$1.')
    .normalize('NFC');
}
