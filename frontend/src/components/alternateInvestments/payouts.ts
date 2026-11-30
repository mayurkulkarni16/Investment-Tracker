import type { AlternateInvestment, AltPayout } from '../../types';
import { toInputDate } from '../../utils/format';

// Local (not UTC) date as YYYY-MM-DD, so "today" is correct in IST.
export const todayInput = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const payoutCurrency = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
});
export const calendarDateFormat = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC',
});

type PayoutState = 'received' | 'overdue' | 'due' | 'upcoming';

export const payoutState = (p: AltPayout, today: string): PayoutState => {
  if (p.status === 'received') return 'received';
  if (p.is_overdue) return 'overdue';
  return toInputDate(p.scheduled_date) <= today ? 'due' : 'upcoming';
};

export const stateBadge: Record<PayoutState, string> = {
  received: 'badge-received', overdue: 'badge-overdue', due: 'badge-pending', upcoming: 'badge-pending',
};

export interface ReceiptDraft {
  investment: AlternateInvestment;
  payout: AltPayout | null; // null = buyback
  date: string;
  amount: number;
}
