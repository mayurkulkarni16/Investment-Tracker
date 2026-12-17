export type NPSAccountType = 'tier_1' | 'tier_2';

export interface NPSContribution {
  contribution_id: string;
  date: string;
  amount: number;
  type: string;
  fy: string;
}

export interface NPSAccount {
  id: string;
  account_holder_name: string;
  pran: string;
  account_type: NPSAccountType;
  fund_manager: string;
  date_of_joining: string;
  equity_pct: number;
  corporate_bond_pct: number;
  govt_sec_pct: number;
  alternate_pct: number;
  contributions: NPSContribution[];
  statements?: NPSStatement[];
  nav_valuation?: NPSNAVValuation;
  total_self_contribution: number;
  total_employer_contribution: number;
  total_contribution: number;
  current_value: number;
  xirr: number;
  section_80ccd1: number;
  section_80ccd1b: number;
  section_80ccd2: number;
  status: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CreateNPSAccountRequest {
  account_holder_name: string;
  pran: string;
  account_type: NPSAccountType;
  fund_manager: string;
  date_of_joining: string;
  equity_pct: number;
  corporate_bond_pct: number;
  govt_sec_pct: number;
  alternate_pct: number;
  current_value: number;
  notes?: string;
}

export interface UpdateNPSAccountRequest {
  account_holder_name?: string;
  fund_manager?: string;
  equity_pct?: number;
  corporate_bond_pct?: number;
  govt_sec_pct?: number;
  alternate_pct?: number;
  current_value?: number;
  notes?: string;
}

export interface AddNPSContributionRequest {
  date: string;
  amount: number;
  type: string;
}

export type NPSSchemeVariant = 'standard' | 'direct' | 'gs';

export interface NPSSchemeValuation {
  scheme: string;
  scheme_id: string;
  scheme_name: string;
  units: number;
  nav: number;
  value: number;
}

export interface NPSNAVValuation {
  nav_date: string;
  units_as_of: string;
  holdings_value: number;
  contributions_after: number;
  schemes: NPSSchemeValuation[];
  updated_at: string;
}

export interface NPSNAVRefreshResult {
  account_id: string;
  status: 'updated' | 'skipped' | 'failed';
  message?: string;
}

export interface NPSStatement {
  period_from: string;
  period_to: string;
  holdings: { scheme: string; variant?: NPSSchemeVariant; value: number; units: number; nav: number }[];
  transactions: { scheme: string; date: string; description: string; amount?: number; nav?: number; units: number }[];
}

export interface ImportNPSStatementRequest extends NPSStatement {
  pran: string;
  account_type: NPSAccountType;
  contributions: AddNPSContributionRequest[];
}
