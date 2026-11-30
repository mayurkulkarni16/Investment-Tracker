import { useState, type FormEvent } from 'react';
import { createAlternateInvestment, updateAlternateInvestment } from '../../api/alternateInvestments';
import type { AlternateInvestment, AltAssetType, CreateAlternateInvestmentRequest } from '../../types';
import { useToast } from '../Toast';
import { DEFAULT_USEFUL_LIFE_MONTHS, TYPE_DEFAULTS } from './assetTypes';
import { CUSTOM_PRESET, PRESETS, emptyForm, exGstPrice, formFromInvestment, inclGstPrice } from './investmentForm';

// State and handlers for the add / edit / duplicate investment modal.
export function useInvestmentForm(typeFilter: AltAssetType | 'all', onSaved: () => void) {
  const { toast } = useToast();
  const [editing, setEditing] = useState<AlternateInvestment | 'new' | null>(null);
  const [form, setForm] = useState<CreateAlternateInvestmentRequest>(emptyForm);
  const [idText, setIdText] = useState('');
  const [presetNote, setPresetNote] = useState('');
  const [presetIndex, setPresetIndex] = useState('');
  const [priceInclGst, setPriceInclGst] = useState(0);

  const openAdd = () => {
    const assetType = typeFilter === 'all' ? 'vehicle' : typeFilter;
    setForm({ ...emptyForm, asset_type: assetType, ...TYPE_DEFAULTS[assetType] });
    setIdText(''); setPresetNote(''); setPresetIndex(''); setPriceInclGst(0); setEditing('new');
  };

  const openEdit = (v: AlternateInvestment) => {
    setForm(formFromInvestment(v));
    setIdText((v.identifiers || []).join(', '));
    setPresetNote('');
    setPriceInclGst(inclGstPrice(v.unit_price, v.gst_percent));
    setEditing(v);
  };

  // Starts a new investment with the same terms. Dates, identifiers and the
  // agreement number are cleared, since they belong to the original agreement.
  const openDuplicate = (v: AlternateInvestment) => {
    setForm({ ...formFromInvestment(v), purchase_date: '', identifiers: [], agreement_number: '' });
    setIdText('');
    setPresetNote('Copied from an existing investment. Check the rate and dates against the new agreement.');
    setPresetIndex('');
    setPriceInclGst(inclGstPrice(v.unit_price, v.gst_percent));
    setEditing('new');
  };

  const changeAssetType = (assetType: AltAssetType) => {
    const next = { ...form, asset_type: assetType, ...(editing === 'new' ? TYPE_DEFAULTS[assetType] : {}) };
    setForm({ ...next, unit_price: exGstPrice(priceInclGst, next.gst_percent) });
    if (presetIndex !== CUSTOM_PRESET && PRESETS[Number(presetIndex)]?.values.asset_type !== assetType) setPresetIndex('');
  };

  const applyPreset = (index: string) => {
    setPresetIndex(index);
    if (index === CUSTOM_PRESET) {
      setForm({
        ...form, ...TYPE_DEFAULTS[form.asset_type],
        provider: '', asset_name: '', unit_price: 0, monthly_payout_per_unit: 0, price_per_litre: 0,
      });
      setPriceInclGst(0);
      setPresetNote('Custom plan: enter the provider and terms from your agreement.');
      return;
    }
    const preset = PRESETS[Number(index)];
    if (!preset || index === '') return;
    setForm({
      ...form, ...TYPE_DEFAULTS[preset.values.asset_type], ...preset.values,
      unit_price: 0, monthly_payout_per_unit: 0, price_per_litre: 0,
    });
    setPriceInclGst(0);
    setPresetNote(preset.note);
  };

  const changePriceInclGst = (price: number) => {
    setPriceInclGst(price);
    setForm({ ...form, unit_price: exGstPrice(price, form.gst_percent) });
  };

  const changeGstPercent = (gstPercent: number) => {
    setForm({ ...form, gst_percent: gstPercent, unit_price: exGstPrice(priceInclGst, gstPercent) });
  };

  const setOpenEnded = (openEnded: boolean) => {
    if (openEnded) {
      setForm({
        ...form, tenure_months: 0, buyback_percent: 0,
        useful_life_months: form.useful_life_months || DEFAULT_USEFUL_LIFE_MONTHS,
      });
    } else {
      setForm({ ...form, tenure_months: 12 });
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const data = { ...form, identifiers: idText.split(/[,\n]/).map(s => s.trim()).filter(Boolean) };
    try {
      if (editing === 'new') {
        await createAlternateInvestment(data);
        toast('Investment added');
      } else if (editing) {
        await updateAlternateInvestment(editing.id, data);
        toast('Investment updated');
      }
      setEditing(null);
      onSaved();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      toast(msg ? `Failed to save: ${msg}` : 'Failed to save', 'error');
    }
  };

  return {
    editing, setEditing, form, setForm, idText, setIdText, presetNote, presetIndex, priceInclGst,
    openAdd, openEdit, openDuplicate, changeAssetType, applyPreset, changePriceInclGst, changeGstPercent, setOpenEnded, handleSubmit,
  };
}
