import type { HomeLoan } from '../../types';
import { formatCurrency, formatDate } from '../../utils/format';

export default function LoanHistory({ loan: l }: { loan: HomeLoan }) {
  return (
    <div className="mt-3">
      {l.emis_paid?.length > 0 && (
        <div className="mb-3">
          <strong className="text-md">EMI History</strong>
          <table className="text-sm mt-2">
            <thead><tr><th>Month</th><th className="num">EMI</th><th className="num">Principal</th><th className="num">Interest</th><th className="num">Outstanding</th><th>Paid On</th></tr></thead>
            <tbody>
              {[...l.emis_paid].reverse().map(e => (
                <tr key={e.emi_id}>
                  <td>{e.month}</td>
                  <td className="num">{formatCurrency(e.emi_amount)}</td>
                  <td className="num">{formatCurrency(e.principal_portion)}</td>
                  <td className="num">{formatCurrency(e.interest_portion)}</td>
                  <td className="num">{formatCurrency(e.outstanding_after)}</td>
                  <td>{e.paid_date ? formatDate(e.paid_date) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {l.prepayments?.length > 0 && (
        <div className="mb-3">
          <strong className="text-md">Prepayments</strong>
          <table className="text-sm mt-2">
            <thead><tr><th>Date</th><th className="num">Amount</th><th>Type</th><th>Notes</th></tr></thead>
            <tbody>
              {l.prepayments.map(p => (
                <tr key={p.prepayment_id}>
                  <td>{formatDate(p.date)}</td>
                  <td className="num">{formatCurrency(p.amount)}</td>
                  <td><span className="fw-semibold" style={{ padding: '2px 6px', borderRadius: 4, fontSize: 10, background: p.type === 'foreclosure' ? 'var(--danger-soft)' : 'var(--success-soft)', color: p.type === 'foreclosure' ? 'var(--danger-text)' : 'var(--success-text)' }}>{p.type.replace('_', ' ').toUpperCase()}</span></td>
                  <td>{p.notes || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {l.rate_change_history?.length > 0 && (
        <div>
          <strong className="text-md">Rate Change History</strong>
          <table className="text-sm mt-2">
            <thead><tr><th>Date</th><th>Old Rate</th><th>New Rate</th><th className="num">New EMI</th></tr></thead>
            <tbody>
              {l.rate_change_history.map((r, i) => (
                <tr key={`${r.effective_date}-${r.new_rate}-${i}`}>
                  <td>{formatDate(r.effective_date)}</td>
                  <td>{r.old_rate}%</td>
                  <td>{r.new_rate}%</td>
                  <td className="num">{formatCurrency(r.new_emi)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {l.pre_emis_paid?.length > 0 && (
        <div className="mt-3">
          <strong className="text-md">Pre-EMI History (auto-generated per disbursement)</strong>
          <table className="text-sm mt-2">
            <thead><tr><th>Month</th><th className="num">Tranche Amt</th><th>Rate</th><th>Days</th><th className="num">Pre-EMI Interest</th><th>Paid On</th></tr></thead>
            <tbody>
              {[...l.pre_emis_paid].reverse().map(pe => (
                <tr key={pe.pre_emi_id}>
                  <td>{pe.month}</td>
                  <td className="num">{formatCurrency(pe.tranche_amount)}</td>
                  <td>{pe.interest_rate}%</td>
                  <td>{pe.days_charged}/{pe.days_in_month}</td>
                  <td className="num">{formatCurrency(pe.interest_amount)}</td>
                  <td>{pe.paid_date ? formatDate(pe.paid_date) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
