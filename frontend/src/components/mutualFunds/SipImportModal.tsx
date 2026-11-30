import { formatCurrency, ordinalSuffix } from '../../utils/format';
import type { ImportStep, ParsedSIP } from './helpers';

interface SipImportModalProps {
  sipImportStep: ImportStep;
  sipImportFile: File | null;
  sipImportPassword: string;
  sipImportMessage: string;
  sipImportLoading: boolean;
  parsedSIPs: ParsedSIP[];
  onFileChange: (file: File | null) => void;
  onPasswordChange: (password: string) => void;
  onParse: () => void;
  onImport: () => void;
  onBack: () => void;
  onClose: () => void;
}

export default function SipImportModal({
  sipImportStep, sipImportFile, sipImportPassword, sipImportMessage, sipImportLoading, parsedSIPs,
  onFileChange, onPasswordChange, onParse, onImport, onBack, onClose,
}: SipImportModalProps) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: sipImportStep === 'preview' ? 800 : 500 }}>
        <h2>Import SIPs from CAS</h2>
        {sipImportStep === 'upload' && (
          <div>
            <p className="text-muted mb-4">Upload your CAS PDF to auto-detect SIP transactions and create SIP trackers with full installment history. SIPs you already track get only their missing installments.</p>
            <div className="form-group"><label>CAS PDF File</label><input type="file" accept=".pdf" onChange={e => onFileChange(e.target.files?.[0] || null)} /></div>
            <div className="form-group"><label>PDF Password (usually your PAN)</label><input type="password" value={sipImportPassword} onChange={e => onPasswordChange(e.target.value)} placeholder="e.g. ABCDE1234F" /></div>
            {sipImportMessage && <div className={`${sipImportMessage.includes('Error') || sipImportMessage.includes('Incorrect') || sipImportMessage.includes('No SIP') ? 'text-danger' : 'text-success'} mb-3`}>{sipImportMessage}</div>}
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
              <button className="btn btn-primary" onClick={onParse} disabled={!sipImportFile || sipImportLoading}>{sipImportLoading ? 'Parsing...' : 'Parse PDF'}</button>
            </div>
          </div>
        )}
        {sipImportStep === 'preview' && (
          <div>
            <p className="mb-3">Found <strong>{parsedSIPs.length}</strong> SIPs with <strong>{parsedSIPs.reduce((s, p) => s + p.count, 0)}</strong> total installments:</p>
            <div className="mb-4" style={{ maxHeight: 400, overflow: 'auto' }}>
              <table className="text-md">
                <thead><tr><th>Fund Name</th><th className="num">SIP Amount</th><th>Date</th><th>Installments</th><th>Period</th></tr></thead>
                <tbody>
                  {parsedSIPs.map((s, i) => (
                    <tr key={i}>
                      <td>
                        {s.fund_name}<div className="text-muted text-xs">Folio: {s.folio}</div>
                        {s.existing_sip_id && <div className="mt-1"><span className="badge badge-neutral">Already tracked: adds missing installments</span></div>}
                      </td>
                      <td className="num">{formatCurrency(s.amount)}</td>
                      <td>{s.sip_date}<sup>{ordinalSuffix(s.sip_date)}</sup></td>
                      <td>{s.count}</td>
                      <td className="text-muted text-sm">{s.first_date} → {s.last_date}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {sipImportMessage && <div className={`${sipImportMessage.includes('failed') ? 'text-danger' : 'text-success'} mb-3`}>{sipImportMessage}</div>}
            <div className="modal-actions">
              <button className="btn btn-outline" onClick={onBack}>Back</button>
              <button className="btn btn-primary" onClick={onImport} disabled={sipImportLoading}>{sipImportLoading ? 'Importing...' : `Import ${parsedSIPs.length} SIPs`}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
