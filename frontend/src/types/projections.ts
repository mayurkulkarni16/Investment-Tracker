export interface ProjectionPoint {
  year: number;
  month: number;
  value: number;
  p10: number;
  p50: number;
  p90: number;
}

export interface InvestmentProjection {
  name: string;
  category: string;
  basis: 'simulated' | 'scheduled';
  current_value: number;
  assumed_rate_pct: number;
  volatility_pct: number;
  monthly_contribution: number;
  note?: string;
  projections: ProjectionPoint[];
}

export interface LiabilityProjection {
  name: string;
  category: string;
  current_value: number;
  interest_rate: number;
  monthly_emi: number;
  projections: ProjectionPoint[];
}

export interface ProjectedRange {
  p10: number;
  p50: number;
  p90: number;
}

export interface ProjectionsResponse {
  investments: InvestmentProjection[];
  aggregate_monthly: ProjectionPoint[];
  total_current: number;
  total_projected_1y: number;
  total_projected_3y: number;
  total_projected_5y: number;
  projected_1y_range?: ProjectedRange;
  projected_3y_range?: ProjectedRange;
  projected_5y_range?: ProjectedRange;
  total_projected_end: number;
  projected_end_range?: ProjectedRange;
  scenario: string;
  liabilities: LiabilityProjection[];
  liabilities_monthly: ProjectionPoint[];
  net_worth_monthly: ProjectionPoint[];
  total_liabilities: number;
  current_net_worth: number;
  inflation_rate: number;
  simulations: number;
}
