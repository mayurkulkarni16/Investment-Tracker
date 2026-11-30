export interface Section80CBreakdown {
  epf_contribution: number;
  ppf_contribution: number;
  elss_investment: number;
  home_loan_principal: number;
  life_insurance: number;
  total: number;
  limit: number;
  deduction: number;
}

export interface Section80CCDBreakdown {
  nps_80ccd1: number;
  nps_80ccd1b: number;
  nps_80ccd2: number;
}

export interface Section80DBreakdown {
  health_insurance: number;
  parents: number;
  limit: number;
  parents_limit: number;
  deduction: number;
}

export interface Section24bBreakdown {
  home_loan_interest: number;
  pre_emi_interest: number;
  total: number;
  limit: number;
  deduction: number;
}

export interface CapitalGainEntry {
  investment_type: string;
  investment_id?: string;
  investment_name: string;
  buy_date: string;
  sell_date: string;
  buy_amount: number;
  sell_amount: number;
  gain: number;
  holding_days: number;
  is_long_term: boolean;
  is_equity?: boolean;
  tax_rate: number;
  tax_liability: number;
  grandfathered?: boolean;
}

export interface CapitalGainsSummary {
  stcg: number;
  ltcg: number;
  slab_gains?: number;
  stcg_tax: number;
  ltcg_tax: number;
  total_tax: number;
  entries: CapitalGainEntry[];
  ltcg_exemption: number;
  harvesting_tips?: string[];
}

export interface TaxSummary {
  fy: string;
  profile_id?: string;
  section_80c: Section80CBreakdown;
  section_80ccd: Section80CCDBreakdown;
  section_80d?: Section80DBreakdown;
  section_24b: Section24bBreakdown;
  capital_gains: CapitalGainsSummary;
  interest_income: number;
  dividend_income: number;
  rental_income?: number;
  other_rental_income?: number;
  total_deductions: number;
  total_taxable_gains: number;
}
