import type { CapitalGainsSummary } from '../../types';
import { formatCurrency } from '../../utils/format';

export default function CapitalGainsTab({ cg }: { cg: CapitalGainsSummary }) {
  return (
    <div>
      <div className="card-grid stat-grid mb-4">
        <div className="stat-card">
          <div className="label">Equity LTCG</div>
          <div className="value">{formatCurrency(cg.ltcg)}</div>
          <div className="text-muted text-sm">Tax: {formatCurrency(cg.ltcg_tax)} (Exempt: {formatCurrency(cg.ltcg_exemption)})</div>
        </div>
        <div className="stat-card">
          <div className="label">Equity STCG</div>
          <div className="value">{formatCurrency(cg.stcg)}</div>
          <div className="text-muted text-sm">Tax: {formatCurrency(cg.stcg_tax)}</div>
        </div>
        {(cg.slab_gains || 0) !== 0 && (
          <div className="stat-card">
            <div className="label">Debt fund gains</div>
            <div className="value">{formatCurrency(cg.slab_gains || 0)}</div>
            <div className="text-muted text-sm">Taxed at the holder's slab rate</div>
          </div>
        )}
        <div className="stat-card">
          <div className="label">Equity Gains Tax</div>
          <div className="value negative">{formatCurrency(cg.total_tax)}</div>
        </div>
      </div>

      {cg.harvesting_tips && cg.harvesting_tips.length > 0 && (
        <div className="card mb-4" style={{ background: 'var(--success-soft)', border: '1px solid var(--success)' }}>
          <h3 className="fw-semibold mb-2" style={{ fontSize: 15, color: 'var(--success-text)' }}>Tax Harvesting Tips</h3>
          <ul className="m-0 text-md" style={{ paddingLeft: 18 }}>
            {cg.harvesting_tips.map((tip, i) => (
              <li className="mb-1" key={i}>{tip}</li>
            ))}
          </ul>
        </div>
      )}

      {cg.entries?.length > 0 && (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Investment</th>
                <th>Buy Date</th>
                <th className="text-right">Buy</th>
                <th className="text-right">Sell</th>
                <th className="text-right">Gain</th>
                <th>Holding</th>
                <th>Type</th>
                <th className="text-right">Tax</th>
              </tr>
            </thead>
            <tbody>
              {cg.entries.map((e, i) => (
                <tr key={i}>
                  <td>
                    {e.investment_name} <span className="text-muted text-xs">({e.investment_type})</span>
                    {e.grandfathered && <span className="text-warning ml-1" style={{ fontSize: 10, background: 'var(--warning-soft)', borderRadius: 4, padding: '1px 5px' }}>GF</span>}
                  </td>
                  <td className="text-muted text-sm">{e.buy_date}</td>
                  <td className="text-right">{formatCurrency(e.buy_amount)}</td>
                  <td className="text-right">{formatCurrency(e.sell_amount)}</td>
                  <td className={`text-right ${e.gain >= 0 ? 'text-success' : 'text-danger'}`}>{formatCurrency(e.gain)}</td>
                  <td className="text-muted text-sm">{e.holding_days > 365 ? `${Math.floor(e.holding_days / 365)}y ${Math.floor((e.holding_days % 365) / 30)}m` : `${e.holding_days}d`}</td>
                  <td>
                    {e.is_equity === false ? 'Slab' : e.is_long_term ? 'LTCG' : 'STCG'}
                    <span className="text-muted text-xs"> @{e.is_equity === false ? 'slab' : `${e.tax_rate}%`}</span>
                  </td>
                  <td className="text-right">{e.is_equity === false ? '—' : formatCurrency(e.tax_liability)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
