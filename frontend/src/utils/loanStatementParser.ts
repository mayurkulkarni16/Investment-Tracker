// Parses home-loan statements (HDFC "Statement of Account" layout and similar) and plans how
// to merge them into a loan. Kept free of runtime imports so node tests can load it directly.
import type { HomeLoan, ImportStatementRequest } from '../types';

export type StatementRowKind = 'emi' | 'pre_emi' | 'prepayment' | 'disbursement' | 'other';

export interface ParsedStatementRow {
  postedDate: string; // ISO, when the bank booked it
  date: string; // ISO effective date
  description: string;
  kind: StatementRowKind;
  amount: number;
  negative: boolean; // shown in brackets: a reversal or credit
}

export interface ParsedLoanStatement {
  accountNumber?: string;
  periodFrom?: string;
  periodTo?: string;
  sanctionedAmount?: number;
  interestRate?: number;
  currentEMI?: number;
  disbursedToDate?: number;
  rows: ParsedStatementRow[];
}

const MONTHS: Record<string, string> = {
  JAN: '01', FEB: '02', MAR: '03', APR: '04', MAY: '05', JUN: '06',
  JUL: '07', AUG: '08', SEP: '09', OCT: '10', NOV: '11', DEC: '12',
};
const DATE = String.raw`\d{1,2}[-/ ](?:[A-Za-z]{3}|\d{2})[-/ ]\d{4}`;
const AMOUNT = String.raw`\(?-?[\d,]+(?:\.\d{1,2})?\)?`;
const ROW_RE = new RegExp(String.raw`^(${DATE})\s+(.*?)\s*(${AMOUNT})\s+(${DATE})$`);

export function toISODate(raw: string): string | null {
  const m = raw.trim().match(/^(\d{1,2})[-/ ]([A-Za-z]{3}|\d{2})[-/ ](\d{4})$/);
  if (!m) return null;
  const month = /^\d+$/.test(m[2]) ? m[2] : MONTHS[m[2].toUpperCase()];
  if (!month) return null;
  return `${m[3]}-${month}-${m[1].padStart(2, '0')}`;
}

function parseAmount(raw: string): { amount: number; negative: boolean } {
  const negative = /^\(.*\)$/.test(raw.trim()) || raw.trim().startsWith('-');
  return { amount: Math.abs(parseFloat(raw.replace(/[(),\s-]/g, '')) || 0), negative };
}

export function classifyDescription(description: string): StatementRowKind {
  const s = description.toUpperCase().replace(/[^A-Z]/g, '');
  if (/BOUNCE|RETURN|REVERS|CHARGE|PENAL|FEE|INSURANCE|GST/.test(s)) return 'other';
  if (/PREEMI|PEMI|BROKENPERIOD/.test(s)) return 'pre_emi';
  if (/PREPAY|PARTPAY|PARTPAYMENT|LUMPSUM|PRINCIPALPAY|FORECLOS/.test(s)) return 'prepayment';
  if (/DISB/.test(s)) return 'disbursement';
  if (/EMI|INSTAL/.test(s)) return 'emi';
  return 'other';
}

// Drops the document-number and pay-mode columns that sit before the description.
function cleanDescription(middle: string, tabbed: boolean): string {
  if (tabbed) {
    const cells = middle.split('\t').map(c => c.trim()).filter(Boolean);
    while (cells.length > 1 && (/^\d[\d/-]*$/.test(cells[0]) || /^[A-Z]$/.test(cells[0]))) cells.shift();
    return cells.join(' ');
  }
  const tokens = middle.split(/\s+/).filter(Boolean);
  if (tokens.length > 1 && /\d/.test(tokens[0])) {
    tokens.shift();
    if (tokens.length > 1 && /^[A-Z]$/.test(tokens[0])) tokens.shift();
  }
  return tokens.join(' ');
}

function headerNumber(text: string, re: RegExp): number | undefined {
  const m = text.match(re);
  return m ? parseFloat(m[1].replace(/,/g, '')) : undefined;
}

