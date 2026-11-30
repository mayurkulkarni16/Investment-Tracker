export type PayoutFrequency = 'monthly' | 'quarterly' | 'biannually' | 'annually' | 'at_maturity';

export type MaturityType = 'bullet' | 'staggered';

export type PayoutStatus = 'pending' | 'received';

export type BondStatus = 'active' | 'matured' | 'partially_matured';

export interface PrincipalRepayment {
  repayment_id: string;
  scheduled_date: string;
  amount: number;
  status: PayoutStatus;
  received_date?: string;
}

export interface InterestPayout {
  payout_id: string;
  scheduled_date: string;
  principal_at_time: number;
  amount: number;
  status: PayoutStatus;
  received_date?: string;
}

export interface CorporateBond {
  id: string;
  bond_name: string;
  issuer: string;
  purchase_date: string;
  investment_amount: number;
  face_value: number;
  coupon_rate: number;
  yield_to_maturity: number;
  interest_payout_frequency: PayoutFrequency;
  payout_day: number;
  maturity_date: string;
  maturity_type: MaturityType;
  principal_repayments: PrincipalRepayment[];
  interest_payouts: InterestPayout[];
  remaining_principal: number;
  total_interest_earned: number;
  total_principal_returned: number;
  xirr: number;
  status: BondStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface PrincipalRepaymentInput {
  scheduled_date: string;
  amount: number;
}

export interface CreateCorporateBondRequest {
  bond_name: string;
  issuer: string;
  purchase_date: string;
  investment_amount: number;
  face_value: number;
  coupon_rate: number;
  yield_to_maturity: number;
  interest_payout_frequency: PayoutFrequency;
  payout_day: number;
  maturity_date: string;
  maturity_type: MaturityType;
  principal_repayments?: PrincipalRepaymentInput[];
  notes?: string;
}
