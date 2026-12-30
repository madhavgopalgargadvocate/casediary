import 'server-only';
import { cookies } from 'next/headers';
import type { Lang, Theme } from './i18n';

/** The language and colours chosen on this phone. No theme means as the phone itself is set. */
export async function getLook(): Promise<{ lang: Lang; theme: Theme }> {
  const jar = await cookies();
  const theme = jar.get('theme')?.value;
  return { lang: jar.get('lang')?.value === 'hi' ? 'hi' : 'en', theme: theme === 'dark' || theme === 'light' ? theme : '' };
}
