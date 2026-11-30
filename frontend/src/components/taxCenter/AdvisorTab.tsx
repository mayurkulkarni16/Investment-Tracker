import { useState } from 'react';
import { Link } from 'react-router-dom';
import { familyTaxApi } from '../../api/tax';
import type { FamilyTaxReport, PlacementResult, TaxMeta } from '../../api/tax';
import { formatCurrency } from '../../utils/format';
import { apiErrorMessage } from '../../utils/errors';
import InfoTooltip from '../InfoTooltip';
import { DEFAULT_RETURNS } from './constants';
import ClubbingCard from './ClubbingCard';

export default function AdvisorTab({ report, meta, fy, readOnly, onSettingsChanged }: {
  report: FamilyTaxReport; meta: TaxMeta | null; fy: string; readOnly: boolean; onSettingsChanged: () => void;
}) {
  const instruments = meta?.instruments || {};
  const [amount, setAmount] = useState(500000);
  const [instrument, setInstrument] = useState('fd');
  const [ret, setRet] = useState(DEFAULT_RETURNS.fd);
  const [fundedBy, setFundedBy] = useState('');
  const [result, setResult] = useState<PlacementResult | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const run = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setLoading(true);
    try {
      const r = await familyTaxApi.placement({ fy, amount, instrument, expected_return_pct: ret, funded_by: fundedBy });
      setResult(r.data);
      setError('');
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to compute placement'));
    } finally {
      setLoading(false);
    }
  };

  if (report.members.length === 0) {
    return <div className="empty-state"><h3>Add family members first</h3><Link className="btn btn-primary" to="/family">Go to Family</Link></div>;
  }
  return (
    <div>
      <ClubbingCard report={report} readOnly={readOnly} onChanged={() => { setResult(null); onSettingsChanged(); }} />
      <div className="card mb-4">
        <h3 className="text-lg fw-semibold mb-1">Whose name should this investment be in?</h3>
        <p className="text-muted text-sm mb-3">
          Compares the extra household tax if the investment is held by each member, using their income this year, best regime and clubbing rules.
        </p>
        <form onSubmit={run}>
          <div className="form-row">
            <div className="form-group">
              <label>Amount (₹)</label>
              <input type="number" min="1" step="any" required value={amount || ''} onChange={e => setAmount(parseFloat(e.target.value) || 0)} />
            </div>
            <div className="form-group">
              <label>Investment</label>
              <select value={instrument} onChange={e => { setInstrument(e.target.value); setRet(DEFAULT_RETURNS[e.target.value] ?? ret); }}>
                {Object.entries(instruments).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Expected return (% a year)</label>
              <input type="number" min="0" max="50" step="0.1" value={ret} onChange={e => setRet(parseFloat(e.target.value) || 0)} />
            </div>
            <div className="form-group">
              <label>Whose money? <InfoTooltip tip="Income from money given to a spouse or minor child is taxed back to the giver. Gifts to adult children, parents and siblings are not clubbed." /></label>
              <select value={fundedBy} onChange={e => setFundedBy(e.target.value)}>
                <option value="">Each member's own money</option>
                {report.members.map(m => <option key={m.profile_id} value={m.profile_id}>{m.name}</option>)}
              </select>
            </div>
          </div>
          <div className="modal-actions" style={{ justifyContent: 'flex-start' }}>
            <button type="submit" className="btn btn-primary" disabled={loading || amount <= 0}>{loading ? 'Calculating…' : 'Compare members'}</button>
          </div>
        </form>
        {error && <div className="text-danger text-sm mt-2">{error}</div>}
      </div>

      {result && (
        <div>
          <div className="table-container mb-3">
            <table>
              <thead>
                <tr>
                  <th>Hold in name of</th>
                  <th>Taxed in hands of</th>
                  <th className="text-right">Yearly return</th>
                  <th className="text-right">Tax on it</th>
                  <th className="text-right">Deduction saving</th>
                  <th className="text-right">Post-tax return</th>
                  <th className="text-right">Post-tax yield</th>
                </tr>
              </thead>
              <tbody>
                {result.options.map(o => (
                  <tr key={o.profile_id} style={{ opacity: o.eligible ? 1 : 0.55, background: o.profile_id === result.best_profile_id ? 'var(--success-soft)' : undefined }}>
                    <td>
                      <strong>{o.name}</strong>
                      {o.profile_id === result.best_profile_id && <span className="badge badge-active ml-1">Best</span>}
                      {!o.eligible && <span className="badge badge-overdue ml-1">Not eligible</span>}
                      {o.notes.length > 0 && <div className="text-muted text-xs">{o.notes.join(' ')}</div>}
                    </td>
                    <td>{o.taxpayer_name}</td>
                    <td className="text-right">{formatCurrency(o.annual_income)}</td>
                    <td className="text-right">{formatCurrency(o.incremental_tax)}</td>
                    <td className="text-right text-success">{o.deduction_saving > 0 ? formatCurrency(o.deduction_saving) : '—'}</td>
                    <td className="text-right fw-semibold">{formatCurrency(o.post_tax_income)}</td>
                    <td className="text-right">{o.post_tax_yield_pct.toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.notes.length > 0 && (
            <ul className="text-sm text-muted" style={{ paddingLeft: 18 }}>
              {result.notes.map((n, i) => <li key={i}>{n}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
