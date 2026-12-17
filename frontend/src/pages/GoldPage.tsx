import React, { useCallback, useEffect, useState } from 'react';
import {
  getGoldHoldings, createGoldHolding, updateGoldHolding, deleteGoldHolding, setGoldRate, refreshGoldPrices,
  getGoldMarketRate, GOLD_FORM_LABELS, GOLD_RATE_SOURCE_LABELS, isGramForm,
} from '../api/gold';
import type { GoldHolding, GoldHoldingRequest, GoldForm, GoldMarketRate } from '../api/gold';
import { formatCurrency, formatDate, formatPercent, toInputDate } from '../utils/format';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../components/ConfirmDialog';
import { apiErrorMessage } from '../utils/errors';
import { Pencil, Trash2, Plus } from 'lucide-react';
import RowActions from '../components/RowActions';
import { PageSkeleton } from '../components/ui';

const today = () => new Date().toISOString().split('T')[0];
const priceFormat = new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2,
});

const emptyForm = (): GoldHoldingRequest => ({
  name: '', form: 'physical', quantity: 0, purity: 22, purchase_price: 0,
  purchase_date: today(), current_price: 0, manual_price: false, symbol: '', interest_rate: 2.5, maturity_date: '', notes: '',
});

const formBadgeStyle: Record<GoldForm, React.CSSProperties> = {
  physical: { background: 'var(--warning-soft)', color: 'var(--warning-text)' },
  digital: { background: 'var(--primary-soft)', color: '#4f46e5' },
  sgb: { background: 'var(--success-soft)', color: 'var(--success-text)' },
  etf: { background: 'var(--purple-soft)', color: 'var(--purple-text)' },
  mutual_fund: { background: 'var(--danger-soft)', color: 'var(--danger-text)' },
};

const fmtQty = (h: GoldHolding) =>
  isGramForm(h.form) ? `${h.quantity.toLocaleString('en-IN', { maximumFractionDigits: 3 })} g` : `${h.quantity.toLocaleString('en-IN', { maximumFractionDigits: 4 })} units`;

