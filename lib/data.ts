import 'server-only';
import { query } from './db';
import type { Case, Payment } from './types';

export async function getCases(): Promise<Case[]> {
  const [cases, payments] = await Promise.all([
    query(`select id, name, case_date::text as date, total_amount::float8 as total, description,
                  promised_on::text as promised
           from cases where deleted_at is null order by id desc`),
    query(`select id, case_id as "caseId", amount::float8 as amount, paid_on::text as date, note
           from payments where deleted_at is null order by paid_on desc, id desc`),
  ]);
  const byCase = new Map<number, Payment[]>();
  for (const p of payments as Payment[]) {
    const list = byCase.get(p.caseId);
    if (list) list.push(p);
    else byCase.set(p.caseId, [p]);
  }
  return cases.map((c) => {
    const list = byCase.get(c.id) ?? [];
    const received = Math.round(list.reduce((sum, p) => sum + p.amount, 0) * 100) / 100;
    return {
      ...c,
      payments: list,
      received,
      pending: Math.max(0, Math.round((c.total - received) * 100) / 100),
    } as Case;
  });
}
