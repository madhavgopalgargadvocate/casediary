'use client';

import { useActionState, useRef } from 'react';
import { login } from '../actions';

export function LoginForm() {
  const [state, action, busy] = useActionState(login, null);
  const length = useRef(0);
  return (
    <form action={action}>
      {/* Lets the iPhone save the PIN and fill it with Face ID */}
      <input type="text" name="username" autoComplete="username" defaultValue="Case Diary" className="sr" tabIndex={-1} aria-hidden="true" readOnly />
      <label htmlFor="pin">Enter your 6-digit PIN</label>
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
      <button className="button">Open</button>
      <p id="pin-message" role="alert">{busy ? 'Opening…' : state?.error}</p>
    </form>
  );
}