export default function GoldPage() {
  const { isViewOnly, viewAsUserId } = useAuth();
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const [holdings, setHoldings] = useState<GoldHolding[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<GoldHolding | null>(null);
  const [form, setForm] = useState<GoldHoldingRequest>(emptyForm);
  const [rate, setRate] = useState('');
  const [busy, setBusy] = useState(false);
  const [marketRate, setMarketRate] = useState<GoldMarketRate | null>(null);
  const [marketError, setMarketError] = useState('');
  const gramForm = isGramForm(form.form);
  const autoPrice = gramForm && !form.manual_price;

  const load = useCallback((signal?: AbortSignal) => {
    getGoldHoldings(signal)
      .then(r => { if (!signal?.aborted) setHoldings(r.data || []); })
      .catch(err => { if (!signal?.aborted) toast(apiErrorMessage(err, 'Failed to load gold holdings'), 'error'); })
      .finally(() => { if (!signal?.aborted) setLoading(false); });
  }, [toast]);

  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => { if (!document.hidden) load(controller.signal); };
    load(controller.signal);
    const interval = window.setInterval(refresh, 15 * 60 * 1000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load, viewAsUserId]);

  useEffect(() => {
    if (!showModal || !autoPrice) return;
    const controller = new AbortController();
    const refresh = () => {
      getGoldMarketRate(controller.signal)
        .then(({ data }) => {
          if (controller.signal.aborted) return;
          setMarketRate(data);
          setMarketError('');
        })
        .catch(err => {
          if (controller.signal.aborted) return;
          setMarketRate(null);
          setMarketError(apiErrorMessage(err, 'Gold market rate is temporarily unavailable'));
        });
    };
    refresh();
    const interval = window.setInterval(refresh, 15 * 60 * 1000);
    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [autoPrice, showModal]);

  const openAdd = () => { setEditing(null); setForm(emptyForm()); setShowModal(true); };

  const openEdit = (h: GoldHolding) => {
    setEditing(h);
    setForm({
      name: h.name, form: h.form, quantity: h.quantity, purity: h.purity || 24,
      purchase_price: h.purchase_price, purchase_date: toInputDate(h.purchase_date),
      current_price: h.stored_price, manual_price: h.manual_price, symbol: h.symbol || '', interest_rate: h.interest_rate,
      maturity_date: toInputDate(h.maturity_date), notes: h.notes || '',
    });
    setShowModal(true);
  };

  const changeForm = (f: GoldForm) => {
    setForm(prev => ({
      ...prev,
      form: f,
      current_price: isGramForm(f) || isGramForm(prev.form) ? 0 : prev.current_price,
      manual_price: isGramForm(f) && prev.manual_price,
      purity: f === 'physical' ? (prev.purity || 22) : 24,
      interest_rate: f === 'sgb' ? (prev.interest_rate || 2.5) : prev.interest_rate,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: GoldHoldingRequest = {
      ...form,
      purity: form.form === 'physical' ? form.purity : 24,
      symbol: form.form === 'etf' ? form.symbol.trim().toUpperCase() : '',
      interest_rate: form.form === 'sgb' ? form.interest_rate : 0,
      maturity_date: form.form === 'sgb' ? form.maturity_date : '',
    };
    try {
      if (editing) { await updateGoldHolding(editing.id, payload); toast('Gold holding updated'); }
      else { await createGoldHolding(payload); toast('Gold holding added'); }
      setShowModal(false);
      load();
    } catch (err) {
      toast(apiErrorMessage(err, editing ? 'Failed to update holding' : 'Failed to add holding'), 'error');
    }
  };

  const handleDelete = async (h: GoldHolding) => {
    if (!await confirm({ title: 'Delete holding', message: `Delete "${h.name}"?`, danger: true, confirmLabel: 'Delete' })) return;
    try { await deleteGoldHolding(h.id); toast('Gold holding deleted'); load(); }
    catch (err) { toast(apiErrorMessage(err, 'Failed to delete holding'), 'error'); }
  };

  const handleSetRate = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = parseFloat(rate);
    if (!(r > 0)) { toast('Enter a valid 24K rate per gram', 'error'); return; }
    setBusy(true);
    try {
      const res = await setGoldRate(r);
      setHoldings(res.data || []);
      toast('Manual gold rate applied to all gram-based holdings');
      setRate('');
    } catch (err) {
      toast(apiErrorMessage(err, 'Failed to set gold rate'), 'error');
    } finally { setBusy(false); }
  };

  const handleRefresh = async () => {
    setBusy(true);
    try {
      const res = await refreshGoldPrices();
      setHoldings(res.data || []);
      toast('ETF prices refreshed');
    } catch (err) {
      toast(apiErrorMessage(err, 'Failed to refresh prices'), 'error');
    } finally { setBusy(false); }
  };

  if (loading) return <PageSkeleton label="Loading" />;

  const invested = holdings.reduce((s, h) => s + h.purchase_price, 0);
  const currentValue = holdings.reduce((s, h) => s + h.current_value, 0);
  const gain = currentValue - invested;
  const gainPct = invested > 0 ? (gain / invested) * 100 : 0;
  const totalGrams = holdings.filter(h => isGramForm(h.form)).reduce((s, h) => s + h.quantity, 0);
  const interestTotal = holdings.reduce((s, h) => s + (h.interest_earned || 0), 0);
  const hasEtf = holdings.some(h => h.form === 'etf' && h.symbol);
  const karat = form.form === 'physical' ? form.purity : 24;
  const quotedPrice = marketRate?.rates_by_purity?.[karat];
  const estimate = marketRate?.rates_by_purity
    ? priceFormat.format(quotedPrice ?? marketRate.rate_24k_per_gram * karat / 24)
    : '';

  return (
    <div>
      <div className="page-header">
        <h1>Gold</h1>
        {!isViewOnly && <button className="btn btn-primary" onClick={openAdd}><Plus size={16} aria-hidden="true" />Add Holding</button>}
      </div>

      {holdings.length > 0 && (
        <div className="card-grid stat-grid mb-5">
          <div className="stat-card">
            <div className="label">Invested</div>
            <div className="value">{formatCurrency(invested)}</div>
          </div>
          <div className="stat-card">
            <div className="label">Current Value</div>
            <div className="value">{formatCurrency(currentValue)}</div>
          </div>
          <div className="stat-card">
            <div className="label">Gain / Loss</div>
            <div className={`value ${gain >= 0 ? 'positive' : 'negative'}`}>{formatCurrency(gain)}</div>
            <div className={`${gain >= 0 ? 'text-success' : 'text-danger'} text-md`}>{formatPercent(gainPct)}</div>
          </div>
          <div className="stat-card">
            <div className="label">Total Gold (Physical + Digital + SGB)</div>
            <div className="value">{totalGrams.toLocaleString('en-IN', { maximumFractionDigits: 3 })} g</div>
            {interestTotal > 0 && <div className="text-muted text-md">SGB interest: {formatCurrency(interestTotal)}</div>}
          </div>
        </div>
      )}

      {!isViewOnly && (
        <div className="card flex gap-3 items-end flex-wrap">
          <form className="flex gap-2 items-end flex-wrap" onSubmit={handleSetRate}>
            <div className="form-group mb-0">
              <label>Set manual 24K rate (₹/g)</label>
              <input type="number" step="0.01" min="0" placeholder="e.g. 7250" value={rate} onChange={e => setRate(e.target.value)} />
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy || !rate}>Apply Manual Rate</button>
          </form>
          <button type="button" className="btn btn-outline" onClick={handleRefresh} disabled={busy || !hasEtf} title={hasEtf ? 'Fetch latest NSE prices for ETFs' : 'Add an ETF with a symbol to enable'}>
            Refresh ETF prices
          </button>
          <span className="text-muted text-sm">Automatic prices use the daily per-gram rates from <a href="https://pngadgilandsons.com/gold-rates/" target="_blank" rel="noreferrer">P. N. Gadgil &amp; Sons</a>, falling back to <a href="https://ibjarates.com/" target="_blank" rel="noreferrer">IBJA</a> benchmark rates when PNG is unreachable. Applying a manual rate switches all gram-based holdings to manual pricing.</span>
        </div>
      )}

      {holdings.length === 0 ? (
        <div className="empty-state">
          <h3>No gold holdings yet</h3>
          <p>Track physical gold, digital gold, Sovereign Gold Bonds, ETFs and gold funds.</p>
          {!isViewOnly && <button className="btn btn-primary" onClick={openAdd}><Plus size={16} aria-hidden="true" />Add Holding</button>}
        </div>
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Form</th>
                <th>Quantity</th>
                <th>Purity</th>
                <th className="num">Cost</th>
                <th>Current Price</th>
                <th className="num">Value</th>
                <th className="num">Gain</th>
                <th className="num">CAGR</th>
                <th className="num">SGB Interest</th>
                <th>Maturity</th>
                {!isViewOnly && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {holdings.map(h => (
                <tr key={h.id}>
                  <td>
                    <div>{h.name}</div>
                    {h.symbol && <div className="text-muted text-sm">{h.symbol}</div>}
                  </td>
                  <td><span className="badge" style={formBadgeStyle[h.form]}>{GOLD_FORM_LABELS[h.form] || h.form}</span></td>
                  <td>{fmtQty(h)}</td>
                  <td>{h.form === 'physical' ? `${h.purity}K` : '-'}</td>
                  <td className="num">{formatCurrency(h.purchase_price)}</td>
                  <td>
                    <div>{h.current_price > 0 ? `${priceFormat.format(h.current_price)}${isGramForm(h.form) ? '/g' : '/unit'}` : '—'}</div>
                    {h.market_pricing === 'unavailable' && <div className="text-muted text-sm">Market rate unavailable · using {h.current_price > 0 ? 'saved price' : 'purchase cost'}</div>}
                    {isGramForm(h.form) && h.manual_price && <div className="text-muted text-sm">Manual</div>}
                    {h.market_pricing === 'stale' && <div className="text-muted text-sm">                    Last available rate · {GOLD_RATE_SOURCE_LABELS[h.price_source ?? 'png']}</div>}
                                        {h.market_pricing === 'current' && <div className="text-muted text-sm">{GOLD_RATE_SOURCE_LABELS[h.price_source ?? 'png']} reference</div>}
                    {h.price_updated_at && <div className="text-muted text-sm">{formatDate(h.price_updated_at)}</div>}
                  </td>
                  <td className="num">{formatCurrency(h.current_value)}</td>
                  <td className={`${h.gain_loss >= 0 ? 'text-success' : 'text-danger'} num`}>
                    <div>{formatCurrency(h.gain_loss)}</div>
                    <div className="text-sm">{formatPercent(h.gain_loss_pct)}</div>
                  </td>
                  <td className={`${h.cagr >= 0 ? 'text-success' : 'text-danger'} num`}>{formatPercent(h.cagr)}</td>
                  <td className="num">{h.form === 'sgb' ? formatCurrency(h.interest_earned) : '-'}</td>
                  <td>{h.form === 'sgb' && h.maturity_date ? formatDate(h.maturity_date) : '-'}</td>
                  {!isViewOnly && (
                    <td className="cell-actions">
                      <RowActions
                        inline={1}
                        label={`Actions for ${h.name}`}
                        actions={[
                          { label: 'Edit', icon: Pencil, onClick: () => openEdit(h) },
                          { label: 'Delete', icon: Trash2, onClick: () => handleDelete(h), danger: true },
                        ]}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2>{editing ? 'Edit Gold Holding' : 'Add Gold Holding'}</h2>
            <form onSubmit={handleSubmit}>
              <div className="form-row">
                <div className="form-group">
                  <label>Name</label>
                  <input required value={form.name} placeholder="e.g. Wedding necklace, SGB 2023-24 Series III" onChange={e => setForm({ ...form, name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Form</label>
                  <select value={form.form} onChange={e => changeForm(e.target.value as GoldForm)}>
                    {(Object.keys(GOLD_FORM_LABELS) as GoldForm[]).map(f => (
                      <option key={f} value={f}>{GOLD_FORM_LABELS[f]}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>{gramForm ? 'Quantity (grams)' : 'Quantity (units)'}</label>
                  <input type="number" step="any" min="0" required value={form.quantity || ''} onChange={e => setForm({ ...form, quantity: parseFloat(e.target.value) || 0 })} />
                </div>
                {form.form === 'physical' && (
                  <div className="form-group">
                    <label>Purity</label>
                    <select value={form.purity} onChange={e => setForm({ ...form, purity: parseFloat(e.target.value), current_price: 0 })}>
                      {![24, 22, 18].includes(form.purity) && <option value={form.purity}>{form.purity}K</option>}
                      <option value={24}>24K</option>
                      <option value={22}>22K</option>
                      <option value={18}>18K</option>
                    </select>
                  </div>
                )}
                {form.form === 'etf' && (
                  <div className="form-group">
                    <label>NSE Symbol</label>
                    <input value={form.symbol} placeholder="e.g. GOLDBEES" onChange={e => setForm({ ...form, symbol: e.target.value })} />
                  </div>
                )}
              </div>
              <div className="form-row-3">
                <div className="form-group">
                  <label>Total Cost (₹)</label>
                  <input type="number" step="0.01" min="0" required value={form.purchase_price || ''} onChange={e => setForm({ ...form, purchase_price: parseFloat(e.target.value) || 0 })} />
                </div>
                <div className="form-group">
                  <label>Purchase Date</label>
                  <input type="date" required value={form.purchase_date} onChange={e => setForm({ ...form, purchase_date: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>{gramForm ? 'Current Price (₹/g)' : 'Current Price (₹/unit)'}</label>
                  {autoPrice ? (
                    <>
                      <input aria-label="Estimated current price per gram" readOnly value={estimate} placeholder={marketError || (marketRate && !estimate) ? 'Unavailable' : 'Fetching rate…'} />
                      <span className="text-muted text-sm" role="status">
                        {marketError || (marketRate
                          ? estimate
                            ? `${marketRate.stale ? 'Last available rate' : quotedPrice === undefined ? 'Estimate from 24K' : 'Published rate'} · ${GOLD_RATE_SOURCE_LABELS[marketRate.source]} · ${formatDate(marketRate.as_of)}`
                            : 'No published rate for this purity'
                          : 'Fetching the market rate…')}
                      </span>
                    </>
                  ) : (
                    <input type="number" step="0.01" min={gramForm ? '0.01' : '0'} required={gramForm} value={form.current_price || ''} onChange={e => setForm({ ...form, current_price: parseFloat(e.target.value) || 0 })} />
                  )}
                </div>
              </div>
              {gramForm && (
                <div className="form-group">
                  <label>
                    <input className="w-auto mr-2" type="checkbox" checked={form.manual_price} onChange={e => setForm({ ...form, manual_price: e.target.checked })} />Use a manual price
                  </label>
                  {autoPrice && <div className="text-muted text-sm">Updates daily. The published metal rate is not a final jewellery bill or buyback quote.</div>}
                </div>
              )}
              {form.form === 'sgb' && (
                <div className="form-row">
                  <div className="form-group">
                    <label>Interest Rate (% p.a.)</label>
                    <input type="number" step="0.01" min="0" value={form.interest_rate} onChange={e => setForm({ ...form, interest_rate: parseFloat(e.target.value) || 0 })} />
                  </div>
                  <div className="form-group">
                    <label>Maturity Date</label>
                    <input type="date" value={form.maturity_date} onChange={e => setForm({ ...form, maturity_date: e.target.value })} />
                  </div>
                </div>
              )}
              <div className="form-group">
                <label>Notes</label>
                <textarea rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editing ? 'Save Changes' : 'Add Holding'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
