import { hindi } from './hindi.ts';

export type Lang = 'en' | 'hi';
export type Theme = '' | 'light' | 'dark';

let lang: Lang = 'en';

/** Set once at the top of the screen, before anything on it is drawn. On the server only the screens use it. */
export const setLang = (l: Lang) => { lang = l; };
export const getLang = () => lang;

type Value = string | number | false | null | undefined;

/** The text in the chosen language. The English text itself is the key, and {0}, {1} take the values. */
export function tr(text: string, ...values: Value[]) {
  const own = lang === 'hi' ? hindi[text] ?? text : text;
  return values.length ? own.replace(/\{(\d)\}/g, (_, i) => String(values[i] || values[i] === 0 ? values[i] : '')) : own;
}

/** For one and for many. {0} is the number itself. */
export const trn = (n: number, one: string, many: string, ...more: Value[]) => tr(n === 1 ? one : many, n.toLocaleString('en-IN'), ...more);
