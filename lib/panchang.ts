import { Body, MoonPhase, Observer, SearchMoonPhase, SearchRiseSet, SunPosition } from 'astronomy-engine';

// Month names in the North Indian count, where a month ends on the full moon.
const MONTHS = [
  ['Chaitra', 'चैत्र'], ['Vaishakh', 'वैशाख'], ['Jyeshtha', 'ज्येष्ठ'], ['Ashadh', 'आषाढ़'], ['Shravan', 'श्रावण'], ['Bhadrapad', 'भाद्रपद'],
  ['Ashwin', 'आश्विन'], ['Kartik', 'कार्तिक'], ['Margashirsha', 'मार्गशीर्ष'], ['Paush', 'पौष'], ['Magh', 'माघ'], ['Phalgun', 'फाल्गुन'],
];
const TITHIS = [
  ['Pratipada', 'प्रतिपदा'], ['Dwitiya', 'द्वितीया'], ['Tritiya', 'तृतीया'], ['Chaturthi', 'चतुर्थी'], ['Panchami', 'पंचमी'],
  ['Shashthi', 'षष्ठी'], ['Saptami', 'सप्तमी'], ['Ashtami', 'अष्टमी'], ['Navami', 'नवमी'], ['Dashami', 'दशमी'],
  ['Ekadashi', 'एकादशी'], ['Dwadashi', 'द्वादशी'], ['Trayodashi', 'त्रयोदशी'], ['Chaturdashi', 'चतुर्दशी'],
];
const FULL = ['Purnima', 'पूर्णिमा'];
const NEW = ['Amavasya', 'अमावस्या'];

const DELHI = new Observer(28.6139, 77.209, 216);

/** The sign the sun stands in, 0 for Mesha, by the Lahiri ayanamsa used in India */
function sign(at: Date) {
  const years = (at.getTime() - Date.UTC(2000, 0, 1, 12)) / 31557600000;
  const ayanamsa = 23.8531 + (50.2797 / 3600) * years;
  return Math.floor((((SunPosition(at).elon - ayanamsa) % 360) + 360) % 360 / 30);
}

/**
 * The Hindu date of a day, by the tithi at sunrise in New Delhi, as printed calendars have it.
 * Worked out here from the positions of the sun and the moon, so it needs no service and no internet.
 */
export function hinduDate(day: string) {
  const sunrise = SearchRiseSet(Body.Sun, DELHI, 1, new Date(`${day}T00:00:00+05:30`), 1)!.date;
  const phase = MoonPhase(sunrise);
  const tithi = Math.floor(phase / 12); // 0 to 14 bright half, 15 to 29 dark half
  const dark = tithi >= 15;

  // A lunar month is named by the sign the sun is in at its new moon. Two new moons in one sign give an extra month.
  const began = SearchMoonPhase(0, sunrise, -31)!.date;
  const ends = SearchMoonPhase(0, sunrise, 31)!.date;
  const extra = sign(began) === sign(ends);
  const lunar = (sign(began) + 1) % 12;
  const month = MONTHS[dark && !extra ? (lunar + 1) % 12 : lunar];

  // Vikram Samvat changes with the bright half of Chaitra, in March or April.
  const [year, m] = day.split('-').map(Number);
  const samvat = year + (m <= 4 && lunar >= 8 ? 56 : 57);

  const name = tithi === 14 ? FULL : tithi === 29 ? NEW : TITHIS[tithi % 15];
  return {
    hindi: `${extra ? 'अधिक ' : ''}${month[1]} ${dark ? 'कृष्ण' : 'शुक्ल'} ${name[1]}`,
    english: `${extra ? 'Adhik ' : ''}${month[0]} ${dark ? 'Krishna' : 'Shukla'} ${name[0]}`,
    samvat,
  };
}
