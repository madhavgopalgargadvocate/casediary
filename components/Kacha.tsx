'use client';

import { tr, trn } from '@/lib/i18n';
import { useState } from 'react';
import { saveNote } from '@/app/actions';
import { inText } from '@/lib/find';
import { longDate, today } from '@/lib/format';
import type { Note, Result } from '@/lib/types';
import { newKey } from './Forms';
import { Mic } from './Mic';
import { Field, Icon, Sheet } from './ui';

/** His rough notes, newest day first. His own words, so they are never put into Hindi letters. Staff only read them. */
export function Kacha({ notes, staff, onNote, onHide }: { notes: Note[]; staff: boolean; onNote: (note?: Note) => void; onHide: () => void }) {
  const [search, setSearch] = useState('');
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = notes.filter((n) => inText(words, `${n.text} ${longDate(n.date)}`.toLowerCase()));
  const days = [...new Set(shown.map((n) => n.date))];
  return (
    <>
      {notes.length > 0 && (
        <div className="search">
          <Icon name="search" size={20} />
          <Mic><input type="search" placeholder={tr('Search notes')} aria-label={tr('Search notes')} value={search}
            onChange={(e) => setSearch(e.target.value)} enterKeyHint="search" autoComplete="off" /></Mic>
        </div>
      )}
      <section className="block">
        <div className="heading due-heading">
          <h2>{trn(notes.length, '{0} note', '{0} notes')}</h2>
          {!staff && <span className="chips">
            <button className="chip" onClick={() => onNote()}><Icon name="plus" size={18} />{tr('New note')}</button>
            <button className="chip" onClick={onHide}><Icon name="eyeOff" size={18} />{tr('Hide')}</button>
          </span>}
        </div>
        <p className="soft">{staff ? tr('You can read these notes. Only the owner can change them.') : tr('Staff can read these notes, but not change them.')}</p>
      </section>
      {days.map((day) => (
        <section className="block" key={day}>
          <h2>{longDate(day)}</h2>
          <ul className="rows notes">
            {shown.filter((n) => n.date === day).map((n) => (
              <li key={n.id}>{staff ? <p>{n.text}</p> : <button onClick={() => onNote(n)}><span>{n.text}</span><Icon name="edit" size={18} /></button>}</li>
            ))}
          </ul>
        </section>
      ))}
      {!shown.length && <p className="nothing">{notes.length ? tr('No note matches “{0}”.', search) : staff ? tr('No notes yet.') : tr('Write anything rough here: a reminder, a point for arguments, a phone number.')}</p>}
    </>
  );
}

export function NoteSheet({ note, send, onClose, onDelete, onSaved }: {
  note?: Note;
  send: (change: () => Promise<Result>, done: () => void) => Promise<string | null>;
  onClose: () => void;
  onDelete: () => void;
  onSaved: () => void;
}) {
  const [key] = useState(newKey);
  const [text, setText] = useState(note?.text ?? '');
  const [date, setDate] = useState(note?.date ?? today());
  return (
    <Sheet title={note ? tr('Edit note') : tr('New note')} onClose={onClose}
      onSave={async () => (!text.trim() ? tr('Write the note.') : !date ? tr('Choose a date.') : send(() => saveNote({ id: note?.id, key, text, date }), onSaved))}>
      <Field label={tr('Note')}>
        <textarea rows={9} value={text} onChange={(e) => setText(e.target.value)} maxLength={10000} autoFocus={!note} />
      </Field>
      <Field label={tr('Date')}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      {note && <button type="button" className="delete" onClick={onDelete}><Icon name="trash" size={20} />{tr('Delete note')}</button>}
    </Sheet>
  );
}
