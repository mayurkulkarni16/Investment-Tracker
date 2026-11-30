export interface NetWorthSnapshot {
  id: string;
  date: string;
  month: string;
  mutual_funds: number;
  stocks: number;
  fixed_deposits: number;
  provident_fund: number;
  nps: number;
  corporate_bonds: number;
  alternate_investments?: number;
  other_assets: number;
  total_assets: number;
  home_loans: number;
  personal_loans: number;
  credit_card_outstanding: number;
  other_liabilities: number;
  total_liabilities: number;
  net_worth: number;
  created_at: string;
}

export interface NetWorthCurrent {
  assets: Record<string, number>;
  liabilities: Record<string, number>;
  total_assets: number;
  total_liabilities: number;
  net_worth: number;
}
