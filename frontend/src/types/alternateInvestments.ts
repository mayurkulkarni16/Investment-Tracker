// Alternate investments (EV fleet leasing, cow ownership, ...)

import type { PayoutStatus } from './corporateBonds';

export type AlternateInvestmentStatus = 'active' | 'completed';

export type AltAssetType = 'vehicle' | 'livestock' | 'other';

export type AltValuationMethod = 'straight_line' | 'at_cost' | 'manual';

export interface AltPayout {
  payout_id: string;
  scheduled_date: string;
  amount: number;
  status: PayoutStatus;
  received_date?: string;
  received_amount: number;
  is_overdue: boolean;
}

export interface AlternateInvestment {
  id: string;
  asset_type: AltAssetType;
  provider: string;
  asset_name: string;
  units: number;
  unit_price: number;
  gst_percent: number;
  other_charges: number;
  investment_amount: number;
  purchase_date: string;
  payout_start_date: string;
  schedule_version?: number;
  tenure_months: number; // 0 = open-ended
  useful_life_months?: number; // open-ended straight-line only
  monthly_payout_per_unit: number;
  buyback_percent: number;
  buyback_amount: number;
  buyback_status: PayoutStatus;
  buyback_received_date?: string;
  buyback_received: number;
  valuation_method: AltValuationMethod;
  manual_value: number;
  daily_yield_litres: number;
  price_per_litre: number;
  identifiers: string[];
  agreement_number: string;
  payouts: AltPayout[];
  notes: string;
  created_at: string;
  updated_at: string;
  status: AlternateInvestmentStatus;
  open_ended: boolean;
  billing_start_date?: string;
  agreement_end_date: string;
  monthly_payout: number;
  expected_total_payout: number;
  total_payouts_received: number;
  payouts_received_count: number;
  overdue_count: number;
  overdue_amount: number;
  next_payout_date?: string;
  current_value: number;
  total_return: number;
  capital_recovered_pct: number;
  break_even_months: number;
  gross_monthly_revenue: number;
  xirr: number;
}

export interface CreateAlternateInvestmentRequest {
  asset_type: AltAssetType;
  provider: string;
  asset_name: string;
  units: number;
  unit_price: number;
  gst_percent: number;
  other_charges: number;
  purchase_date: string;
  tenure_months: number;
  useful_life_months: number;
  monthly_payout_per_unit: number;
  buyback_percent: number;
  valuation_method: AltValuationMethod;
  manual_value: number;
  daily_yield_litres: number;
  price_per_litre: number;
  identifiers: string[];
  agreement_number: string;
  notes: string;
}

export interface UpdateAltPayoutRequest {
  status: PayoutStatus;
  received_date?: string;
  amount?: number;
}
