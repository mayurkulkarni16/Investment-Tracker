import type { FormEvent } from 'react';
import type { AlternateInvestment, AltAssetType, AltValuationMethod, CreateAlternateInvestmentRequest } from '../../types';
import { impliedAnnualReturn, previewAltSchedule, roundPayout } from '../../utils/alternateInvestmentSchedule';
import { ASSET_TYPES, ASSET_TYPE_KEYS, OPEN_ENDED_STRAIGHT_LINE_LABEL, VALUATION_LABELS } from './assetTypes';
import { CUSTOM_PRESET, PRESETS } from './investmentForm';
import { calendarDateFormat, payoutCurrency } from './payouts';
import InvestmentPreview from './InvestmentPreview';

interface InvestmentFormModalProps {
  editing: AlternateInvestment | 'new';
  form: CreateAlternateInvestmentRequest;
  idText: string;
  presetNote: string;
  presetIndex: string;
  priceInclGst: number;
  onFormChange: (form: CreateAlternateInvestmentRequest) => void;
  onIdTextChange: (idText: string) => void;
  onAssetTypeChange: (assetType: AltAssetType) => void;
  onPresetChange: (index: string) => void;
  onPriceInclGstChange: (price: number) => void;
  onGstPercentChange: (gstPercent: number) => void;
  onOpenEndedChange: (openEnded: boolean) => void;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
}

