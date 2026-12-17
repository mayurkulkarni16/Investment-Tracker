import { Pencil, Trash2 } from 'lucide-react';
import type { EMIEntry, HomeLoan, Prepayment, RateChangeEntry } from '../../types';
import { formatCurrency, formatDate } from '../../utils/format';
import RowActions from '../RowActions';

export interface LoanHistoryActions {
  onEditEMI: (loan: HomeLoan, emi: EMIEntry) => void;
  onDeleteEMI: (loan: HomeLoan, emi: EMIEntry) => void;
  onEditPrepayment: (loan: HomeLoan, prepayment: Prepayment) => void;
  onDeletePrepayment: (loan: HomeLoan, prepayment: Prepayment) => void;
  onEditRateChange: (loan: HomeLoan, rateChange: RateChangeEntry) => void;
  onDeleteRateChange: (loan: HomeLoan, rateChange: RateChangeEntry) => void;
}

interface LoanHistoryProps {
  loan: HomeLoan;
  isViewOnly: boolean;
  actions: LoanHistoryActions;
}

const months = (n?: number) => (n ? `${Math.floor(n / 12)}y ${n % 12}m` : '-');

export default function LoanHistory({ loan: l, isViewOnly, actions }: LoanHistoryProps) {
  const rowActions = (what: string, onEdit: () => void, onDelete: () => void) => !isViewOnly && (
    <td className="text-right">
      <RowActions label={`Actions for ${what}`} actions={[
        { label: 'Edit', icon: Pencil, onClick: onEdit },
        { label: 'Delete', icon: Trash2, onClick: onDelete, danger: true },
      ]} />
    </td>
  );
  const actionHeader = !isViewOnly && <th aria-label="Actions" />;

  return (
    <div className="mt-3">
      {l.emis_paid?.length > 0 && (
        <div className="mb-3">
          <strong className="text-md">EMI History</strong>
          <table className="text-sm mt-2">
            <thead><tr><th>Month</th><th className="num">EMI</th><th className="num">Principal</th><th className="num">Interest</th><th className="num">Outstanding</th><th>Paid On</th>{actionHeader}</tr></thead>
            <tbody>
              {[...l.emis_paid].reverse().map(e => (
                <tr key={e.emi_id}>
                  <td>{e.month}</td>
                  <td className="num">
                    {formatCurrency(e.emi_amount)}
                    {!!e.amount_override && <span className="text-xs text-muted" title="Actual amount charged by the bank"> (bank)</span>}
                  </td>
                  <td className="num">{formatCurrency(e.principal_portion)}</td>
                  <td className="num">{formatCurrency(e.interest_portion)}</td>
                  <td className="num">{formatCurrency(e.outstanding_after)}</td>
                  <td>{e.paid_date ? formatDate(e.paid_date) : '-'}</td>
                  {rowActions(`EMI ${e.month}`, () => actions.onEditEMI(l, e), () => actions.onDeleteEMI(l, e))}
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
            <thead><tr><th>Date</th><th className="num">Amount</th><th>Type</th><th>Notes</th>{actionHeader}</tr></thead>
            <tbody>
              {l.prepayments.map(p => (
                <tr key={p.prepayment_id}>
                  <td>{formatDate(p.date)}</td>
                  <td className="num">{formatCurrency(p.amount)}</td>
                  <td><span className="fw-semibold" style={{ padding: '2px 6px', borderRadius: 4, fontSize: 10, background: p.type === 'foreclosure' ? 'var(--danger-soft)' : 'var(--success-soft)', color: p.type === 'foreclosure' ? 'var(--danger-text)' : 'var(--success-text)' }}>{p.type.replace('_', ' ').toUpperCase()}</span></td>
                  <td>{p.notes || '-'}</td>
                  {rowActions(`prepayment on ${formatDate(p.date)}`, () => actions.onEditPrepayment(l, p), () => actions.onDeletePrepayment(l, p))}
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
            <thead><tr><th>Date</th><th>Old Rate</th><th>New Rate</th><th className="num">EMI After</th><th className="num">Tenure After</th>{actionHeader}</tr></thead>
            <tbody>
              {l.rate_change_history.map((r, i) => (
                <tr key={r.rate_change_id || `${r.effective_date}-${r.new_rate}-${i}`}>
                  <td>{formatDate(r.effective_date)}</td>
                  <td>{r.old_rate}%</td>
                  <td>{r.new_rate}%</td>
                  <td className="num">{formatCurrency(r.new_emi)}</td>
                  <td className="num">{months(r.new_tenure)}</td>
                  {rowActions(`rate change on ${formatDate(r.effective_date)}`, () => actions.onEditRateChange(l, r), () => actions.onDeleteRateChange(l, r))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {l.pre_emis_paid?.length > 0 && (
        <div className="mt-3">
          <strong className="text-md">Pre-EMI History (per disbursement; edit the tranche to change it)</strong>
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
