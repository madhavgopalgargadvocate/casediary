'use client';

import { own } from '@/lib/names';
import { tr } from '@/lib/i18n';
import { useContext } from 'react';
import { longDate, promiseWhen, today } from '@/lib/format';
import { isStar } from '@/lib/load';
import type { Case, Hearing, Result } from '@/lib/types';
import { NextForm } from './Forms';
import { Icon, Room } from './ui';

export type RowActions = {
  send: (change: () => Promise<Result>, done: (id?: number) => void) => Promise<string | null>;
  onOpen: (id: number) => void;
  onClose: (c: Case, h: Hearing) => void;
  onNext: (day: string) => void;
};

/** One court date that is still open. When it has come, its next date is entered right here. */
export function DateRow({ c, h, cases, send, onOpen, onClose, onNext }: { c: Case; h: Hearing; cases: Case[] } & RowActions) {
  const now = today();
  const { stars } = useContext(Room);
  return (
    <li>
      <button onClick={() => onOpen(c.id)}>
        <span>
          <b>{own(c.name)}</b>
          <small><span className={h.date < now ? 'warn' : undefined}>{h.date < now ? '' : `${promiseWhen(h.date, now)} · `}{longDate(h.date)}</span></small>
          <small>{[own(h.court), isStar(stars, h.purpose) ? `★ ${own(h.purpose)}` : own(h.purpose)].filter(Boolean).join(' · ')}</small>
          {h.source === 'ecourts' && <small>{tr('From eCourts')}</small>}
        </span>
        {h.date > now && <span className="end"><Icon name="forward" size={18} /></span>}
      </button>
      {h.date <= now && <button className="chip" onClick={() => onClose(c, h)} aria-label={tr('After court: {0}', own(c.name))}>{tr('After court')}</button>}
      {h.date <= now && <NextForm cases={cases} of={c} item={h} send={send} onSaved={onNext} />}
    </li>
  );
}
