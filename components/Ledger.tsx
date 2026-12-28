'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { calendarLink, refresh, setDeleted } from '@/app/actions';
import { hourNow } from '@/lib/format';
import type { Case, Payment, Result } from '@/lib/types';
import { CaseDetail } from './CaseDetail';
import { CasesTab } from './CasesTab';
import { CaseSheet, PaymentSheet, PromiseSheet } from './Forms';
import { Overview } from './Overview';
import { HideAmounts, Icon } from './ui';

type Open =
  | { sheet: 'case'; item?: Case }
  | { sheet: 'payment'; of: Case; item?: Payment }
  | { sheet: 'promise'; of: Case }
  | null;

type Toast = { text: string; undo?: () => void; n: number } | null;

const greeting = () => {
  const h = hourNow();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

export function Ledger({ initial, owner }: { initial: Case[]; owner: string }) {
  const [cases, setCases] = useState(initial);
  const [open, setOpen] = useState<Open>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [hidden, setHidden] = useState(false);

  // The address holds the current screen, so the iPhone's swipe-back works.
  const params = useSearchParams();
  const tab = params.get('tab') === 'overview' ? 'overview' : 'cases';
  const current = cases.find((c) => c.id === Number(params.get('case')));
  const listScroll = useRef(0);
  const pushed = useRef(false);

  const tabUrl = tab === 'overview' ? '/?tab=overview' : '/';
  function openCase(id: number) {
    listScroll.current = window.scrollY;
    pushed.current = true;
    window.history.pushState(null, '', `${tabUrl}${tab === 'overview' ? '&' : '?'}case=${id}`);
  }
  function closeCase() {
    if (pushed.current) window.history.back();
    else window.history.replaceState(null, '', tabUrl);
    pushed.current = false;
  }
  function showTab(next: 'cases' | 'overview') {
    window.history.replaceState(null, '', next === 'overview' ? '/?tab=overview' : '/');
    window.scrollTo(0, 0);
  }

  const currentId = current?.id;
  useLayoutEffect(() => {
    window.scrollTo(0, currentId ? 0 : listScroll.current);
  }, [currentId]);

  useEffect(() => {
    setHidden(localStorage.getItem('hide-amounts') === '1');
    // An app left open for days must not show old figures.
    const onShow = () => {
      if (document.visibilityState === 'visible')
        refresh().then((r) => r?.ok && setCases(r.cases)).catch(() => {});
    };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 7000 : 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const say = (text: string, undo?: () => void) => setToast({ text, undo, n: Date.now() });

  async function send(change: () => Promise<Result>, done: (id?: number) => void) {
    try {
      const r = await change();
      if (!r) return null; // signed out, the PIN screen is opening
      if (!r.ok) return r.error;
      setCases(r.cases);
      done(r.id);
      return null;
    } catch {
      return 'Not saved. Check the internet connection and try again.';
    }
  }

  async function remove(kind: 'case' | 'payment', id: number) {
    setOpen(null);
    const error = await send(() => setDeleted(kind, id, true), () => {
      if (kind === 'case') closeCase();
      say(kind === 'case' ? 'Case deleted' : 'Payment deleted', async () => {
        const problem = await send(() => setDeleted(kind, id, false), () => say('Restored'));
        if (problem) say(problem);
      });
    });
    if (error) say(error);
  }

  async function addToCalendar(id: number) {
    try {
      const link = await calendarLink(id);
      if (link) window.location.assign(link);
    } catch {
      say('Could not open the calendar. Check the internet connection.');
    }
  }

  const toggleHidden = () => {
    localStorage.setItem('hide-amounts', hidden ? '0' : '1');
    setHidden(!hidden);
  };

  const close = () => setOpen(null);

  return (
    <HideAmounts value={hidden}>
      <header className="topbar">
        {current ? (
          <button className="text-button" onClick={closeCase}><Icon name="back" />{tab === 'overview' ? 'Overview' : 'Cases'}</button>
        ) : (
          <div>
            <p suppressHydrationWarning>{greeting()}{owner && `, ${owner.split(' ')[0]}`}</p>
            <h1>{tab === 'overview' ? 'Overview' : 'Cases'}</h1>
          </div>
        )}
        <span className="topbar-end">
          <button className="icon-button" onClick={toggleHidden} aria-pressed={hidden} aria-label="Hide amounts">
            <Icon name={hidden ? 'eyeOff' : 'eye'} />
          </button>
          {current && <button className="text-button" onClick={() => setOpen({ sheet: 'case', item: current })}>Edit</button>}
        </span>
      </header>

      <main>
        {current ? (
          <CaseDetail item={current}
            onAddPayment={() => setOpen({ sheet: 'payment', of: current })}
            onPromise={() => setOpen({ sheet: 'promise', of: current })}
            onCalendar={() => addToCalendar(current.id)}
            onEditPayment={(item) => setOpen({ sheet: 'payment', of: current, item })} />
        ) : tab === 'overview' ? (
          <Overview cases={cases} owner={owner} onOpen={openCase} />
        ) : null}
        {/* Stays mounted, so the search text survives opening a case */}
        <div hidden={!!current || tab !== 'cases'}>
          <CasesTab cases={cases} onOpen={openCase} onAdd={() => setOpen({ sheet: 'case' })} />
        </div>
      </main>

      {!current && (
        <nav className="tabbar" aria-label="Main">
          <button aria-current={tab === 'cases' ? 'page' : undefined} onClick={() => showTab('cases')}>
            <Icon name="cases" />Cases
          </button>
          <button className="add" onClick={() => setOpen({ sheet: 'case' })} aria-label="New case"><Icon name="plus" size={28} /></button>
          <button aria-current={tab === 'overview' ? 'page' : undefined} onClick={() => showTab('overview')}>
            <Icon name="overview" />Overview
          </button>
        </nav>
      )}

      <div className={current ? 'toast low' : 'toast'} role="status">
        {toast && (
          <div key={toast.n}>
            {toast.text}
            {toast.undo && <button onClick={() => { setToast(null); toast.undo?.(); }}>Undo</button>}
          </div>
        )}
      </div>

      {open?.sheet === 'case' && (
        <CaseSheet item={open.item} send={send} onClose={close}
          onDelete={() => open.item && remove('case', open.item.id)}
          onSaved={(id) => {
            close();
            say('Case saved');
            if (!open.item && id) openCase(id);
          }} />
      )}
      {open?.sheet === 'payment' && (
        <PaymentSheet of={open.of} item={open.item} send={send} onClose={close}
          onDelete={() => open.item && remove('payment', open.item.id)}
          onSaved={() => { close(); say('Payment saved'); }} />
      )}
      {open?.sheet === 'promise' && (
        <PromiseSheet of={open.of} send={send} onClose={close}
          onSaved={() => { close(); say('Promised date saved'); }} />
      )}
    </HideAmounts>
  );
}
