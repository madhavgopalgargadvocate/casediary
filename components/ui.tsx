'use client';

import { tr } from '@/lib/i18n';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Hearing } from '@/lib/types';
import { Mic } from './Mic';
import { groupDigits, inWords, parseAmount, rupees } from '@/lib/format';

export const HideAmounts = createContext(false);
/** Signed in as staff. The server has already left the money out, so this only tidies the screens. */
export const Staff = createContext(false);

/** The courts to choose from, A to Z */
export const Courts = createContext<string[]>([]);
/** The number he gave a court, by its name in small letters. It sets the order in the Diary and on paper. */
export const CourtNos = createContext<Record<string, number>>({});
/** The purposes to choose from, A to Z */
export const Purposes = createContext<string[]>([]);

/** The important purposes, and the question before a day gets too many of them */
export const Room = createContext<{
  stars: string[];
  /** True when the court date may be saved. `old` is the one being changed. */
  ask: (day: string, purpose: string, old?: Pick<Hearing, 'id' | 'date' | 'purpose'>) => Promise<boolean>;
}>({ stars: [], ask: async () => true });

export function Money({ value }: { value: number }) {
  return useContext(HideAmounts) ? (
    <span className="money" aria-label={tr('Amount hidden')}>₹&#8202;•••••</span>
  ) : (
    <span className="money">{rupees(value)}</span>
  );
}

/** The big number on the red block. Shrinks for long amounts, so it always fits on one line. */
export function HeroAmount({ value }: { value: number }) {
  return (
    <p className="hero-number" style={{ '--chars': rupees(value).length } as React.CSSProperties}>
      <Money value={value} />
    </p>
  );
}

export function Meter({ received, total }: { received: number; total: number }) {
  const share = total ? Math.min(1, received / total) : 0;
  return (
    <div className="meter" role="img" aria-label={tr('{0}% received', Math.floor(share * 100))}>
      <span style={{ width: `${share * 100}%` }} />
    </div>
  );
}

export function ReceivedOf({ received, total }: { received: number; total: number }) {
  const [before, between, after] = tr('{0} received of {1}', '\u0001', '\u0002').split(/\u0001|\u0002/);
  const first = tr('{0} received of {1}').indexOf('{0}') < tr('{0} received of {1}').indexOf('{1}');
  return <>{before}<Money value={first ? received : total} />{between}<Money value={first ? total : received} />{after}</>;
}

/** Text with **bold** words in it */
export const Rich = ({ text }: { text: string }) => tr(text).split('**').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part));

const paths = {
  plus: 'M12 5v14M5 12h14',
  mic: 'M12 3.500a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3zM5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3',
  book: 'M12 6.500C10 5 7 4.500 3.500 4.500v14c3.500 0 6.500.500 8.500 2 2-1.500 5-2 8.500-2v-14c-3.500 0-6.500.500-8.500 2zM12 6.500v14',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  back: 'M15 5l-7 7 7 7',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l4.5 4.5',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z',
  eyeOff: 'M4 4l16 16M9.9 5.7A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.6M6.3 7.5A15.6 15.6 0 0 0 2.5 12S6 18.5 12 18.5a9.300 9.300 0 0 0 4.600-1.200',
  cases: 'M5 4h14v16H5zM9 4v16M12 9h4M12 13h4',
  filter: 'M4 6h16M7 12h10M10 18h4',
  overview: 'M5 20v-7M12 20V5M19 20v-10',
  star: 'M12 4l2.500 5.100 5.500.800-4 3.900 1 5.500-5-2.600-5 2.600 1-5.500-4-3.900 5.500-.800z',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  chat: 'M4 20l1.300-4A8 8 0 1 1 8.200 18.800z',
  calendar: 'M5 6h14v14H5zM5 10.500h14M9 3.500V8M15 3.500V8',
  diary: 'M5 5.500h14V20H5zM5 10h14M9 3v4M15 3v4M9 14.500l2 2 4-4',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM9 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  edit: 'M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM13.500 7l3.500 3.500',
  trash: 'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10.500 11v5.500M13.500 11v5.500',
  phone: 'M6 4h3l1.500 4.500L8.500 10a11 11 0 0 0 5.500 5.500l1.500-2L20 15v3a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2z',
  file: 'M7 3.500h7l4 4V20.500H7zM14 3.500V8h4',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.500v2.500H14zM18 18h2v2h-2zM18.500 14H20M14 19.500V20',
  share: 'M12 15V4M8 7.500L12 3.500l4 4M6 11H5v9.500h14V11h-1',
  copy: 'M8 8h11v12H8zM5 16V4h11',
  forward: 'M9 5l7 7-7 7',
  print: 'M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z',
  download: 'M12 4v11M7.500 11l4.500 4.500 4.500-4.500M5 20h14',
};

