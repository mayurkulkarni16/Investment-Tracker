import type { AddDisbursementRequest, AddEMIPaymentRequest, AddPrepaymentRequest, ChangeRateRequest } from '../../types';
import type { FormModalProps } from './homeLoanUtils';

export function RecordEMIModal({ form, setForm, onSubmit, onClose }: FormModalProps<AddEMIPaymentRequest>) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>Record EMI Payment</h2>
        <form onSubmit={onSubmit}>
          <div className="form-group"><label>Month (e.g., 2026-04)</label><input required placeholder="2026-04" value={form.month} onChange={e => setForm({ ...form, month: e.target.value })} /></div>
          <div className="form-group"><label>Paid Date</label><input type="date" required value={form.paid_date} onChange={e => setForm({ ...form, paid_date: e.target.value })} /></div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">Record Payment</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function PrepaymentModal({ form, setForm, onSubmit, onClose }: FormModalProps<AddPrepaymentRequest>) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>Add Prepayment</h2>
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
            <button type="submit" className="btn btn-primary">Add Prepayment</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function RateChangeModal({ form, setForm, onSubmit, onClose }: FormModalProps<ChangeRateRequest>) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>Change Interest Rate</h2>
        <form onSubmit={onSubmit}>
          <div className="form-group"><label>Effective Date</label><input type="date" required value={form.effective_date} onChange={e => setForm({ ...form, effective_date: e.target.value })} /></div>
          <div className="form-group"><label>New Rate (%)</label><input type="number" step="0.01" required value={form.new_rate || ''} onChange={e => setForm({ ...form, new_rate: parseFloat(e.target.value) })} /></div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">Update Rate</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function DisbursementModal({ form, setForm, onSubmit, onClose }: FormModalProps<AddDisbursementRequest>) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>Add Disbursement Tranche</h2>
        <p className="text-md text-muted mb-3">A pro-rata pre-EMI (interest on the new tranche for remaining days of the month) will be auto-calculated and added to your next EMI.</p>
        <form onSubmit={onSubmit}>
          <div className="form-group"><label>Disbursement Date</label><input type="date" required value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></div>
          <div className="form-group"><label>Amount (₹)</label><input type="number" step="0.01" required value={form.amount || ''} onChange={e => setForm({ ...form, amount: parseFloat(e.target.value) })} /></div>
          <div className="form-group"><label>Notes</label><textarea value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })} rows={2} /></div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">Add Disbursement</button>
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
