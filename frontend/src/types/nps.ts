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
