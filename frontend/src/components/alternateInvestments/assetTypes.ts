import { Bike, Package, PawPrint, type LucideIcon } from 'lucide-react';
import type { AltAssetType, AltValuationMethod, CreateAlternateInvestmentRequest } from '../../types';

interface AssetTypeMeta {
  label: string;
  icon: LucideIcon;
  unit: string;
  units: string;
  nameLabel: string;
  namePlaceholder: string;
  providerPlaceholder: string;
  idLabel: string;
}

export const ASSET_TYPES: Record<AltAssetType, AssetTypeMeta> = {
  vehicle: {
    label: 'Vehicle leasing', icon: Bike, unit: 'vehicle', units: 'vehicles',
    nameLabel: 'Vehicle Model', namePlaceholder: 'e.g. EV Scooty', providerPlaceholder: 'e.g. EZU Electric',
    idLabel: 'Vehicle Registration Numbers',
  },
  livestock: {
    label: 'Livestock', icon: PawPrint, unit: 'animal', units: 'animals',
    nameLabel: 'Breed', namePlaceholder: 'e.g. Gir', providerPlaceholder: 'e.g. Amrutha Farms',
    idLabel: 'Ear Tag / Animal IDs',
  },
  other: {
    label: 'Other', icon: Package, unit: 'unit', units: 'units',
    nameLabel: 'Asset', namePlaceholder: 'e.g. Solar panel', providerPlaceholder: 'Operator name',
    idLabel: 'Identifiers',
  },
};

export const ASSET_TYPE_KEYS = Object.keys(ASSET_TYPES) as AltAssetType[];

export const unitsLabel = (type: AltAssetType, n: number) => `${n} ${n === 1 ? ASSET_TYPES[type].unit : ASSET_TYPES[type].units}`;

// Expected productive life used to depreciate an open-ended asset to nil.
export const DEFAULT_USEFUL_LIFE_MONTHS = 120;

// Defaults applied when a new investment's asset type is chosen.
export const TYPE_DEFAULTS: Record<AltAssetType, Pick<CreateAlternateInvestmentRequest, 'gst_percent' | 'tenure_months' | 'useful_life_months' | 'buyback_percent' | 'valuation_method'>> = {
  vehicle: { gst_percent: 5, tenure_months: 48, useful_life_months: 0, buyback_percent: 10, valuation_method: 'straight_line' },
  livestock: { gst_percent: 0, tenure_months: 0, useful_life_months: DEFAULT_USEFUL_LIFE_MONTHS, buyback_percent: 0, valuation_method: 'straight_line' },
  other: { gst_percent: 0, tenure_months: 12, useful_life_months: 0, buyback_percent: 0, valuation_method: 'straight_line' },
};

export const VALUATION_LABELS: Record<AltValuationMethod, string> = {
  straight_line: 'Straight-line down to the buyback value',
  at_cost: 'Hold at purchase cost',
  manual: 'Enter current value manually',
};
export const OPEN_ENDED_STRAIGHT_LINE_LABEL = 'Straight-line down to nil over its useful life';
