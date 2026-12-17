import type { CreateHomeLoanRequest, LoanRateType, UpdateHomeLoanRequest } from '../../types';
import type { FormModalProps } from './homeLoanUtils';

const LOAN_PURPOSES: [string, string][] = [
  ['purchase', 'Purchase'],
  ['construction', 'Construction'],
  ['renovation', 'Renovation'],
  ['balance_transfer', 'Balance Transfer'],
];

export function AddHomeLoanModal({ form, setForm, onSubmit, onClose }: FormModalProps<CreateHomeLoanRequest>) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 600 }}>
        <h2>Add Home Loan</h2>
        <form onSubmit={onSubmit}>
          <div className="form-row">
            <div className="form-group"><label>Bank / Lender</label><input required value={form.bank_name} onChange={e => setForm({ ...form, bank_name: e.target.value })} /></div>
            <div className="form-group"><label>Loan Account Number</label><input value={form.loan_account_number || ''} onChange={e => setForm({ ...form, loan_account_number: e.target.value })} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Sanctioned Amount (₹)</label><input type="number" required value={form.sanctioned_amount || ''} onChange={e => setForm({ ...form, sanctioned_amount: parseFloat(e.target.value) })} /></div>
            <div className="form-group"><label>{form.is_under_construction ? 'First Tranche Amount (₹)' : 'Disbursed Amount (₹)'}</label><input type="number" required value={form.disbursed_amount || ''} onChange={e => setForm({ ...form, disbursed_amount: parseFloat(e.target.value) })} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Interest Rate (%)</label><input type="number" step="0.01" required value={form.interest_rate || ''} onChange={e => setForm({ ...form, interest_rate: parseFloat(e.target.value) })} /></div>
            <div className="form-group"><label>Rate Type</label>
              <select value={form.rate_type} onChange={e => setForm({ ...form, rate_type: e.target.value as LoanRateType })}>
                <option value="floating">Floating</option>
                <option value="fixed">Fixed</option>
              </select>
            </div>
            <div className="form-group"><label>Tenure (months)</label><input type="number" required value={form.tenure_months || ''} onChange={e => setForm({ ...form, tenure_months: parseInt(e.target.value) })} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>{form.is_under_construction ? 'First Disbursement Date' : 'Disbursement Date'}</label><input type="date" required value={form.disbursement_date} onChange={e => setForm({ ...form, disbursement_date: e.target.value })} /></div>
            <div className="form-group"><label>EMI Start Date</label><input type="date" required value={form.emi_start_date} onChange={e => setForm({ ...form, emi_start_date: e.target.value })} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>Property Address</label><input value={form.property_address || ''} onChange={e => setForm({ ...form, property_address: e.target.value })} /></div>
            <div className="form-group"><label>Loan Purpose</label>
              <select value={form.loan_purpose || 'purchase'} onChange={e => setForm({ ...form, loan_purpose: e.target.value })}>
                {LOAN_PURPOSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          </div>
          <div className="form-group"><label>Co-Borrower</label><input value={form.co_borrower || ''} onChange={e => setForm({ ...form, co_borrower: e.target.value })} /></div>
          <div className="form-group flex items-center gap-2">
            <input type="checkbox" id="under-construction" checked={form.is_under_construction || false} onChange={e => setForm({ ...form, is_under_construction: e.target.checked })} />
            <label className="m-0" htmlFor="under-construction">Under Construction (disbursements in tranches; add later tranches separately)</label>
          </div>
          <div className="form-group"><label>Notes</label><textarea value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })} rows={2} /></div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">Add Loan</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function EditHomeLoanModal({ form, setForm, onSubmit, onClose }: FormModalProps<UpdateHomeLoanRequest>) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>Edit Home Loan</h2>
        <form onSubmit={onSubmit}>
          <div className="form-group"><label>Bank / Lender</label><input value={form.bank_name || ''} onChange={e => setForm({ ...form, bank_name: e.target.value })} /></div>
          <div className="form-group"><label>Loan Account Number</label><input value={form.loan_account_number || ''} onChange={e => setForm({ ...form, loan_account_number: e.target.value })} /></div>
          <div className="form-group"><label>Property Address</label><input value={form.property_address || ''} onChange={e => setForm({ ...form, property_address: e.target.value })} /></div>
          <div className="form-group"><label>Loan Purpose</label>
            <select value={form.loan_purpose || ''} onChange={e => setForm({ ...form, loan_purpose: e.target.value })}>
              {/* Older loans may have no purpose or a free-text one; show what is actually stored. */}
              {!form.loan_purpose && <option value="" disabled>Select purpose</option>}
              {form.loan_purpose && !LOAN_PURPOSES.some(([value]) => value === form.loan_purpose) && <option value={form.loan_purpose}>{form.loan_purpose}</option>}
              {LOAN_PURPOSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="form-group"><label>Co-Borrower</label><input value={form.co_borrower || ''} onChange={e => setForm({ ...form, co_borrower: e.target.value })} /></div>
          <div className="form-group"><label>Notes</label><textarea value={form.notes || ''} onChange={e => setForm({ ...form, notes: e.target.value })} rows={2} /></div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Changes</button>
          </div>
        </form>
      </div>
    </div>
  );
}