export function Icon({ name, size = 24 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  );
}

/** An iPhone-style sheet. Save sits at the top, so the keyboard never covers it. */
export function Sheet(props: {
  title: string;
  onClose: () => void;
  onSave: () => Promise<string | null>;
  saveLabel?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    ref.current?.showModal();
    // Without a field to type in, the browser would highlight Cancel.
    if (document.activeElement?.tagName === 'BUTTON') ref.current?.focus();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError('');
    const problem = await props.onSave();
    saving.current = false;
    if (problem === null) return; // the parent has closed this sheet
    setBusy(false);
    setError(problem);
  }

  return (
    <dialog ref={ref} className="sheet" tabIndex={-1} aria-labelledby="sheet-title"
      onCancel={(e) => { e.preventDefault(); if (!saving.current) props.onClose(); }}>
      <form onSubmit={submit} onInput={() => setError('')} noValidate>
        <header>
          <button type="button" className="text-button" onClick={props.onClose} disabled={busy}>{tr('Cancel')}</button>
          <h2 id="sheet-title">{props.title}</h2>
          <button type="submit" className="text-button strong" disabled={busy}>{busy ? tr('Saving…') : props.saveLabel ?? tr('Save')}</button>
        </header>
        <div className="sheet-body">
          <p className="form-error" role="alert">{error}</p>
          {props.children}
        </div>
      </form>
    </dialog>
  );
}

/** Asks before something is removed or ended. */
export function Confirm(props: { title: string; text: string; action: string; onYes: () => void; onNo: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    ref.current?.focus();
  }, []);
  return (
    <dialog ref={ref} className="confirm" role="alertdialog" tabIndex={-1} aria-labelledby="confirm-title"
      aria-describedby="confirm-text" onCancel={(e) => { e.preventDefault(); props.onNo(); }}>
      <h2 id="confirm-title">{props.title}</h2>
      <p id="confirm-text">{props.text}</p>
      <button className="button" onClick={props.onYes}>{props.action}</button>
      <button className="button quiet" onClick={props.onNo}>{tr('Cancel')}</button>
    </dialog>
  );
}

export function Field({ label, hint, quiet, children }: {
  label: string;
  hint?: React.ReactNode;
  /** Without the microphone */
  quiet?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="field">
      <Mic off={quiet}>
        <label>
          <span>{label}</span>
          {children}
        </label>
      </Mic>
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

/** Adds commas while typing and says the size in words, so an extra zero is easy to spot. */
export function AmountField(props: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  autoFocus?: boolean;
  children?: React.ReactNode;
}) {
  const words = inWords(parseAmount(props.value) || 0);
  return (
    <Field label={props.label} hint={<><span className="words">{words && `= ${words}`}</span>{props.children}</>}>
      <div className="amount-input">
        <b aria-hidden="true">₹</b>
        <input
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          autoFocus={props.autoFocus}
          value={props.value}
          onChange={(e) => {
            const input = e.target;
            // Keep the cursor beside the same digit after commas move.
            const before = input.value.slice(0, input.selectionStart ?? 0).replace(/[^\d.]/g, '').length;
            const next = groupDigits(input.value);
            props.onChange(next);
            requestAnimationFrame(() => {
              let at = 0;
              for (let seen = 0; at < next.length && seen < before; at++) if (next[at] !== ',') seen++;
              if (document.activeElement === input) input.setSelectionRange(at, at);
            });
          }}
        />
      </div>
    </Field>
  );
}
