import type { AlternateInvestment, AltAssetType, CreateAlternateInvestmentRequest } from '../../types';
import { toInputDate } from '../../utils/format';
import { DEFAULT_USEFUL_LIFE_MONTHS, TYPE_DEFAULTS } from './assetTypes';

export const emptyForm: CreateAlternateInvestmentRequest = {
  asset_type: 'vehicle', provider: '', asset_name: '', units: 1, unit_price: 0, other_charges: 0,
  purchase_date: '', monthly_payout_per_unit: 0, manual_value: 0,
  daily_yield_litres: 0, price_per_litre: 0, identifiers: [], agreement_number: '', notes: '',
  ...TYPE_DEFAULTS.vehicle,
};

interface Preset {
  label: string;
  note: string;
  values: Partial<CreateAlternateInvestmentRequest> & { asset_type: AltAssetType };
}

const EZU_NOTE = 'Enter the price (incl. GST), monthly payout, tenure and buyback from your EZU Electric agreement.';
const RIDOJI_NOTE = 'Enter the price (incl. GST), monthly payout, tenure and buyback from your Ridoji agreement.';
const AMRUTHA_NOTE = 'Enter current prices and monthly payout. The Amrutha Farms brochure (Nov 2026) does not state a fixed term or return the purchase price, so this is open-ended and the cow is written down to nil over its expected useful life.';
export const PRESETS: Preset[] = [
  {
    label: 'EZU Electric', note: EZU_NOTE,
    values: { asset_type: 'vehicle', provider: 'EZU Electric', asset_name: 'EV Scooter', gst_percent: 5 },
  },
  { label: 'Ridoji', note: RIDOJI_NOTE, values: { asset_type: 'vehicle', provider: 'Ridoji', asset_name: '', gst_percent: 5 } },
  {
    label: 'Amrutha Farms · Gir cow', note: AMRUTHA_NOTE,
    values: { asset_type: 'livestock', provider: 'Amrutha Farms', asset_name: 'Gir', units: 1, gst_percent: 0, tenure_months: 0, buyback_percent: 0, valuation_method: 'straight_line', useful_life_months: DEFAULT_USEFUL_LIFE_MONTHS, daily_yield_litres: 15 },
  },
  {
    label: 'Amrutha Farms · Jersey cow', note: AMRUTHA_NOTE,
    values: { asset_type: 'livestock', provider: 'Amrutha Farms', asset_name: 'Jersey', units: 1, gst_percent: 0, tenure_months: 0, buyback_percent: 0, valuation_method: 'straight_line', useful_life_months: DEFAULT_USEFUL_LIFE_MONTHS, daily_yield_litres: 30 },
  },
];
// Quick Fill value for a plan not in PRESETS: clears preset values.
export const CUSTOM_PRESET = 'custom';

// The form takes the GST-inclusive price; the API stores the ex-GST unit price.
export const exGstPrice = (inclGst: number, gstPercent: number) => inclGst / (1 + gstPercent / 100);
export const inclGstPrice = (exGst: number, gstPercent: number) => Math.round(exGst * (1 + gstPercent / 100) * 100) / 100;

export const formFromInvestment = (v: AlternateInvestment): CreateAlternateInvestmentRequest => ({
  asset_type: v.asset_type || 'vehicle', provider: v.provider, asset_name: v.asset_name, units: v.units,
  unit_price: v.unit_price, gst_percent: v.gst_percent, other_charges: v.other_charges,
  purchase_date: toInputDate(v.purchase_date),
  tenure_months: v.tenure_months, useful_life_months: v.useful_life_months || 0, monthly_payout_per_unit: v.monthly_payout_per_unit,
  buyback_percent: v.buyback_percent, valuation_method: v.valuation_method || 'straight_line',
  manual_value: v.manual_value || 0, daily_yield_litres: v.daily_yield_litres || 0, price_per_litre: v.price_per_litre || 0,
  identifiers: v.identifiers || [], agreement_number: v.agreement_number, notes: v.notes,
});