/** Parses text lines of a statement. Cells within a line may be tab-separated (from the PDF layout). */
export function parseLoanStatementLines(lines: string[]): ParsedLoanStatement {
  const text = lines.map(l => l.replace(/\t/g, ' ')).join('\n');
  const period = text.match(new RegExp(String.raw`PERIOD\s+(${DATE})\s+TO\s+(${DATE})`, 'i'));
  const statement: ParsedLoanStatement = {
    accountNumber: text.match(/Loan\s+Account\s+(?:Number|No\.?)\s*:?\s*(\d{5,})/i)?.[1],
    periodFrom: period ? toISODate(period[1]) ?? undefined : undefined,
    periodTo: period ? toISODate(period[2]) ?? undefined : undefined,
    sanctionedAmount: headerNumber(text, /LOAN\s+AMOUNT\s*:?\s*([\d,]+(?:\.\d+)?)/i),
    interestRate: headerNumber(text, /\bROI\s*:?\s*([\d.]+)\s*%/i),
    currentEMI: headerNumber(text, /CURRENT\s+EMI\s*:?\s*([\d,]+(?:\.\d+)?)/i),
    disbursedToDate: headerNumber(text, /DISBURSE?MENT\s+(?:UPTO|UP\s+TO|TILL)\s+DATE\s*:?\s*([\d,]+(?:\.\d+)?)/i),
    rows: [],
  };

  for (const line of lines) {
    const tabbed = line.includes('\t');
    const normalized = line.replace(/[ \u00a0]+/g, ' ').trim();
    const m = normalized.replace(/\t/g, ' ').match(ROW_RE);
    if (!m) continue;
    const postedDate = toISODate(m[1]);
    const date = toISODate(m[4]);
    if (!postedDate || !date) continue;
    let middle = m[2];
    if (tabbed) {
      const cells = normalized.split('\t').map(c => c.trim());
      middle = cells.slice(1, -2).join('\t');
    }
    const description = cleanDescription(middle, tabbed);
    const { amount, negative } = parseAmount(m[3]);
    if (!amount) continue;
    statement.rows.push({ postedDate, date, description, kind: classifyDescription(description), amount, negative });
  }
  return statement;
}

export type PlanStatus = 'new' | 'update' | 'duplicate' | 'unmatched' | 'ignored';

export interface StatementPlanRow {
  key: string;
  row: ParsedStatementRow;
  status: PlanStatus;
  include: boolean;
  note: string;
  month?: string;
  disbursementId?: string;
}

export interface TrancheFix {
  disbursementId: string;
  tranche: number;
  current: number;
  suggested: number;
  reason: string;
  include: boolean;
}

export interface StaleEMI {
  emiId: string;
  month: string;
  amount: number;
  include: boolean;
}

export interface StatementPlan {
  rows: StatementPlanRow[];
  trancheFixes: TrancheFix[];
  staleEMIs: StaleEMI[];
}

const day = (iso?: string) => (iso || '').slice(0, 10);
const close = (a: number, b: number, tolerance = 1) => Math.abs(a - b) < tolerance;
const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

function daysLeftInMonth(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate() - d + 1;
}

