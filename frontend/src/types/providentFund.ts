export type PFAccountType = 'EPF' | 'VPF' | 'PPF';

export interface MonthlyContribution {
  month: string;
  employee_contribution: number;
  employer_contribution: number;
  interest_earned: number;
  total: number;
}

export interface FinancialYearEntry {
  financial_year: string;
  monthly_contributions: MonthlyContribution[];
  opening_balance: number;
  interest_earned: number;
  closing_balance: number;
}

export interface ProvidentFund {
  id: string;
  account_type: PFAccountType;
  account_number: string;
  employer_name: string;
  interest_rate: number;
  financial_year_entries: FinancialYearEntry[];
  current_balance: number;
  total_employee_contribution: number;
  total_employer_contribution: number;
  total_interest_earned: number;
  xirr: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CreateProvidentFundRequest {
  account_type: PFAccountType;
  account_number: string;
  employer_name?: string;
  interest_rate: number;
  notes?: string;
}

export interface AddMonthlyContributionRequest {
  financial_year: string;
  month: string;
  employee_contribution: number;
  employer_contribution?: number;
}
