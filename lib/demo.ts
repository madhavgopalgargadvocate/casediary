import { randomUUID } from 'node:crypto';
import { addDays, today } from './format';

type Query = (text: string, params?: unknown[]) => Promise<Record<string, any>[]>;

// Made-up cases: [name, days ago, total, description, [amount, days ago, note][]]
const cases: [string, number, number, string, [number, number, string][]][] = [
  ['Sharma Property Dispute', 190, 850000, 'Plot 14, boundary matter. Three stages.', [[250000, 184, 'Advance'], [200000, 121, 'Second stage'], [150000, 52, 'By cheque']]],
  ['Mehta Textiles Recovery', 160, 1250000, 'Recovery from two buyers', [[400000, 155, 'Advance'], [300000, 96, 'Bank transfer']]],
  ['Verma Family Settlement', 128, 375000, '', [[175000, 125, 'Cash'], [200000, 70, 'Final payment']]],
  ['Gupta Builders Agreement', 92, 2200000, 'Agreement drafting and registration', [[700000, 88, 'Advance'], [500000, 33, 'Bank transfer'], [350000, 6, 'UPI']]],
  ['Khan Partnership Matter', 61, 480000, 'Dissolution, waiting for papers', [[120000, 58, 'Advance']]],
  ['Rao Hospital Consultation', 24, 640000, 'Monthly consultation', [[240000, 20, 'Advance'], [100000, 2, 'UPI']]],
  ['Bansal Steel Notice', 9, 310000, 'Notice sent, reply awaited', []],
];

// Court dates: [days from now, court, purpose, what happened][]
const dates: Record<string, [number, string, string, string][]> = {
  'Sharma Property Dispute': [[-34, 'District Court, Room 4', 'Evidence', 'Two witnesses heard'], [0, 'District Court, Room 4', 'Arguments', '']],
  'Mehta Textiles Recovery': [[-1, 'Commercial Court', 'Reply', '']],
  'Gupta Builders Agreement': [[1, 'High Court, Court 12', 'Order', '']],
  'Khan Partnership Matter': [[0, 'District Court, Room 7', 'Appearance', ''], [9, 'District Court, Room 7', 'Evidence', '']],
};

export async function seedDemo(query: Query) {
  const [{ n }] = await query('select count(*)::int as n from cases');
  if (n) return;
  const now = today();
  const promises: Record<string, number> = { 'Khan Partnership Matter': -5, 'Rao Hospital Consultation': 3, 'Mehta Textiles Recovery': 20 };
  for (const [name, ago, total, description, payments] of cases) {
    const [{ id }] = await query(
      'insert into cases (client_key, name, case_date, total_amount, description) values ($1,$2,$3::date,$4,$5) returning id',
      [randomUUID(), name, addDays(now, -ago), total, description],
    );
    if (name in promises)
      await query('update cases set promised_on=$1::date where id=$2', [addDays(now, promises[name]), id]);
    for (const [when, court, purpose, outcome] of dates[name] ?? [])
      await query(
        `insert into hearings (client_key, case_id, hearing_date, court, purpose, outcome, closed)
         values ($1,$2,$3::date,$4,$5,$6::text,$6::text <> '')`,
        [randomUUID(), id, addDays(now, when), court, purpose, outcome],
      );
    for (const [amount, paidAgo, note] of payments)
      await query(
        'insert into payments (client_key, case_id, amount, paid_on, note) values ($1,$2,$3,$4::date,$5)',
        [randomUUID(), id, amount, addDays(now, -paidAgo), note],
      );
  }
}
