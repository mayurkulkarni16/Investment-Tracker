import type { ParsedCASFund } from '../../utils/casParser';
import { formatCurrency } from '../../utils/format';
import type { ImportStep } from './helpers';

interface CasImportModalProps {
  importStep: ImportStep;
  importFile: File | null;
  importPassword: string;
  importMessage: string;
  importLoading: boolean;
  parsedFunds: ParsedCASFund[];
  onFileChange: (file: File | null) => void;
  onPasswordChange: (password: string) => void;
  onParse: () => void;
  onImport: () => void;
  onBack: () => void;
  onClose: () => void;
}

export default function CasImportModal({
  importStep, importFile, importPassword, importMessage, importLoading, parsedFunds,
  onFileChange, onPasswordChange, onParse, onImport, onBack, onClose,
}: CasImportModalProps) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: importStep === 'preview' ? 800 : 500 }}>
        <h2>Import from CAS Statement</h2>

        {importStep === 'upload' && (
          <div>
            <p className="text-muted mb-4">Upload your CAMS/KFintech/MFCentral CAS PDF to import mutual fund transactions.</p>
            <div className="form-group">
              <label>CAS PDF File</label>
              <input type="file" accept=".pdf" onChange={e => onFileChange(e.target.files?.[0] || null)} />
            </div>
            <div className="form-group">
              <label>PDF Password (usually your PAN)</label>
              <input type="password" value={importPassword} onChange={e => onPasswordChange(e.target.value)} placeholder="e.g. ABCDE1234F" />
            </div>
            {importMessage && <div className={`${importMessage.includes('Error') || importMessage.includes('Incorrect') || importMessage.includes('No transactions') ? 'text-danger' : 'text-success'} mb-3`}>{importMessage}</div>}
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
              <button className="btn btn-primary" onClick={onParse} disabled={!importFile || importLoading}>
                {importLoading ? 'Parsing...' : 'Parse PDF'}
              </button>
            </div>
          </div>
        )}

        {importStep === 'preview' && (
          <div>
            <p className="mb-3">Found <strong>{parsedFunds.length}</strong> funds with <strong>{parsedFunds.reduce((s, f) => s + f.transactions.length, 0)}</strong> transactions:</p>
            <div className="mb-4" style={{ maxHeight: 400, overflow: 'auto' }}>
              {parsedFunds.map((f, fi) => (
                <div className="mb-4" key={fi}>
                  <h4 style={{ margin: '0 0 4px' }}>{f.fund_name}</h4>
                  <div className="text-muted text-sm mb-2">Folio: {f.folio_number} | {f.category} | {f.transactions.length} transactions</div>
                  <table className="text-sm">
                    <thead>
                      <tr><th>Date</th><th>Type</th><th className="num">Units</th><th className="num">NAV</th><th className="num">Amount</th></tr>
                    </thead>
                    <tbody>
                      {f.transactions.map((tx, ti) => (
                        <tr key={ti}>
                          <td>{tx.date}</td>
                          <td>{tx.type}</td>
                          <td className="num">{tx.units.toFixed(3)}</td>
                          <td className="num">₹{tx.nav.toFixed(4)}</td>
                          <td className="num">{formatCurrency(tx.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
            {importMessage && <div className={`${importMessage.startsWith('Failed') ? 'text-danger' : 'text-success'} mb-3`}>{importMessage}</div>}
            <div className="modal-actions">
              <button className="btn btn-outline" onClick={onBack}>Back</button>
              <button className="btn btn-primary" onClick={onImport} disabled={importLoading}>
                {importLoading ? 'Importing...' : `Import ${parsedFunds.reduce((s, f) => s + f.transactions.length, 0)} Transactions`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