export default function InvestmentFormModal({
  editing, form, idText, presetNote, presetIndex, priceInclGst,
  onFormChange, onIdTextChange, onAssetTypeChange, onPresetChange, onPriceInclGstChange, onGstPercentChange, onOpenEndedChange,
  onSubmit, onClose,
}: InvestmentFormModalProps) {
  // Live preview for the add/edit form
  const meta = ASSET_TYPES[form.asset_type];
  const openEnded = form.tenure_months === 0;
  const assetCost = form.units * form.unit_price;
  const previewInvestment = assetCost * (1 + form.gst_percent / 100) + form.other_charges;
  const previewMonthly = roundPayout(form.units * form.monthly_payout_per_unit);
  const previewBuyback = roundPayout(assetCost * form.buyback_percent / 100);
  const legacyCompleted = editing !== 'new' && editing.status === 'completed' && !editing.schedule_version ? editing : null;
  const previewSchedule = !legacyCompleted ? previewAltSchedule(form) : null;
  const firstPayout = previewSchedule?.payouts[0];
  const lastPayout = previewSchedule?.payouts.at(-1);
  const previewPayoutTotal = previewSchedule?.payouts.reduce((sum, p) => sum + p.amount, 0);
  const openEndedValueAfterYear = form.valuation_method === 'manual'
    ? form.manual_value
    : form.valuation_method === 'straight_line'
      ? previewInvestment * Math.max(0, 1 - 12 / Math.max(form.useful_life_months, 1))
      : previewInvestment;
  const previewIrr = previewSchedule && lastPayout
    ? impliedAnnualReturn(roundPayout(previewInvestment), previewSchedule.purchase, previewSchedule.payouts, openEnded
      ? { date: previewSchedule.yearEnd, amount: openEndedValueAfterYear }
      : { date: lastPayout.date, amount: previewBuyback })
    : null;
  const previewMilkRevenue = form.asset_type === 'livestock' ? form.units * form.daily_yield_litres * form.price_per_litre * 30 : 0;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>{editing === 'new' ? 'Add Alternate Investment' : 'Edit Alternate Investment'}</h2>
        <form onSubmit={onSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="alt-asset-type">Asset Type</label>
              <select id="alt-asset-type" value={form.asset_type} onChange={e => onAssetTypeChange(e.target.value as AltAssetType)}>
                {ASSET_TYPE_KEYS.map(t => <option key={t} value={t}>{ASSET_TYPES[t].label}</option>)}
              </select>
            </div>
            {editing === 'new' && (
              <div className="form-group">
                <label htmlFor="alt-preset">Quick Fill (optional)</label>
                <select id="alt-preset" value={presetIndex} onChange={e => onPresetChange(e.target.value)}>
                  <option value="">Choose a known plan…</option>
                  {PRESETS.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
                  <option value={CUSTOM_PRESET}>Other / custom plan</option>
                </select>
              </div>
            )}
          </div>
          {presetNote && <p className="text-muted text-sm mb-3">{presetNote}</p>}
          <div className="form-row">
            <div className="form-group">
              <label>Provider</label>
              <input required placeholder={meta.providerPlaceholder} value={form.provider} onChange={e => onFormChange({ ...form, provider: e.target.value })} />
            </div>
            <div className="form-group">
              <label>{meta.nameLabel}</label>
              <input placeholder={meta.namePlaceholder} value={form.asset_name} onChange={e => onFormChange({ ...form, asset_name: e.target.value })} />
            </div>
          </div>
          <div className="form-row-3">
            <div className="form-group">
              <label>Number of {meta.units}</label>
              <input type="number" min={1} step={1} required value={form.units || ''} onChange={e => onFormChange({ ...form, units: parseInt(e.target.value) || 0 })} />
            </div>
            <div className="form-group">
              <label>Price per {meta.unit}, incl. GST (₹)</label>
              <input type="number" min={0} step="0.01" required value={priceInclGst || ''} onChange={e => onPriceInclGstChange(parseFloat(e.target.value) || 0)} />
              {form.gst_percent > 0 && form.unit_price > 0 && (
                <small className="text-muted">Ex-GST {payoutCurrency.format(Math.round(form.unit_price * 100) / 100)}</small>
              )}
            </div>
            <div className="form-group">
              <label>GST Rate (%)</label>
              <input type="number" min={0} max={100} step="0.01" value={form.gst_percent} onChange={e => onGstPercentChange(parseFloat(e.target.value) || 0)} />
            </div>
          </div>
          <div className="form-row-3">
            <div className="form-group">
              <label>Other Charges (₹)</label>
              <input type="number" min={0} step="0.01" value={form.other_charges || ''} onChange={e => onFormChange({ ...form, other_charges: parseFloat(e.target.value) || 0 })} />
            </div>
            <div className="form-group">
              <label>Purchase Date</label>
              <input type="date" required value={form.purchase_date} onChange={e => onFormChange({ ...form, purchase_date: e.target.value })} />
            </div>
            <div className="form-group">
              <span className="text-muted text-sm">First Payout</span>
              {legacyCompleted ? (
                <div>{calendarDateFormat.format(new Date(legacyCompleted.payout_start_date))} · Completed schedule</div>
              ) : (
                <div aria-live="polite">
                  {firstPayout
                    ? `${calendarDateFormat.format(firstPayout.date)}${previewMonthly > 0 ? ` · ${payoutCurrency.format(firstPayout.amount)}` : ''}`
                    : 'Enter the purchase date'}
                </div>
              )}
              {!legacyCompleted && <small className="text-muted">{form.asset_type === 'livestock'
                ? 'Billing starts 15 days after purchase. Paid on the 5th after each billing month.'
                : form.asset_type === 'vehicle'
                  ? 'Paid on the 5th of each month for the previous month. The first and last months are pro rata.'
                  : 'Paid on the 5th of each month, starting the month after purchase.'}</small>}
              {form.asset_type === 'livestock' && previewSchedule?.billingStart && (
                <div className="text-sm">Billing starts {calendarDateFormat.format(previewSchedule.billingStart)}</div>
              )}
            </div>
          </div>
          <div className="form-row-3">
            <div className="form-group">
              <label>Monthly Payout per {meta.unit} (₹)</label>
              <input type="number" min={0} step="0.01" required value={form.monthly_payout_per_unit || ''} onChange={e => onFormChange({ ...form, monthly_payout_per_unit: parseFloat(e.target.value) || 0 })} />
            </div>
            <div className="form-group">
              <label>Agreement Tenure (months)</label>
              <input type="number" min={1} max={240} step={1} required={!openEnded} disabled={openEnded} value={openEnded ? '' : form.tenure_months || ''} placeholder={openEnded ? 'Open-ended' : undefined} onChange={e => onFormChange({ ...form, tenure_months: parseInt(e.target.value) || 0 })} />
              <label className="text-sm mt-1">
                <input className="w-auto mr-2" type="checkbox" checked={openEnded} onChange={e => onOpenEndedChange(e.target.checked)} />Open-ended (no fixed term)
              </label>
            </div>
            <div className="form-group">
              <label>Buyback (% of cost)</label>
              <input type="number" min={0} max={100} step="0.01" disabled={openEnded} value={form.buyback_percent} onChange={e => onFormChange({ ...form, buyback_percent: parseFloat(e.target.value) || 0 })} />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="alt-valuation">Book Value Method</label>
              <select id="alt-valuation" value={form.valuation_method} onChange={e => onFormChange({ ...form, valuation_method: e.target.value as AltValuationMethod })}>
                {(Object.keys(VALUATION_LABELS) as AltValuationMethod[]).map(m => (
                  <option key={m} value={m}>{m === 'straight_line' && openEnded ? OPEN_ENDED_STRAIGHT_LINE_LABEL : VALUATION_LABELS[m]}</option>
                ))}
              </select>
            </div>
            {openEnded && form.valuation_method === 'straight_line' && (
              <div className="form-group">
                <label htmlFor="alt-useful-life">Expected Useful Life (months)</label>
                <input id="alt-useful-life" type="number" min={1} max={600} step={1} required value={form.useful_life_months || ''} onChange={e => onFormChange({ ...form, useful_life_months: parseInt(e.target.value) || 0 })} />
                <small className="text-muted">How long the {meta.unit} is expected to keep earning. None of the purchase price comes back, so book value falls to nil over this period.</small>
              </div>
            )}
            {form.valuation_method === 'manual' && (
              <div className="form-group">
                <label>Current Value (₹)</label>
                <input type="number" min={0} step="0.01" required value={form.manual_value || ''} onChange={e => onFormChange({ ...form, manual_value: parseFloat(e.target.value) || 0 })} />
              </div>
            )}
          </div>
          {form.asset_type === 'livestock' && (
            <div className="form-row">
              <div className="form-group">
                <label>Stated Milk Yield per {meta.unit} (litres/day)</label>
                <input type="number" min={0} step="0.1" value={form.daily_yield_litres || ''} onChange={e => onFormChange({ ...form, daily_yield_litres: parseFloat(e.target.value) || 0 })} />
              </div>
              <div className="form-group">
                <label>Stated Milk Price (₹/litre)</label>
                <input type="number" min={0} step="0.01" value={form.price_per_litre || ''} onChange={e => onFormChange({ ...form, price_per_litre: parseFloat(e.target.value) || 0 })} />
              </div>
            </div>
          )}
          <div className="form-row">
            <div className="form-group">
              <label>{meta.idLabel}</label>
              <input placeholder="Comma separated" value={idText} onChange={e => onIdTextChange(e.target.value)} />
            </div>
            <div className="form-group">
              <label>Agreement Number</label>
              <input value={form.agreement_number} onChange={e => onFormChange({ ...form, agreement_number: e.target.value })} />
            </div>
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea rows={2} value={form.notes} onChange={e => onFormChange({ ...form, notes: e.target.value })} />
          </div>

          {previewInvestment > 0 && previewMonthly > 0 && (openEnded || form.tenure_months > 0) && (
            <InvestmentPreview
              openEnded={openEnded}
              previewInvestment={previewInvestment}
              previewMonthly={previewMonthly}
              previewPayoutTotal={previewPayoutTotal}
              installmentCount={previewSchedule?.payouts.length}
              lastPayout={lastPayout}
              previewBuyback={previewBuyback}
              previewIrr={previewIrr}
              previewMilkRevenue={previewMilkRevenue}
            />
          )}

          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">{editing === 'new' ? 'Add' : 'Save Changes'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
