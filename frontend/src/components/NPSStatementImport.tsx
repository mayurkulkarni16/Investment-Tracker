import { useState } from 'react';
import { importNPSStatement } from '../api/nps';
import type { ImportNPSStatementRequest, NPSAccount } from '../types';
import { apiErrorMessage } from '../utils/errors';
import { formatDate } from '../utils/format';
import { parseNPSStatementLines } from '../utils/npsStatementParser';
import { NPSContributions, StatementBalance, StatementTransactions } from './NPSStatementTables';

interface Props {
  account: NPSAccount;
  onClose: () => void;
  onImported: (account: NPSAccount) => void;
}

export default function NPSStatementImport({ account, onClose, onImported }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<ImportNPSStatementRequest | null>(null);

  const read = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    setError('');
    try {
      const { extractStatementLines } = await import('../utils/loanStatementPdf');
      const parsed = parseNPSStatementLines(await extractStatementLines(file, password));
      if (parsed.pran !== account.pran.trim() || parsed.account_type !== account.account_type) {
        throw new Error('The PDF PRAN and tier must match the selected NPS account.');
      }
      if (account.statements?.some(s => s.period_from === parsed.period_from && s.period_to === parsed.period_to)) {
        throw new Error('A statement for this period has already been imported.');
      }
      setPreview(parsed);
      setFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read the PDF.');
    } finally {
      setPassword('');
      setBusy(false);
    }
  };

  const save = async () => {
    if (!preview || busy) return;
    setError('');
    setBusy(true);
    try {
      const response = await importNPSStatement(account.id, preview);
      onImported(response.data);
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not import the NPS statement.'));
    } finally {
      setBusy(false);
    }
  };

  return <div className="modal-overlay" onClick={busy ? undefined : onClose}>
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="nps-import-title" onClick={e => e.stopPropagation()} style={{ maxWidth: preview ? 860 : 500 }}>
      <h2 id="nps-import-title">Import NPS Statement</h2>
      {preview ? <>
        <p className="text-muted mb-3">{formatDate(preview.period_from)} to {formatDate(preview.period_to)}. Review the extracted rows before saving. Matching contributions are not added again. Your manually entered current value stays unchanged.</p>
        <StatementBalance statement={preview} />
        <h3 className="mt-3 mb-2">Contributions ({preview.contributions.length})</h3>
        <NPSContributions contributions={preview.contributions} />
        <h3 className="mt-3 mb-2">Scheme transactions ({preview.transactions.length})</h3>
        <StatementTransactions statement={preview} />
        {error && <p className="text-danger mt-3" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={() => { setPreview(null); setError(''); }} disabled={busy}>Back</button>
          <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Importing...' : 'Confirm Import'}</button>
        </div>
      </> : <form onSubmit={read}>
        <p className="text-muted mb-4">Choose a text-based Protean transaction statement for this account. The PDF and password stay in your browser.</p>
        <div className="form-group">
          <label htmlFor="nps-statement-file">Statement PDF</label>
          <input id="nps-statement-file" type="file" accept=".pdf,application/pdf" disabled={busy} onChange={e => { setFile(e.target.files?.[0] ?? null); setPassword(''); setError(''); }} required />
        </div>
        <div className="form-group">
          <label htmlFor="nps-statement-password">PDF password (if protected)</label>
          <input id="nps-statement-password" type="password" autoComplete="off" disabled={busy} value={password} onChange={e => setPassword(e.target.value)} />
        </div>
        {error && <p className="text-danger mb-3" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={!file || busy}>{busy ? 'Reading...' : 'Preview Statement'}</button>
        </div>
      </form>}
    </div>
  </div>;
}
