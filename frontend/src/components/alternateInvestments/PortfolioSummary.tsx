import type { AlternateInvestment } from '../../types';
import { formatCurrency, formatPercent } from '../../utils/format';
import InfoTooltip from '../InfoTooltip';

// Overdue banner and summary stat cards for the investments currently shown.
export default function PortfolioSummary({ shown }: { shown: AlternateInvestment[] }) {
  const active = shown.filter(i => i.status === 'active');
  const totalInvested = shown.reduce((s, i) => s + i.investment_amount, 0);
  const totalReceived = shown.reduce((s, i) => s + i.total_payouts_received + i.buyback_received, 0);
  const bookValue = shown.reduce((s, i) => s + i.current_value, 0);
  const netReturn = shown.reduce((s, i) => s + i.total_return, 0);
  const overdueCount = shown.reduce((s, i) => s + i.overdue_count, 0);
  const overdueAmount = shown.reduce((s, i) => s + i.overdue_amount, 0);
  const monthlyIncome = active.reduce((s, i) => s + i.monthly_payout, 0);
  const avgXirr = totalInvested > 0 ? shown.reduce((s, i) => s + i.xirr * i.investment_amount, 0) / totalInvested : 0;

  return (
    <>
      {overdueCount > 0 && (
        <div className="card mb-4" style={{ borderLeft: '4px solid var(--danger)' }}>
          <strong className="text-danger">
            {overdueCount} payout{overdueCount > 1 ? 's' : ''} overdue ({formatCurrency(overdueAmount)})
          </strong>
          <div className="text-muted text-md mt-1">
            Payouts more than 5 days past their scheduled date. Follow up with the provider, and keep the written agreement and payment records.
          </div>
        </div>
      )}

      {shown.length > 0 && (
        <div className="card-grid stat-grid mb-5">
          <div className="stat-card">
            <div className="label">Units (active)</div>
            <div className="value">{active.reduce((s, i) => s + i.units, 0)}</div>
          </div>
          <div className="stat-card">
            <div className="label">Total Invested</div>
            <div className="value">{formatCurrency(totalInvested)}</div>
          </div>
          <div className="stat-card">
            <div className="label">Expected Monthly Income</div>
            <div className="value">{formatCurrency(monthlyIncome)}</div>
          </div>
          <div className="stat-card">
            <div className="label">Received So Far</div>
            <div className="value positive">{formatCurrency(totalReceived)}</div>
          </div>
          <div className="stat-card">
            <div className="label">Capital Recovered<InfoTooltip tip="Payouts and buyback received, as a share of the amount invested." /></div>
            <div className="value">{totalInvested > 0 ? (totalReceived / totalInvested * 100).toFixed(1) : '0.0'}%</div>
          </div>
          <div className="stat-card">
            <div className="label">Book Value<InfoTooltip tip="Per investment: straight-line from cost down to the buyback value, held at cost, or the value you entered." /></div>
            <div className="value">{formatCurrency(bookValue)}</div>
          </div>
          <div className="stat-card">
            <div className="label">Net Return<InfoTooltip tip="Received + book value − invested." /></div>
            <div className={`value ${netReturn >= 0 ? 'positive' : 'negative'}`}>{formatCurrency(netReturn)}</div>
          </div>
          <div className="stat-card">
            <div className="label">Overdue</div>
            <div className={`value ${overdueCount > 0 ? 'negative' : ''}`}>{overdueCount > 0 ? `${overdueCount} · ${formatCurrency(overdueAmount)}` : 'None'}</div>
          </div>
          <div className="stat-card">
            <div className="label">Avg XIRR<InfoTooltip tip="Based on payouts actually received plus current book value." /></div>
            <div className={`value ${avgXirr >= 0 ? 'positive' : 'negative'}`}>{formatPercent(avgXirr)}</div>
          </div>
        </div>
      )}
    </>
  );
}
