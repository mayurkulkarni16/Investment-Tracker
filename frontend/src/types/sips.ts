export interface SIPInstallment {
  installment_id: string;
  date: string;
  amount: number;
  nav: number;
  units: number;
  status: 'success' | 'failed' | 'skipped' | 'pending' | string;
  /** Created from the SIP schedule rather than entered by hand. */
  auto?: boolean;
  transaction_id?: string;
  /** Linked to a purchase that was already in the fund (e.g. from a CAS import) rather than added. */
  existing_transaction?: boolean;
}

export interface SIP {
  id: string;
  fund_name: string;
  fund_id: string;
  amc_code: string;
  scheme_code: number;
  amount: number;
  frequency: string;
  sip_date: number;
  start_date: string;
  end_date?: string;
  total_installments: number;
  completed_installments: number;
  missed_installments: number;
  total_invested: number;
  installments: SIPInstallment[];
  next_sip_date?: string;
  months_active: number;
  /** Installments awaiting confirmation; not included in the totals above. */
  pending_installments: number;
  pending_amount: number;
  status: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CreateSIPRequest {
  fund_name: string;
  fund_id?: string;
  amc_code?: string;
  scheme_code?: number;
  amount: number;
  frequency: string;
  sip_date: number;
  start_date: string;
  end_date?: string;
  notes?: string;
}

export interface UpdateSIPRequest {
  amount?: number;
  sip_date?: number;
  end_date?: string;
  status?: string;
  notes?: string;
}

export interface RecordSIPInstallmentRequest {
  date: string;
  amount: number;
  nav?: number;
  units?: number;
  status: string;
}

export interface ResolveSIPInstallmentRequest {
  action: 'confirm' | 'skip' | 'revert';
  date?: string;
  amount?: number;
  nav?: number;
  units?: number;
}

export interface SyncSIPsResponse {
  created: number;
  errors?: string[];
}
