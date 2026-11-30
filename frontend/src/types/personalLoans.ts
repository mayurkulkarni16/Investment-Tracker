import type { EMIEntry, LoanRateType, LoanStatus, Prepayment, RateChangeEntry } from './homeLoans';

export interface PersonalLoan {
  id: string;
  lender_name: string;
  loan_account_number: string;
  loan_purpose: string;
  principal_amount: number;
  disbursed_amount: number;
  interest_rate: number;
  rate_type: LoanRateType;
  tenure_months: number;
  emi_amount: number;
  emi_start_date: string;
  disbursement_date: string;
  processing_fee: number;
  foreclosure_charges: number;
  rate_change_history: RateChangeEntry[];
  emis_paid: EMIEntry[];
  prepayments: Prepayment[];
  outstanding_principal: number;
  total_principal_paid: number;
  total_interest_paid: number;
  total_amount_paid: number;
  total_prepayments: number;
  remaining_tenure_months: number;
  loan_end_date: string;
  status: LoanStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CreatePersonalLoanRequest {
  lender_name: string;
  loan_account_number?: string;
  loan_purpose?: string;
  principal_amount: number;
  disbursed_amount: number;
  interest_rate: number;
  rate_type: LoanRateType;
  tenure_months: number;
  emi_start_date: string;
  disbursement_date: string;
  processing_fee?: number;
  foreclosure_charges?: number;
  notes?: string;
}

export interface UpdatePersonalLoanRequest {
  lender_name?: string;
  loan_account_number?: string;
  loan_purpose?: string;
  notes?: string;
}
