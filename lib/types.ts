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
  /** 'ecourts' when filled in from there */
  source: string;
};

/** A photo or PDF kept with a case */
export type CaseFile = { id: number; caseId: number; name: string; type: string; size: number; date: string };

export type Case = {
  /** Fixed for good, and used in addresses. People see `no` instead. */
  id: number;
  /** The serial number, 1 for the oldest case. Closes up when a case is deleted. 0 for staff. */
  no: number;
  name: string;
  date: string;
  /** 0 until the amount is entered */
  total: number;
  description: string;
  /** The day the next payment is promised, or null */
  promised: string | null;
  clientName: string;
  /** Digits with the country code, such as 919876543210, or empty */
  mobile: string;
  /** Extra numbers. Messages use the first one. */
  mobile2: string;
  mobile3: string;
  /** Whose numbers they are, in the same order. Empty or missing when not entered. */
  mobileNames: string[];
  caseNo: string;
  /** Its own, or else the one of its latest court date */
  court: string;
  /** 16 letters and digits, or empty */
  cnr: string;
  /** Day of the last eCourts check, or null */
  ecourtsOn: string | null;
  /** The next date eCourts gave, which may differ from the diary */
  ecourtsNext: string | null;
  ecourtsPurpose: string;
  ecourtsStatus: string;
  /** Why the last check gave no answer */
  ecourtsNote: string;
  payments: Payment[];
  /** Latest date first */
  hearings: Hearing[];
  /** Newest first */
  files: CaseFile[];
  received: number;
  pending: number;
};

export type Deleted = { kind: Kind; id: number; title: string; date: string; amount: number | null };
export type Kind = 'case' | 'payment' | 'hearing' | 'file' | 'ruling' | 'note';

/** A rough note of the kacha diary */
export type Note = { id: number; date: string; text: string };

/** Staff see cases, court dates and papers, but nothing about money. */
export type Role = 'owner' | 'staff';

export type Done = { ok: true } | { ok: false; error: string };
export type Result = { ok: true; cases: Case[]; courts?: string[]; courtNos?: Record<string, number>; purposes?: string[]; stars?: string[]; notes?: Note[]; id?: number } | { ok: false; error: string };

/** A Word file of rulings, without its text */
export type RulingFile = { id: number; name: string; entries: number; date: string };
