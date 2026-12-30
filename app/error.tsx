'use client';

import { setLang, tr } from '@/lib/i18n';

export default function ErrorPage({ reset }: { reset: () => void }) {
  if (typeof document !== 'undefined') setLang(document.documentElement.lang === 'hi' ? 'hi' : 'en');
  return (
    <main className="login">
      <h1>{tr('Could not open your cases')}</h1>
      <p>{tr('Your entries are safe. Check the internet connection, then try again.')}</p>
      <button className="button light" onClick={reset}>{tr('Try again')}</button>
    </main>
  );
}
