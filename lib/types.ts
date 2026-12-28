export type Payment = { id: number; caseId: number; amount: number; date: string; note: string };

/** A court date */
export type Hearing = {
  id: number;
  caseId: number;
  date: string;
  court: string;
  purpose: string;
  outcome: string;
  /** True once he has written what happened */
  closed: boolean;
};

export type Case = {
  /** Also the serial number shown in the app. Never reused. */
  id: number;
  name: string;
  date: string;
  total: number;
  description: string;
  /** The day the next payment is promised, or null */
  promised: string | null;
  payments: Payment[];
  /** Latest date first */
  hearings: Hearing[];
  received: number;
  pending: number;
};

export type Deleted = { kind: Kind; id: number; title: string; detail: string };
export type Kind = 'case' | 'payment' | 'hearing';

export type Done = { ok: true } | { ok: false; error: string };
export type Result = { ok: true; cases: Case[]; id?: number } | { ok: false; error: string };
