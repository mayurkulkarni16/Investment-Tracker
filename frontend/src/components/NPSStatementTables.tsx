import type { AddNPSContributionRequest, NPSNAVValuation, NPSStatement } from '../types';
import { formatDate } from '../utils/format';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format;
const decimal = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 4 }).format;
const schemes: Record<string, string> = { E: 'Equity (E)', C: 'Corporate bonds (C)', G: 'Government securities (G)', A: 'Alternatives (A)' };

export function StatementBalance({ statement }: { statement: NPSStatement }) {
  const total = statement.holdings.reduce((sum, h) => sum + h.value, 0);
  return <>
    <p className="mb-2"><strong>{currency(total)}</strong> in scheme holdings as of {formatDate(statement.period_to)}</p>
    <div className="table-container">
      <table>
        <thead><tr><th>Scheme</th><th>Units</th><th>NAV</th><th>Value</th></tr></thead>
        <tbody>{statement.holdings.map(h => <tr key={h.scheme}><td>{schemes[h.scheme]}</td><td>{decimal(h.units)}</td><td>{decimal(h.nav)}</td><td>{currency(h.value)}</td></tr>)}</tbody>
      </table>
    </div>
  </>;
}

export function NAVValuation({ valuation }: { valuation: NPSNAVValuation }) {
  return <>
    <p className="mb-2">
      <strong>{currency(valuation.holdings_value + valuation.contributions_after)}</strong> at NPS Trust NAVs of {formatDate(valuation.nav_date)}
      {' '}(units as of {formatDate(valuation.units_as_of)}{valuation.contributions_after > 0 && <>, plus {currency(valuation.contributions_after)} of later contributions at cost</>})
    </p>
    <div className="table-container">
      <table>
        <thead><tr><th>Scheme</th><th>Units</th><th>Latest NAV</th><th>Value</th></tr></thead>
        <tbody>{valuation.schemes.map(s => <tr key={s.scheme_id}><td title={s.scheme_name}>{schemes[s.scheme] ?? s.scheme}</td><td>{decimal(s.units)}</td><td>{decimal(s.nav)}</td><td>{currency(s.value)}</td></tr>)}</tbody>
      </table>
    </div>
  </>;
}

export function StatementTransactions({ statement }: { statement: NPSStatement }) {
  return <div className="table-container" style={{ maxHeight: '40vh' }}>
    <table>
      <thead><tr><th>Date</th><th>Scheme</th><th>Description</th><th>Amount</th><th>NAV</th><th>Units</th></tr></thead>
      <tbody>{statement.transactions.map((t, i) => <tr key={i}>
        <td>{formatDate(t.date)}</td><td>{t.scheme}</td><td>{t.description}</td>
        <td>{t.amount == null ? '-' : currency(t.amount)}</td><td>{t.nav == null ? '-' : decimal(t.nav)}</td><td>{decimal(t.units)}</td>
      </tr>)}</tbody>
    </table>
  </div>;
}

export function NPSContributions({ contributions }: { contributions: (AddNPSContributionRequest & { fy?: string })[] }) {
  if (!contributions.length) return <p className="text-muted">No contributions to show.</p>;
  const showFY = contributions.some(row => row.fy);
  return <div className="table-container" style={{ maxHeight: '32vh' }}>
    <table>
      <thead><tr><th>Date</th><th>Type</th><th>Amount</th>{showFY && <th>FY</th>}</tr></thead>
      <tbody>{contributions.map((c, i) => <tr key={i}>
        <td>{formatDate(c.date)}</td><td>{c.type === 'employer' ? 'Employer' : 'Self / employee'}</td><td>{currency(c.amount)}</td>{showFY && <td>{c.fy}</td>}
      </tr>)}</tbody>
    </table>
  </div>;
}
