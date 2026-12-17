export type LoanRateType = 'fixed' | 'floating';

export type LoanStatus = 'active' | 'closed' | 'foreclosed';

export type PrepaymentType = 'part_payment' | 'foreclosure';

export interface RateChangeEntry {
  rate_change_id?: string;
  effective_date: string;
  old_rate: number;
  new_rate: number;
  new_emi: number;
  new_tenure?: number;
}

export interface DisbursementEntry {
  disbursement_id: string;
  date: string;
  amount: number;
  tranche: number;
  pre_emi_amount: number;
  pre_emi_days: number;
  days_in_month: number;
  pre_emi_override?: number;
  pre_emi_paid_date?: string;
  notes: string;
}

export interface PreEMIEntry {
  pre_emi_id: string;
  disbursement_id?: string;
  month: string;
  disbursed_at_time: number;
  tranche_amount: number;
  interest_rate: number;
  interest_amount: number;
  days_charged: number;
  days_in_month: number;
  paid: boolean;
  paid_date?: string;
}

export interface EMIEntry {
  emi_id: string;
  month: string;
  due_date: string;
  emi_amount: number;
  principal_portion: number;
  interest_portion: number;
  outstanding_after: number;
  amount_override?: number;
  paid: boolean;
  paid_date?: string;
}

export interface Prepayment {
  prepayment_id: string;
  date: string;
  amount: number;
  type: PrepaymentType;
  new_emi?: number;
  new_tenure?: number;
  notes: string;
}

export interface HomeLoan {
  id: string;
  bank_name: string;
  loan_account_number: string;
  property_address: string;
  loan_purpose: string;
  sanctioned_amount: number;
  disbursed_amount: number;
  interest_rate: number;
  initial_interest_rate?: number;
  rate_type: LoanRateType;
  tenure_months: number;
  emi_amount: number;
  emi_start_date: string;
  disbursement_date: string;
  co_borrower: string;
  is_under_construction: boolean;
  full_emi_started: boolean;
  disbursements: DisbursementEntry[];
  pre_emis_paid: PreEMIEntry[];
  total_pre_emi_paid: number;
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
  interest_paid_this_fy: number;
  principal_paid_this_fy: number;
  pre_emi_paid_this_fy: number;
  status: LoanStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CreateHomeLoanRequest {
  bank_name: string;
  loan_account_number?: string;
  property_address?: string;
  loan_purpose?: string;
  sanctioned_amount: number;
  disbursed_amount: number;
  interest_rate: number;
  rate_type: LoanRateType;
  tenure_months: number;
  emi_start_date: string;
  disbursement_date: string;
  is_under_construction?: boolean;
  co_borrower?: string;
  notes?: string;
}

export interface UpdateHomeLoanRequest {
  bank_name?: string;
  loan_account_number?: string;
  property_address?: string;
  loan_purpose?: string;
  co_borrower?: string;
  notes?: string;
}

export interface AddEMIPaymentRequest {
  month: string;
  paid_date: string;
}

// Home-loan EMI record/edit. amount is what the bank actually charged; omit or 0 to use the calculated EMI.
export interface HomeLoanEMIRequest {
  month: string;
  paid_date: string;
  amount?: number;
}

export interface AddPrepaymentRequest {
  date: string;
  amount: number;
  type: PrepaymentType;
  notes?: string;
}

export interface ChangeRateRequest {
  effective_date: string;
  new_rate: number;
}

export interface AddDisbursementRequest {
  date: string;
  amount: number;
  // Actual pre-EMI charged; omit or 0 to auto-calculate.
  pre_emi_amount?: number;
  notes?: string;
}

export interface ImportStatementRequest {
  emis?: HomeLoanEMIRequest[];
  pre_emis?: { disbursement_id: string; amount: number; paid_date?: string }[];
  disbursements?: AddDisbursementRequest[];
  disbursement_updates?: { disbursement_id: string; amount: number }[];
  prepayments?: AddPrepaymentRequest[];
  delete_emi_ids?: string[];
  delete_disbursement_ids?: string[];
}

export interface ImportStatementSummary {
  emis_added: number;
  emis_updated: number;
  emis_skipped: number;
  pre_emis_applied: number;
  disbursements_added: number;
  disbursements_updated: number;
  disbursements_skipped: number;
  prepayments_added: number;
  prepayments_skipped: number;
  deleted: number;
}

export interface ImportStatementResponse {
  loan: HomeLoan;
  summary: ImportStatementSummary;
}

export interface MarkConstructionCompleteRequest {
  completion_date?: string;
}

export interface AmortizationEntry {
  month: number;
  emi: number;
  principal_portion: number;
  interest_portion: number;
  outstanding_after: number;
}
