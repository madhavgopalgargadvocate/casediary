'use client';

import { setLang, tr, type Lang } from '@/lib/i18n';
import { useActionState, useRef } from 'react';
import { login, saveLook } from '../actions';

export function LoginForm({ lang }: { lang: Lang }) {
  setLang(lang);
  const [state, action, busy] = useActionState(login, null);
  const length = useRef(0);
  const other = lang === 'hi' ? 'en' : 'hi';
  return (
    <form action={action}>
      {/* Lets the iPhone save the PIN and fill it with Face ID */}
      <input type="text" name="username" autoComplete="username" defaultValue="Case Diary" className="sr" tabIndex={-1} aria-hidden="true" readOnly />
      <label htmlFor="pin">{tr('Enter your 6-digit PIN')}</label>
      <input
        id="pin"
        name="pin"
        type="password"
        inputMode="numeric"
        autoComplete="current-password"
        maxLength={6}
        required
        autoFocus
        aria-describedby="pin-message"
        onChange={(e) => {
          e.target.value = e.target.value.replace(/\D/g, '');
          const before = length.current;
          length.current = e.target.value.length;
          // Only when the sixth digit is typed. A PIN the browser fills in arrives all at once,
          // and sending that would log in again right after Log out.
          // The first digits may be typed before the page is ready, so a typed key counts by itself too.
          const key = (e.nativeEvent as InputEvent).inputType === 'insertText';
          if ((before === 5 || key) && length.current === 6) e.target.form?.requestSubmit();
        }}
      />
      <button className="button">{tr('Open')}</button>
      <p id="pin-message" role="alert">{busy ? tr('Opening…') : state?.error && tr(state.error)}</p>
      <button type="button" className="other-language" lang={other} onClick={() => saveLook({ lang: other }).then(() => window.location.reload(), () => {})}>{other === 'hi' ? 'हिन्दी' : 'English'}</button>
    </form>
  );
}
