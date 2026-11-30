import type { AddMFTransactionRequest, CreateMutualFundRequest, FundType, TransactionType, UpdateMutualFundRequest } from '../../types';
import { FUND_TYPES, type FormModalProps } from './helpers';

export function AddFundModal({ form, setForm, submitting, onSubmit, onClose }: FormModalProps<CreateMutualFundRequest>) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>Add Mutual Fund</h2>
        <form onSubmit={onSubmit}>
          <div className="form-group">
            <label>Fund Name</label>
            <input required value={form.fund_name} onChange={e => setForm({ ...form, fund_name: e.target.value })} />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>AMC</label>
              <input required value={form.amc} onChange={e => setForm({ ...form, amc: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Fund Type</label>
              <select value={form.fund_type} onChange={e => setForm({ ...form, fund_type: e.target.value as FundType, is_elss: e.target.value === 'ELSS' })}>
                {FUND_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>AMFI Scheme Code</label>
              <input required value={form.scheme_code} onChange={e => setForm({ ...form, scheme_code: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Folio Number</label>
              <input value={form.folio_number || ''} onChange={e => setForm({ ...form, folio_number: e.target.value })} />
            </div>
          </div>
          <div className="form-group">
            <label>
              <input className="w-auto mr-2" type="checkbox" checked={form.is_elss} onChange={e => setForm({ ...form, is_elss: e.target.checked })} />
              This is an ELSS fund (3-year lock-in)
            </label>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? 'Adding...' : 'Add Fund'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function EditFundModal({ form: editForm, setForm: setEditForm, submitting, onSubmit, onClose }: FormModalProps<UpdateMutualFundRequest>) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>Edit Mutual Fund</h2>
        <form onSubmit={onSubmit}>
          <div className="form-group">
            <label>Fund Name</label>
            <input required value={editForm.fund_name} onChange={e => setEditForm({ ...editForm, fund_name: e.target.value })} />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>AMC</label>
              <input required value={editForm.amc} onChange={e => setEditForm({ ...editForm, amc: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Fund Type</label>
              <select value={editForm.fund_type} onChange={e => setEditForm({ ...editForm, fund_type: e.target.value as FundType, is_elss: e.target.value === 'ELSS' })}>
                {FUND_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>AMFI Scheme Code</label>
              <input required value={editForm.scheme_code} onChange={e => setEditForm({ ...editForm, scheme_code: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Folio Number</label>
              <input value={editForm.folio_number || ''} onChange={e => setEditForm({ ...editForm, folio_number: e.target.value })} />
            </div>
          </div>
          <div className="form-group">
            <label>
              <input className="w-auto mr-2" type="checkbox" checked={editForm.is_elss} onChange={e => setEditForm({ ...editForm, is_elss: e.target.checked })} />
              ELSS fund
            </label>
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea value={editForm.notes || ''} onChange={e => setEditForm({ ...editForm, notes: e.target.value })} rows={2} />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? 'Saving...' : 'Save Changes'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AddTransactionModal({ form: txForm, setForm: setTxForm, submitting, onSubmit, onClose }: FormModalProps<AddMFTransactionRequest>) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>Add Transaction</h2>
        <form onSubmit={onSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label>Date</label>
              <input type="date" required value={txForm.date} onChange={e => setTxForm({ ...txForm, date: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Type</label>
              <select value={txForm.type} onChange={e => setTxForm({ ...txForm, type: e.target.value as TransactionType })}>
                <option value="purchase">Purchase</option>
                <option value="sip">SIP</option>
                <option value="redemption">Redemption</option>
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Amount (₹)</label>
              <input type="number" step="0.01" required value={txForm.amount || ''} onChange={e => setTxForm({ ...txForm, amount: parseFloat(e.target.value) })} />
            </div>
            <div className="form-group">
              <label>NAV at Purchase</label>
              <input type="number" step="0.0001" required value={txForm.nav_at_purchase || ''} onChange={e => setTxForm({ ...txForm, nav_at_purchase: parseFloat(e.target.value) })} />
            </div>
          </div>
          <div className="form-group">
            <label>Units (optional, auto-calculated if empty)</label>
            <input type="number" step="0.001" value={txForm.units || ''} onChange={e => setTxForm({ ...txForm, units: parseFloat(e.target.value) })} />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? 'Adding...' : 'Add Transaction'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
