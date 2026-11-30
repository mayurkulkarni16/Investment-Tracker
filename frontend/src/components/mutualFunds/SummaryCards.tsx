import type { SIP } from '../../types';
import { formatCurrency, formatPercent } from '../../utils/format';
import type { FundTotals } from './helpers';

export function FundSummaryCards({ totalInvested, totalCurrent, totalGain, totalGainPct, avgXirr }: FundTotals) {
  return (
    <div className="card-grid stat-grid mb-5">
      <div className="stat-card">
        <div className="label">Invested</div>
        <div className="value">{formatCurrency(totalInvested)}</div>
      </div>
      <div className="stat-card">
        <div className="label">Current value</div>
        <div className="value">{formatCurrency(totalCurrent)}</div>
      </div>
      <div className="stat-card">
        <div className="label">Gain / loss</div>
        <div className={`value ${totalGain >= 0 ? 'positive' : 'negative'}`}>{totalGain >= 0 ? '+' : ''}{formatCurrency(totalGain)}</div>
        <span className={`pill ${totalGain >= 0 ? 'pill-up' : 'pill-down'} mt-1`}>{formatPercent(totalGainPct)}</span>
      </div>
      <div className="stat-card">
        <div className="label">Avg XIRR</div>
        <div className={`value ${avgXirr >= 0 ? 'positive' : 'negative'}`}>{formatPercent(avgXirr)}</div>
        <div className="text-muted text-sm" style={{ marginTop: 2 }}>Weighted by amount invested</div>
      </div>
    </div>
  );
}

export function SipSummaryCards({ sips }: { sips: SIP[] }) {
  const activeSIPs = sips.filter(s => s.status === 'active');
  const pendingCount = sips.reduce((s, p) => s + (p.pending_installments || 0), 0);
  const pendingAmount = sips.reduce((s, p) => s + (p.pending_amount || 0), 0);
  return (
    <div className="card-grid stat-grid mb-5">
      <div className="stat-card">
        <div className="label">Active SIPs</div>
        <div className="value">{activeSIPs.length}<span className="text-muted text-base fw-medium"> of {sips.length}</span></div>
      </div>
      <div className="stat-card">
        <div className="label">Monthly SIP amount</div>
        <div className="value">{formatCurrency(activeSIPs.reduce((s, p) => s + p.amount, 0))}</div>
      </div>
      <div className="stat-card">
        <div className="label">Total invested via SIP</div>
        <div className="value">{formatCurrency(sips.reduce((s, p) => s + p.total_invested, 0))}</div>
      </div>
      {pendingCount > 0 && (
        <div className="stat-card" style={{ background: 'var(--warning-soft)' }}>
          <div className="label">To confirm</div>
          <div className="value">{pendingCount}<span className="text-muted text-base fw-medium"> · {formatCurrency(pendingAmount)}</span></div>
          <div className="text-muted text-sm" style={{ marginTop: 2 }}>Not counted until confirmed</div>
        </div>
      )}
    </div>
  );
}
