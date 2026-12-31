import { own } from '@/lib/names';
import { tr } from '@/lib/i18n';
import { useContext } from 'react';
import { CourtNos, Courts } from './ui';

export function Pick({ label, value, options, onChange }: {
  label: string;
  value: string;
  /** Value and text. The first one means no filter. */
  options: [string, string][];
  onChange: (value: string) => void;
}) {
  return (
    <select aria-label={label} className={value === options[0][0] ? undefined : 'on'} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
    </select>
  );
}

/** '' for every court, '-' for no court yet, or a court's name */
export function CourtPick({ value, onChange }: { value: string; onChange: (court: string) => void }) {
  const courts = useContext(Courts);
  return <Pick label={tr('Court')} value={value} onChange={onChange} options={[['', tr('All courts')], ...courts.map((c): [string, string] => [c, own(c)]), ['-', tr('Court not entered')]]} />;
}

/** Courts in his own order: by their number, then those without one A to Z, and no court at the end */
export function useCourtOrder() {
  const nos = useContext(CourtNos);
  const no = (court: string) => nos[court.toLowerCase()] ?? Infinity;
  return {
    label: Object.keys(nos).length ? tr('Court by serial no.') : tr('Court A to Z'),
    compare: (a: string, b: string) => {
      if (!a || !b) return a ? -1 : b ? 1 : 0;
      const x = no(a), y = no(b);
      return x === y ? a.localeCompare(b) : x - y;
    },
  };
}

/** A court that was renamed or removed no longer filters anything. */
export const courtNow = (court: string, courts: string[]) => (court === '-' || courts.includes(court) ? court : '');

export const inCourt = (own: string, court: string) =>
  !court || (court === '-' ? !own : own.toLowerCase() === court.toLowerCase());
