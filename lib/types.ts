export type Payment = { id: number; caseId: number; amount: number; date: string; note: string };

export type Case = {
  /** Also the serial number shown in the app. Never reused. */
  id: number;
  name: string;
  date: string;
  total: number;
  description: string;
  payments: Payment[];
  received: number;
  pending: number;
};

export type Result = { ok: true; cases: Case[]; id?: number } | { ok: false; error: string };
