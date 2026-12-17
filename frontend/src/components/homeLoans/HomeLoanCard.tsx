import { FileUp, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import type { AmortizationEntry, DisbursementEntry, HomeLoan } from '../../types';
import { formatCurrency, formatDate } from '../../utils/format';
import RowActions from '../RowActions';
import LoanHistory, { type LoanHistoryActions } from './LoanHistory';
import AmortizationSchedule from './AmortizationSchedule';

interface HomeLoanCardProps {
  loan: HomeLoan;
  isViewOnly: boolean;
  isHistoryOpen: boolean;
  isAmortOpen: boolean;
  amortization: AmortizationEntry[] | null;
  onRecordEMI: (id: string) => void;
  onAddDisbursement: (id: string) => void;
  onMarkComplete: (id: string) => void;
  onPrepay: (id: string) => void;
  onChangeRate: (id: string) => void;
  onToggleAmortization: (id: string) => void;
  onToggleHistory: () => void;
  onEdit: (loan: HomeLoan) => void;
  onRecalculate: (id: string) => void;
  onImportStatement: (loan: HomeLoan) => void;
  onEditDisbursement: (loan: HomeLoan, disbursement: DisbursementEntry) => void;
  onDeleteDisbursement: (loan: HomeLoan, disbursement: DisbursementEntry) => void;
  historyActions: LoanHistoryActions;
  onDelete: (id: string) => void;
}

export default function HomeLoanCard({
  loan: l, isViewOnly, isHistoryOpen, isAmortOpen, amortization,
  onRecordEMI, onAddDisbursement, onMarkComplete, onPrepay, onChangeRate,
  onToggleAmortization, onToggleHistory, onEdit, onRecalculate, onImportStatement,
  onEditDisbursement, onDeleteDisbursement, historyActions, onDelete,
}: HomeLoanCardProps) {
  return (
    <div className="card p-5">
      <div className="flex justify-between items-start mb-3">
        <div>
          <h3 className="m-0">{l.bank_name}</h3>
          <div className="text-muted text-sm">
            A/C: {l.loan_account_number || '-'} | {l.property_address || 'No address'}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs fw-semibold" style={{ padding: '3px 10px', borderRadius: 12, background: l.status === 'active' ? 'var(--success-soft)' : l.status === 'closed' ? 'var(--primary-soft)' : 'var(--warning-soft)', color: l.status === 'active' ? 'var(--success-text)' : l.status === 'closed' ? 'var(--primary-text)' : 'var(--warning-text)' }}>{l.status.toUpperCase()}</span>
          <span className="text-xs fw-semibold" style={{ padding: '3px 10px', borderRadius: 12, background: l.rate_type === 'floating' ? 'var(--pink-soft)' : 'var(--indigo-soft)', color: l.rate_type === 'floating' ? 'var(--danger-text)' : 'var(--primary-text)' }}>{l.rate_type.toUpperCase()}</span>
          {l.is_under_construction && (
            <span className="text-xs fw-semibold text-warning" style={{ padding: '3px 10px', borderRadius: 12, background: 'var(--warning-soft)' }}>CONSTRUCTION</span>
          )}
        </div>
      </div>

      <div className="grid gap-3 mb-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
        <div><div className="text-muted text-sm">Sanctioned</div><strong>{formatCurrency(l.sanctioned_amount)}</strong></div>
        <div><div className="text-muted text-sm">Disbursed</div><strong>{formatCurrency(l.disbursed_amount)}</strong>{l.is_under_construction && l.sanctioned_amount > 0 && <span className="text-xs text-muted"> ({Math.round(l.disbursed_amount / l.sanctioned_amount * 100)}%)</span>}</div>
        <div><div className="text-muted text-sm">Outstanding</div><strong>{formatCurrency(l.outstanding_principal)}</strong></div>
        <div><div className="text-muted text-sm">Interest Rate</div><strong>{l.interest_rate}%</strong></div>
        <div><div className="text-muted text-sm">EMI</div><strong>{formatCurrency(l.emi_amount)}</strong></div>
        <div><div className="text-muted text-sm">Tenure</div><strong>{Math.floor(l.tenure_months / 12)}y {l.tenure_months % 12}m</strong></div>
        <div><div className="text-muted text-sm">Remaining</div><strong>{Math.floor(l.remaining_tenure_months / 12)}y {l.remaining_tenure_months % 12}m</strong></div>
        <div><div className="text-muted text-sm">Principal Paid</div><strong>{formatCurrency(l.total_principal_paid)}</strong></div>
        <div><div className="text-muted text-sm">Interest Paid</div><strong>{formatCurrency(l.total_interest_paid)}</strong></div>
        {l.total_pre_emi_paid > 0 && <div><div className="text-muted text-sm">Pre-EMI Paid</div><strong className="negative">{formatCurrency(l.total_pre_emi_paid)}</strong></div>}
      </div>

      {/* Tranche disbursements (kept visible after construction completes so they stay editable) */}
      {l.disbursements?.length > 0 && (
        <div className="mb-3 text-md" style={{ background: 'var(--warning-soft)', padding: '8px 12px', borderRadius: 6 }}>
          <strong>Disbursements ({l.disbursements.length} tranche{l.disbursements.length > 1 ? 's' : ''}):</strong>
          <div className="flex gap-3 mt-1 flex-wrap">
            {l.disbursements.map(d => (
              <span className="text-sm flex items-center" key={d.disbursement_id}>
                <span>
                  T{d.tranche}: {formatCurrency(d.amount)} ({formatDate(d.date)})
                  {d.pre_emi_amount > 0 && <span className="text-warning"> — Pre-EMI: {formatCurrency(d.pre_emi_amount)} ({d.pre_emi_days}/{d.days_in_month} days){!!d.pre_emi_override && ' (bank)'}</span>}
                </span>
                {!isViewOnly && (
                  <RowActions label={`Actions for tranche ${d.tranche}`} actions={[
                    { label: 'Edit tranche', icon: Pencil, onClick: () => onEditDisbursement(l, d) },
                    { label: 'Delete tranche', icon: Trash2, onClick: () => onDeleteDisbursement(l, d), danger: true, hidden: l.disbursements.length < 2 },
                  ]} />
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Tax benefits */}
      {(l.interest_paid_this_fy > 0 || l.principal_paid_this_fy > 0 || l.pre_emi_paid_this_fy > 0) && (
        <div className="mb-3 text-md" style={{ background: 'var(--primary-soft)', padding: '8px 12px', borderRadius: 6 }}>
          <strong>Tax Benefits (Current FY):</strong>{' '}
          Sec 24(b) Interest: {formatCurrency(Math.min(l.interest_paid_this_fy, 200000))} (max ₹2L)
          {l.pre_emi_paid_this_fy > 0 && <span> (incl. Pre-EMI: {formatCurrency(l.pre_emi_paid_this_fy)})</span>}
          {' '}| Sec 80C Principal: {formatCurrency(Math.min(l.principal_paid_this_fy, 150000))} (max ₹1.5L)
        </div>
      )}

      {l.co_borrower && (
        <div className="text-muted text-sm mb-2">Co-borrower: {l.co_borrower}</div>
      )}

      <div className="flex flex-wrap gap-2">
        {l.status === 'active' && (
          <>
            {!isViewOnly && <button className="btn btn-sm btn-outline" onClick={() => onRecordEMI(l.id)}>Record EMI</button>}
            {l.is_under_construction && (
              <>
                {!isViewOnly && <button className="btn btn-sm btn-outline" onClick={() => onAddDisbursement(l.id)}>Add Disbursement</button>}
                {!isViewOnly && <button className="btn btn-sm btn-primary" onClick={() => onMarkComplete(l.id)}>Mark Construction Complete</button>}
              </>
            )}
            {!isViewOnly && <button className="btn btn-sm btn-outline" onClick={() => onPrepay(l.id)}>Prepayment</button>}
            {!isViewOnly && l.rate_type === 'floating' && <button className="btn btn-sm btn-outline" onClick={() => onChangeRate(l.id)}>Change Rate</button>}
          </>
        )}
        <button className="btn btn-sm btn-outline" onClick={() => onToggleAmortization(l.id)}>
          {isAmortOpen ? 'Hide' : 'Amortization'}
        </button>
        <button className="btn btn-sm btn-outline" onClick={onToggleHistory}>
          History ({(l.emis_paid?.length || 0) + (l.prepayments?.length || 0) + (l.pre_emis_paid?.length || 0)})
        </button>
        {!isViewOnly && (
          <RowActions
            label={`More actions for ${l.bank_name} loan`}
            actions={[
              { label: 'Edit loan', icon: Pencil, onClick: () => onEdit(l) },
              { label: 'Import statement', icon: FileUp, onClick: () => onImportStatement(l) },
              { label: 'Recalculate history', icon: RotateCcw, onClick: () => onRecalculate(l.id) },
              { label: 'Delete loan', icon: Trash2, onClick: () => onDelete(l.id), danger: true },
            ]}
          />
        )}
      </div>

      {/* EMI + Prepayment History */}
      {isHistoryOpen && <LoanHistory loan={l} isViewOnly={isViewOnly} actions={historyActions} />}

      {/* Amortization Schedule */}
      {isAmortOpen && amortization && <AmortizationSchedule amortization={amortization} />}
    </div>
  );
}
