import type { CreateSIPRequest, MutualFund, RecordSIPInstallmentRequest, ResolveSIPInstallmentRequest, SIP, UpdateSIPRequest } from '../../types';
import type { FormModalProps } from './helpers';

// Units allotted for an amount at a NAV, as the backend computes them.
const unitsFor = (amount?: number, nav?: number) => (amount && nav ? Math.round((amount / nav) * 10000) / 10000 : undefined);

/** Review a pending SIP installment's figures before confirming it. */
export function ConfirmInstallmentModal({ fundName, form, setForm, submitting, onSubmit, onClose }: FormModalProps<ResolveSIPInstallmentRequest> & { fundName: string }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
        <h2>Confirm Installment</h2>
        <p className="text-muted text-sm mb-4">{fundName}. Adjust the figures to match your statement if they differ, then confirm to add it to the fund.</p>
        <form onSubmit={onSubmit}>
          <div className="form-row">
            <div className="form-group"><label>Date</label><input type="date" required value={form.date || ''} onChange={e => setForm({ ...form, date: e.target.value })} /></div>
            <div className="form-group"><label>Amount (₹)</label><input type="number" required min={0.01} step="0.01" value={form.amount || ''} onChange={e => setForm({ ...form, amount: +e.target.value, units: unitsFor(+e.target.value, form.nav) })} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>NAV</label><input type="number" required min={0.0001} step="0.0001" value={form.nav || ''} onChange={e => setForm({ ...form, nav: +e.target.value, units: unitsFor(form.amount, +e.target.value) })} /></div>
            <div className="form-group"><label>Units</label><input type="number" required min={0.0001} step="0.0001" value={form.units || ''} onChange={e => setForm({ ...form, units: +e.target.value })} /></div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-success" disabled={submitting}>{submitting ? 'Confirming...' : 'Confirm'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AddSIPModal({ funds, form: sipForm, setForm: setSipForm, submitting, onSubmit, onClose }: FormModalProps<CreateSIPRequest> & { funds: MutualFund[] }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
        <h2>Add SIP</h2>
        <form onSubmit={onSubmit}>
          <div className="form-group">
            <label>Mutual Fund</label>
            {funds.length > 0 ? (
              <select value={sipForm.fund_id || ''} onChange={e => { const f = funds.find(f => f.id === e.target.value); const code = f?.scheme_code ? parseInt(f.scheme_code, 10) : NaN; setSipForm({ ...sipForm, fund_id: e.target.value, fund_name: f?.fund_name || '', scheme_code: Number.isFinite(code) ? code : undefined }); }}>
                <option value="">-- Select a fund --</option>
                {funds.map(f => <option key={f.id} value={f.id}>{f.fund_name} ({f.amc})</option>)}
              </select>
            ) : (
              <input required value={sipForm.fund_name} onChange={e => setSipForm({ ...sipForm, fund_name: e.target.value })} placeholder="Fund name (add funds first for dropdown)" />
            )}
          </div>
          <div className="form-row">
            <div className="form-group"><label>SIP Amount (₹)</label><input type="number" required value={sipForm.amount || ''} onChange={e => setSipForm({ ...sipForm, amount: +e.target.value })} /></div>
            <div className="form-group">
              <label>Frequency</label>
              <select value={sipForm.frequency} onChange={e => setSipForm({ ...sipForm, frequency: e.target.value })}>
                <option value="monthly">Monthly</option><option value="weekly">Weekly</option><option value="quarterly">Quarterly</option>
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>SIP Date (day of month)</label><input type="number" min={1} max={28} required value={sipForm.sip_date} onChange={e => setSipForm({ ...sipForm, sip_date: +e.target.value })} /></div>
            <div className="form-group"><label>Start Date</label><input type="date" required value={sipForm.start_date} onChange={e => setSipForm({ ...sipForm, start_date: e.target.value })} /></div>
          </div>
          <div className="form-group"><label>End Date (optional)</label><input type="date" value={sipForm.end_date || ''} onChange={e => setSipForm({ ...sipForm, end_date: e.target.value })} /></div>
          <div className="form-group"><label>Notes</label><input value={sipForm.notes || ''} onChange={e => setSipForm({ ...sipForm, notes: e.target.value })} /></div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={submitting || (!sipForm.fund_name && !sipForm.fund_id)}>{submitting ? 'Adding...' : 'Add SIP'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function RecordInstallmentModal({ form: recordForm, setForm: setRecordForm, submitting, onSubmit, onClose }: FormModalProps<RecordSIPInstallmentRequest>) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
        <h2>Record Installment</h2>
        <form onSubmit={onSubmit}>
          <div className="form-group"><label>Date</label><input type="date" required value={recordForm.date} onChange={e => setRecordForm({ ...recordForm, date: e.target.value })} /></div>
          <div className="form-row">
            <div className="form-group"><label>Amount (₹)</label><input type="number" required value={recordForm.amount || ''} onChange={e => setRecordForm({ ...recordForm, amount: +e.target.value })} /></div>
            <div className="form-group">
              <label>Status</label>
              <select value={recordForm.status} onChange={e => setRecordForm({ ...recordForm, status: e.target.value })}>
                <option value="success">Success</option><option value="failed">Failed</option><option value="skipped">Skipped</option>
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-group"><label>NAV (optional)</label><input type="number" step="0.0001" value={recordForm.nav || ''} onChange={e => setRecordForm({ ...recordForm, nav: +e.target.value })} /></div>
            <div className="form-group"><label>Units (optional)</label><input type="number" step="0.001" value={recordForm.units || ''} onChange={e => setRecordForm({ ...recordForm, units: +e.target.value })} /></div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-success" disabled={submitting}>{submitting ? 'Recording...' : 'Record'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function EditSIPModal({ sip, form: editSIPForm, setForm: setEditSIPForm, submitting, onSubmit, onClose }: FormModalProps<UpdateSIPRequest> & { sip: SIP }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
        <h2>Edit SIP — {sip.fund_name}</h2>
        <form onSubmit={onSubmit}>
          <div className="form-row">
            <div className="form-group"><label>SIP Amount (₹)</label><input type="number" required value={editSIPForm.amount || ''} onChange={e => setEditSIPForm({ ...editSIPForm, amount: +e.target.value })} /></div>
            <div className="form-group"><label>SIP Date (day)</label><input type="number" min={1} max={28} value={editSIPForm.sip_date || ''} onChange={e => setEditSIPForm({ ...editSIPForm, sip_date: +e.target.value })} /></div>
          </div>
          <div className="form-group"><label>End Date (optional)</label><input type="date" value={editSIPForm.end_date || ''} onChange={e => setEditSIPForm({ ...editSIPForm, end_date: e.target.value })} /></div>
          <div className="form-group"><label>Notes</label><textarea value={editSIPForm.notes || ''} onChange={e => setEditSIPForm({ ...editSIPForm, notes: e.target.value })} rows={2} /></div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? 'Saving...' : 'Save Changes'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
