import type { FundType, MutualFund } from '../../types';

export const FUND_TYPES: FundType[] = ['Equity', 'Debt', 'Hybrid', 'ELSS', 'Index', 'Liquid'];

export const FUND_SORT: Record<string, (f: MutualFund) => string | number> = {
  fund_name: f => f.fund_name,
  fund_type: f => f.fund_type,
  total_invested: f => f.total_invested,
  current_value: f => f.current_value,
  gain_loss: f => f.gain_loss,
  xirr: f => f.xirr,
  current_nav: f => f.current_nav,
};

export type ImportStep = 'upload' | 'preview';

export interface FundTotals {
  totalInvested: number;
  totalCurrent: number;
  totalGain: number;
  totalGainPct: number;
  avgXirr: number;
}

export interface FormModalProps<T> {
  form: T;
  setForm: (form: T) => void;
  submitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export interface ParsedSIP {
  fund_name: string;
  folio: string;
  amount: number;
  sip_date: number;
  count: number;
  first_date: string;
  last_date: string;
  installments: { date: string; amount: number; nav: number; units: number }[];
  /** An existing SIP for the same fund; the import adds missing installments to it. */
  existing_sip_id?: string;
}