/** Matches statement rows against the loan and proposes what to add, update, fix or remove. */
export function buildStatementPlan(statement: ParsedLoanStatement, loan: HomeLoan): StatementPlan {
  const rows: StatementPlanRow[] = [];
  const emis = loan.emis_paid || [];
  const tranches = [...(loan.disbursements || [])].sort((a, b) => day(a.date).localeCompare(day(b.date)));
  const usedTranches = new Set<string>();
  const statementMonths = new Set<string>();
  const mismatched: { id: string; implied: number }[] = [];

  const sorted = statement.rows.map((row, i) => ({ row, i })).sort((a, b) => a.row.date.localeCompare(b.row.date) || a.i - b.i);
  for (const { row, i } of sorted) {
    const key = `${i}`;
    if (row.negative || row.kind === 'other') {
      rows.push({ key, row, status: 'ignored', include: false, note: row.negative ? 'Reversal or credit' : 'Not a loan payment' });
      continue;
    }

    if (row.kind === 'emi') {
      const month = row.date.slice(0, 7);
      if (statementMonths.has(month)) {
        rows.push({ key, row, month, status: 'ignored', include: false, note: 'Second EMI in the same month' });
        continue;
      }
      statementMonths.add(month);
      const existing = emis.find(e => e.month === month);
      if (!existing) {
        rows.push({ key, row, month, status: 'new', include: true, note: '' });
      } else if (close(existing.emi_amount, row.amount) && day(existing.paid_date) === row.date) {
        rows.push({ key, row, month, status: 'duplicate', include: false, note: 'Already recorded' });
      } else {
        const note = close(existing.emi_amount, row.amount) ? 'Paid date differs' : `App has ${rupees(existing.emi_amount)}`;
        rows.push({ key, row, month, status: 'update', include: true, note });
      }
      continue;
    }

    if (row.kind === 'pre_emi') {
      const tranche = [...tranches].reverse().find(t => !usedTranches.has(t.disbursement_id) && day(t.date) <= row.date);
      if (!tranche) {
        rows.push({ key, row, status: 'unmatched', include: false, note: 'No tranche on or before this date; add it first' });
        continue;
      }
      usedTranches.add(tranche.disbursement_id);
      const paidOn = day(tranche.pre_emi_paid_date) || day(tranche.date);
      const label = `T${tranche.tranche}`;
      if (close(tranche.pre_emi_amount, row.amount) && paidOn === row.date) {
        rows.push({ key, row, disbursementId: tranche.disbursement_id, status: 'duplicate', include: false, note: `${label}: already matches` });
        continue;
      }
      const note = close(tranche.pre_emi_amount, row.amount) ? `${label}: sets paid date` : `${label}: app calculated ${rupees(tranche.pre_emi_amount)}`;
      rows.push({ key, row, disbursementId: tranche.disbursement_id, status: 'update', include: true, note });

      // A pre-EMI that doesn't match the tranche usually means the tranche amount is wrong.
      const rate = loan.pre_emis_paid?.find(p => p.disbursement_id === tranche.disbursement_id)?.interest_rate || rateOn(loan, day(tranche.date));
      const days = daysLeftInMonth(day(tranche.date));
      if (rate > 0 && days > 0) {
        const implied = row.amount * 365 * 100 / (rate * days);
        const tolerance = Math.max(0.005 * implied, 365 * 100 / (rate * days)); // ±₹1 of pre-EMI rounding
        if (Math.abs(implied - tranche.amount) > tolerance) mismatched.push({ id: tranche.disbursement_id, implied });
      }
      continue;
    }

    if (row.kind === 'prepayment') {
      const dup = (loan.prepayments || []).some(p => day(p.date) === row.date && close(p.amount, row.amount));
      rows.push({ key, row, status: dup ? 'duplicate' : 'new', include: !dup, note: dup ? 'Already recorded' : '' });
      continue;
    }

    // disbursement
    const sameDay = tranches.find(t => day(t.date) === row.date);
    if (sameDay && close(sameDay.amount, row.amount)) {
      rows.push({ key, row, disbursementId: sameDay.disbursement_id, status: 'duplicate', include: false, note: `T${sameDay.tranche}: already recorded` });
    } else if (sameDay) {
      rows.push({ key, row, disbursementId: sameDay.disbursement_id, status: 'update', include: true, note: `T${sameDay.tranche}: app has ${rupees(sameDay.amount)}` });
    } else {
      rows.push({ key, row, status: 'new', include: true, note: 'New tranche' });
    }
  }

  const trancheFixes: TrancheFix[] = mismatched.map(({ id, implied }) => {
    const t = tranches.find(x => x.disbursement_id === id)!;
    let suggested = Math.round(implied);
    let reason = `Implied by the statement's pre-EMI (${rupees(implied)}, approximate)`;
    // With one bad tranche, the statement's disbursed-to-date total pins the exact amount.
    if (mismatched.length === 1 && statement.disbursedToDate && statement.periodTo) {
      const others = tranches.filter(x => x.disbursement_id !== id && day(x.date) <= statement.periodTo!).reduce((s, x) => s + x.amount, 0);
      const exact = statement.disbursedToDate - others;
      if (exact > 0 && Math.abs(exact - implied) <= Math.max(1000, 0.01 * implied)) {
        suggested = Math.round(exact * 100) / 100;
        reason = `Statement's disbursed-to-date ${rupees(statement.disbursedToDate)} minus the other tranches`;
      }
    }
    return { disbursementId: id, tranche: t.tranche, current: t.amount, suggested, reason, include: true };
  });

  const from = statement.periodFrom?.slice(0, 7);
  const to = statement.periodTo?.slice(0, 7);
  const staleEMIs: StaleEMI[] = from && to && statementMonths.size > 0
    ? emis.filter(e => e.month >= from && e.month <= to && !statementMonths.has(e.month))
      .map(e => ({ emiId: e.emi_id, month: e.month, amount: e.emi_amount, include: false }))
    : [];

  return { rows, trancheFixes, staleEMIs };
}

