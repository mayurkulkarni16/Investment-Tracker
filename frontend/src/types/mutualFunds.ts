export type TransactionType = 'purchase' | 'sip' | 'redemption' | 'switch_in' | 'switch_out';

export type FundType = 'Equity' | 'Debt' | 'Hybrid' | 'ELSS' | 'Index' | 'Liquid';

export interface MFTransaction {
  transaction_id: string;
  date: string;
  type: TransactionType;
  amount: number;
  nav_at_purchase: number;
  units: number;
  lock_in_end?: string;
}

export interface MutualFund {
  id: string;
  fund_name: string;
  amc: string;
  fund_type: FundType;
  scheme_code: string;
  folio_number: string;
  is_elss: boolean;
  lock_in_end_date?: string;
  transactions: MFTransaction[];
  total_units: number;
  total_invested: number;
  current_nav: number;
  current_value: number;
  nav_last_updated?: string;
  /** No market NAV fetched yet; value uses the latest transaction's NAV. */
  nav_pending?: boolean;
  gain_loss: number;
  gain_loss_percent: number;
  xirr: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CreateMutualFundRequest {
  fund_name: string;
  amc: string;
  fund_type: FundType;
  scheme_code: string;
  folio_number?: string;
  is_elss: boolean;
  notes?: string;
}

export interface AddMFTransactionRequest {
  date: string;
  type: TransactionType;
  amount: number;
  nav_at_purchase: number;
  units?: number;
}

export interface ImportCASTransaction {
  date: string;
  type: string;
  amount: number;
  nav: number;
  units: number;
}

export interface ImportCASFund {
  fund_name: string;
  category: string;
  folio_number: string;
  transactions: ImportCASTransaction[];
}

export interface ImportCASRequest {
  funds: ImportCASFund[];
}

export interface ImportResult {
  funds_created: number;
  funds_updated: number;
  transactions_added: number;
  errors?: string[];
}

export interface UpdateMutualFundRequest {
  fund_name: string;
  amc: string;
  fund_type: FundType;
  scheme_code: string;
  folio_number?: string;
  is_elss: boolean;
  notes?: string;
}
