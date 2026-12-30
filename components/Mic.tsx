'use client';

import { useEffect, useRef, useState } from 'react';
import { getLang, tr, type Lang } from '@/lib/i18n';
import { fit, type FieldKind } from '@/lib/speech';
import { Icon } from './ui';

type Heard = { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> };
type Listener = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: Heard) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
};
type Input = HTMLInputElement | HTMLTextAreaElement;

const maker = () => {
  const w = window as unknown as Record<string, (new () => Listener) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/** Only one field listens at a time */
let current: (() => void) | null = null;

const speakLang = (): Lang => {
  const kept = localStorage.getItem('speak');
  return kept === 'hi' || kept === 'en' ? kept : getLang();
};

const kindOf = (input: Input): FieldKind =>
  input.closest('.amount-input') ? 'amount' : input.type === 'tel' ? 'phone' : input.type === 'search' ? 'search'
    : input.tagName === 'TEXTAREA' ? 'text' : input.getAttribute('autocapitalize') === 'words' ? 'name' : 'line';

/** Writes as if it was typed, so the field's own checks run */
function write(input: Input, value: string) {
  const proto = input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Puts a microphone in the text field inside it. Tap, speak, and the words appear while speaking. */
export function Mic({ children, off }: { children: React.ReactNode; off?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const ear = useRef<Listener | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const spoken = useRef('');
  const [can, setCan] = useState(false);
  const [on, setOn] = useState(false);
  const [lang, setLang] = useState<Lang>('en');
  const [note, setNote] = useState('');

  const find = () => box.current?.querySelector<Input>('input:not([type]), input[type=text], input[type=search], input[type=tel], textarea') ?? null;
  // A field can turn from a list into a text box, so this looks again every time
  useEffect(() => { setCan(!off && !!maker() && !!find()); });
  useEffect(() => () => { clearTimeout(timer.current); ear.current?.abort(); }, []);

  function stop() {
    clearTimeout(timer.current);
    ear.current?.stop();
    setOn(false);
  }

  function start(l: Lang) {
    const input = find();
    const Make = maker();
    if (!input || !Make) return;
    current?.();
    ear.current?.abort();
    const kind = kindOf(input);
    // Speaking again puts right what was heard before. Typed text is kept.
    const before = kind === 'line' || kind === 'name' || kind === 'text' ? (input.value === spoken.current ? '' : input.value.trimEnd()) : '';
    const listener = new Make();
    ear.current = listener;
    let any = false;
    const wait = (ms: number) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => { listener.stop(); }, ms);
    };
    listener.lang = l === 'hi' ? 'hi-IN' : 'en-IN';
    listener.interimResults = true;
    // Long texts may have pauses. Android repeats itself in this mode.
    listener.continuous = kind === 'text' && !/Android/.test(navigator.userAgent);
    listener.onresult = (e) => {
      if (ear.current !== listener) return;
      const heard = Array.from(e.results, (r) => r[0].transcript.trim()).join(' ');
      const value = fit(heard, kind);
      if (!value) return;
      any = true;
      const full = before ? `${before} ${value}` : value;
      write(input, full);
      spoken.current = input.value || full;
      wait(kind === 'text' ? 3500 : 2200);
    };
    listener.onerror = (e) => {
      if (ear.current !== listener || e.error === 'aborted') return;
      setNote(
        e.error === 'not-allowed' ? tr('Allow the microphone for this app, then tap again.')
          : e.error === 'network' ? tr('Speaking needs the internet. Check the connection.')
            : e.error === 'no-speech' ? tr('Nothing was heard. Tap and speak again.')
              : tr('Speaking does not work here. Tap the box and use the mic on the keyboard.'),
      );
      any = true;
    };
    listener.onend = () => {
      if (ear.current !== listener) return;
      clearTimeout(timer.current);
      ear.current = null;
      setOn(false);
      if (!any) setNote(tr('Nothing was heard. Tap and speak again.'));
      else spoken.current = input.value;
    };
    setNote('');
    setLang(l);
    setOn(true);
    current = () => { if (ear.current === listener) { listener.abort(); ear.current = null; clearTimeout(timer.current); setOn(false); } };
    try {
      listener.start();
      wait(9000);
    } catch {
      setOn(false);
      setNote(tr('Speaking does not work here. Tap the box and use the mic on the keyboard.'));
    }
  }

  const choose = (l: Lang) => { localStorage.setItem('speak', l); start(l); };

  return (
    <div className="mic-box">
      <div className={can ? 'mic-in' : undefined} ref={box}>
        {children}
        {can && <button type="button" className="mic" aria-label={on ? tr('Stop') : tr('Speak')} aria-pressed={on} onClick={() => (on ? stop() : start(speakLang()))}><Icon name="mic" size={22} /></button>}
      </div>
      {on && (
        <div className="hearing" role="status">
          <span>{tr('Listening… speak now')}</span>
          <span className="switch">
            <button type="button" lang="hi" aria-pressed={lang === 'hi'} onClick={() => choose('hi')}>हिन्दी</button>
            <button type="button" lang="en" aria-pressed={lang === 'en'} onClick={() => choose('en')}>English</button>
          </span>
        </div>
      )}
      {!on && note && <p className="hearing-note" role="status">{note}</p>}
    </div>
  );
}