function rateOn(loan: HomeLoan, iso: string): number {
  const changes = [...(loan.rate_change_history || [])].sort((a, b) => day(a.effective_date).localeCompare(day(b.effective_date)));
  let rate = loan.initial_interest_rate || changes[0]?.old_rate || loan.interest_rate;
  for (const rc of changes) {
    if (day(rc.effective_date) <= iso) rate = rc.new_rate;
  }
  return rate;
}

/** Total the app will show as disbursed up to a date once the included tranche fixes apply. */
export function disbursedUpTo(loan: HomeLoan, iso: string, fixes: TrancheFix[]): number {
  return (loan.disbursements || [])
    .filter(t => day(t.date) <= iso)
    .reduce((sum, t) => {
      const fix = fixes.find(f => f.include && f.disbursementId === t.disbursement_id);
      return sum + (fix ? fix.suggested : t.amount);
    }, 0);
}

export function planToImportRequest(plan: StatementPlan): ImportStatementRequest {
  const req: Required<ImportStatementRequest> = {
    emis: [], pre_emis: [], disbursements: [], disbursement_updates: [], prepayments: [], delete_emi_ids: [], delete_disbursement_ids: [],
  };
  for (const p of plan.rows) {
    if (!p.include || p.status === 'duplicate' || p.status === 'ignored' || p.status === 'unmatched') continue;
    const { row } = p;
    if (row.kind === 'emi' && p.month) req.emis.push({ month: p.month, paid_date: row.date, amount: row.amount });
    else if (row.kind === 'pre_emi' && p.disbursementId) req.pre_emis.push({ disbursement_id: p.disbursementId, amount: row.amount, paid_date: row.date });
    else if (row.kind === 'prepayment') req.prepayments.push({ date: row.date, amount: row.amount, type: 'part_payment', notes: 'From statement' });
    else if (row.kind === 'disbursement' && p.status === 'update' && p.disbursementId) req.disbursement_updates.push({ disbursement_id: p.disbursementId, amount: row.amount });
    else if (row.kind === 'disbursement') req.disbursements.push({ date: row.date, amount: row.amount, notes: 'From statement' });
  }
  for (const f of plan.trancheFixes) {
    if (f.include && f.suggested > 0 && !req.disbursement_updates.some(u => u.disbursement_id === f.disbursementId)) {
      req.disbursement_updates.push({ disbursement_id: f.disbursementId, amount: f.suggested });
    }
  }
  for (const s of plan.staleEMIs) if (s.include) req.delete_emi_ids.push(s.emiId);
  return req;
}
