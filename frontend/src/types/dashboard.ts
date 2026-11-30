export interface InvestmentSummary {
  total_invested: number;
  current_value: number;
  xirr: number;
  count: number;
  income_received?: number;
}

export interface UpcomingPayout {
  type: string;
  name: string;
  date: string;
  amount: number;
  payout_type: string;
}

export interface Tax80CSummary {
  fy: string;
  used: number;
  limit: number;
  elss: number;
  epf: number;
  home_loan_principal: number;
}

export interface DataFreshness {
  navs_as_of?: string;
  prices_as_of?: string;
  navs_missing: number;
  prices_missing: number;
  has_mutual_funds: boolean;
  has_stocks: boolean;
}

export interface DashboardSummary {
  total_invested: number;
  current_value: number;
  total_gains: number;
  overall_return_percent: number;
  portfolio_xirr: number;
  elss_tax_saving: number;
  tax_80c?: Tax80CSummary;
  data_freshness?: DataFreshness;
  asset_allocation: Record<string, number>;
  upcoming_payouts: UpcomingPayout[];
  mutual_fund_summary: InvestmentSummary;
  corporate_bond_summary: InvestmentSummary;
  fixed_deposit_summary: InvestmentSummary;
  provident_fund_summary: InvestmentSummary;
  stock_summary: InvestmentSummary;
  nps_summary: InvestmentSummary;
  alternate_investment_summary?: InvestmentSummary;
  home_loan_summary: LoanSummary;
  personal_loan_summary: LoanSummary;
  credit_card_summary: CreditCardSummary;
  risk_metrics: RiskMetrics;
}

export interface CreditCardSummary {
  total_outstanding: number;
  total_limit: number;
  avg_utilization: number;
  count: number;
}

export interface RiskMetrics {
  equity_debt_ratio: number;
  risk_score: number;
  diversification: number;
  loan_to_asset_ratio: number;
  concentration_risk: string;
}

export interface LoanSummary {
  total_disbursed: number;
  total_outstanding: number;
  total_interest_paid: number;
  total_prepayments: number;
  monthly_emi: number;
  count: number;
}
