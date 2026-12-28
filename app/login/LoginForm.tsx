'use client';

import { useActionState } from 'react';
import { login } from '../actions';

export function LoginForm() {
  const [state, action, busy] = useActionState(login, null);
  return (
    <form action={action}>
      {/* Lets the iPhone save the PIN and fill it with Face ID */}
      <input type="text" name="username" autoComplete="username" defaultValue="Case Ledger" className="sr" tabIndex={-1} aria-hidden="true" readOnly />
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
          if (e.target.value.length === 6) e.target.form?.requestSubmit();
        }}
      />
      <p id="pin-message" role="alert">{busy ? 'Opening…' : state?.error}</p>
    </form>
  );
}
