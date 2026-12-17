import type { AddDisbursementRequest, AddPrepaymentRequest, ChangeRateRequest, HomeLoanEMIRequest } from '../../types';
import type { FormModalProps } from './homeLoanUtils';

const optionalAmount = (value: string) => (value === '' ? undefined : parseFloat(value));

export function RecordEMIModal({ form, setForm, onSubmit, onClose, editing }: FormModalProps<HomeLoanEMIRequest>) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>{editing ? 'Edit EMI Payment' : 'Record EMI Payment'}</h2>
        <form onSubmit={onSubmit}>
          <div className="form-group"><label>Month (e.g., 2026-04)</label><input required pattern="\d{4}-\d{2}" placeholder="2026-04" value={form.month} onChange={e => setForm({ ...form, month: e.target.value })} /></div>
          <div className="form-group"><label>Paid Date</label><input type="date" required value={form.paid_date} onChange={e => setForm({ ...form, paid_date: e.target.value })} /></div>
          <div className="form-group">
            <label>Actual EMI amount (₹, optional)</label>
            <input type="number" step="0.01" min="0" placeholder="Leave blank to calculate" value={form.amount ?? ''} onChange={e => setForm({ ...form, amount: optionalAmount(e.target.value) })} />
            <div className="text-xs text-muted mt-1">Use the amount on your bank statement. It also carries forward until the next tranche changes the EMI.</div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">{editing ? 'Save' : 'Record Payment'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function PrepaymentModal({ form, setForm, onSubmit, onClose, editing }: FormModalProps<AddPrepaymentRequest>) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>{editing ? 'Edit Prepayment' : 'Add Prepayment'}</h2>
        <form onSubmit={onSubmit}>
          <div className="form-group"><label>Date</label><input type="date" required value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></div>
          <div className="form-group"><label>Amount (₹)</label><input type="number" step="0.01" required value={form.amount || ''} onChange={e => setForm({ ...form, amount: parseFloat(e.target.value) })} /></div>
          <div className="form-group"><label>Type</label>
            <select value={form.type} onChange={e => setForm({ ...form, type: e.target.value as 'part_payment' | 'foreclosure' })}>
              <option value="part_payment">Part Payment</option>
              <option value="foreclosure">Foreclosure</option>
            </select>
          </div>
          <div className="form-group"><label>Notes</label><textarea value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })} rows={2} /></div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">{editing ? 'Save' : 'Add Prepayment'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function RateChangeModal({ form, setForm, onSubmit, onClose, editing }: FormModalProps<ChangeRateRequest>) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>{editing ? 'Edit Rate Change' : 'Change Interest Rate'}</h2>
        <p className="text-md text-muted mb-3">The EMI stays the same and the remaining tenure adjusts, as banks do for floating-rate loans.</p>
        <form onSubmit={onSubmit}>
          <div className="form-group"><label>Effective Date</label><input type="date" required value={form.effective_date} onChange={e => setForm({ ...form, effective_date: e.target.value })} /></div>
          <div className="form-group"><label>New Rate (%)</label><input type="number" step="0.01" required value={form.new_rate || ''} onChange={e => setForm({ ...form, new_rate: parseFloat(e.target.value) })} /></div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">{editing ? 'Save' : 'Update Rate'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function DisbursementModal({ form, setForm, onSubmit, onClose, editing }: FormModalProps<AddDisbursementRequest>) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>{editing ? 'Edit Disbursement Tranche' : 'Add Disbursement Tranche'}</h2>
        <p className="text-md text-muted mb-3">Interest on the tranche for the rest of its month is charged as pre-EMI. The EMI is recalculated over the full tenure from the second EMI after the disbursement.</p>
        <form onSubmit={onSubmit}>
          <div className="form-group"><label>Disbursement Date</label><input type="date" required value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></div>
          <div className="form-group"><label>Amount (₹)</label><input type="number" step="0.01" required value={form.amount || ''} onChange={e => setForm({ ...form, amount: parseFloat(e.target.value) })} /></div>
          <div className="form-group"><label>Actual pre-EMI (₹, optional)</label><input type="number" step="0.01" min="0" placeholder="Leave blank to calculate" value={form.pre_emi_amount || ''} onChange={e => setForm({ ...form, pre_emi_amount: optionalAmount(e.target.value) })} /></div>
          <div className="form-group"><label>Notes</label><textarea value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })} rows={2} /></div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">{editing ? 'Save' : 'Add Disbursement'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function MarkCompleteModal({ onConfirm, onClose }: { onConfirm: () => void; onClose: () => void }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>Mark Construction Complete</h2>
        <p className="text-md text-muted mb-3">All tranches disbursed? Mark construction as complete. No more disbursements will be expected and the "Add Disbursement" option will be removed.</p>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={onConfirm}>Mark Complete</button>
        </div>
      </div>
    </div>
  );
}
