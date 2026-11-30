import type { InterestPayout, PayoutFrequency } from './corporateBonds';

export type InterestType = 'cumulative' | 'non_cumulative';

export type FDStatus = 'active' | 'matured' | 'premature_closed';

export interface FixedDeposit {
  id: string;
  bank_name: string;
  fd_number: string;
  principal_amount: number;
  interest_rate: number;
  start_date: string;
  maturity_date: string;
  tenure_months: number;
  interest_type: InterestType;
  payout_frequency?: PayoutFrequency;
  interest_payouts?: InterestPayout[];
  maturity_amount: number;
  interest_earned: number;
  xirr: number;
  is_auto_renewed: boolean;
  status: FDStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CreateFixedDepositRequest {
  bank_name: string;
  fd_number?: string;
  principal_amount: number;
  interest_rate: number;
  start_date: string;
  maturity_date: string;
  tenure_months: number;
  interest_type: InterestType;
  payout_frequency?: PayoutFrequency;
  is_auto_renewed?: boolean;
  notes?: string;
}
