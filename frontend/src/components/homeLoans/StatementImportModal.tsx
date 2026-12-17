import { useState } from 'react';
import { importLoanStatement } from '../../api/homeLoans';
import type { HomeLoan, ImportStatementSummary } from '../../types';
import { apiErrorMessage } from '../../utils/errors';
import { formatCurrency, formatDate } from '../../utils/format';
import { buildStatementPlan, disbursedUpTo, parseLoanStatementLines, planToImportRequest } from '../../utils/loanStatementParser';
import type { ParsedLoanStatement, PlanStatus, StatementPlan, StatementRowKind } from '../../utils/loanStatementParser';

interface StatementImportModalProps {
  loan: HomeLoan;
  onClose: () => void;
  onImported: (summary: ImportStatementSummary) => void;
}

const KIND_LABEL: Record<StatementRowKind, string> = {
  emi: 'EMI', pre_emi: 'Pre-EMI', prepayment: 'Prepayment', disbursement: 'Disbursement', other: 'Other',
};
const STATUS_BADGE: Record<PlanStatus, [string, string]> = {
  new: ['badge-active', 'New'],
  update: ['badge-pending', 'Update'],
  duplicate: ['badge-closed', 'Already recorded'],
  unmatched: ['badge-overdue', 'Unmatched'],
  ignored: ['badge-closed', 'Skipped'],
};

const digits = (s?: string) => (s || '').replace(/\D/g, '');

export default function StatementImportModal({ loan, onClose, onImported }: StatementImportModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [statement, setStatement] = useState<ParsedLoanStatement | null>(null);
  const [plan, setPlan] = useState<StatementPlan | null>(null);

  const parse = async () => {
    if (!file) return;
    setBusy(true);
    setMessage('');
    try {
      // pdf.js is large; load it only when a statement is read.
      const { extractStatementLines, PdfPasswordError } = await import('../../utils/loanStatementPdf');
      let lines: string[];
      try {
        lines = await extractStatementLines(file, password);
      } catch (err) {
        if (err instanceof PdfPasswordError) {
          setMessage(err.incorrect ? 'Incorrect password. Please try again.' : 'This PDF is password-protected. Enter its password above.');
          return;
        }
        throw err;
      }
      const parsed = parseLoanStatementLines(lines);
      if (parsed.rows.length === 0) {
        setMessage('No transactions found. Is this a home loan statement of account?');
        return;
      }
      setStatement(parsed);
      setPlan(buildStatementPlan(parsed, loan));
    } catch (err) {
      setMessage(`Could not read the PDF: ${err instanceof Error ? err.message : 'unknown error'}`);
    } finally {
      setBusy(false);
    }
  };

  const updatePlan = (next: StatementPlan) => setPlan(next);
  const disbursedAfterFixes = plan && statement?.periodTo ? disbursedUpTo(loan, statement.periodTo, plan.trancheFixes) : null;

  const changes = plan
    ? plan.rows.filter(r => r.include && (r.status === 'new' || r.status === 'update')).length
      + plan.trancheFixes.filter(f => f.include).length + plan.staleEMIs.filter(s => s.include).length
    : 0;

  const runImport = async () => {
    if (!plan) return;
    setBusy(true);
    setMessage('');
    try {
      const res = await importLoanStatement(loan.id, planToImportRequest(plan));
      onImported(res.data.summary);
    } catch (err) {
      setMessage(apiErrorMessage(err, 'Failed to import the statement'));
    } finally {
      setBusy(false);
    }
  };

  const accountMismatch = statement?.accountNumber && digits(loan.loan_account_number) && digits(statement.accountNumber) !== digits(loan.loan_account_number);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: plan ? 860 : 500 }}>
        <h2>Import Loan Statement</h2>

        {!plan && (
          <div>
            <p className="text-muted mb-4">Upload your bank's home loan statement of account (PDF). It is read in your browser; only the entries you choose are saved.</p>
            <div className="form-group">
              <label>Statement PDF</label>
              <input type="file" accept=".pdf,application/pdf" onChange={e => setFile(e.target.files?.[0] || null)} />
            </div>
            <div className="form-group">
              <label>PDF password (if protected)</label>
              <input type="password" autoComplete="off" value={password} onChange={e => setPassword(e.target.value)} placeholder="Leave blank if none" />
            </div>
            {message && <div className="text-danger mb-3" role="alert">{message}</div>}
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={parse} disabled={!file || busy}>{busy ? 'Reading...' : 'Read Statement'}</button>
            </div>
          </div>
        )}

        {plan && statement && (
          <div>
            <div className="text-sm mb-3" style={{ background: 'var(--primary-soft)', padding: '8px 12px', borderRadius: 6 }}>
              {statement.periodFrom && statement.periodTo && <div><strong>Period:</strong> {formatDate(statement.periodFrom)} – {formatDate(statement.periodTo)}</div>}
              <div className="flex flex-wrap gap-3">
                {statement.sanctionedAmount !== undefined && <span>Loan amount: {formatCurrency(statement.sanctionedAmount)}</span>}
                {statement.interestRate !== undefined && <span>ROI: {statement.interestRate}% <span className="text-muted">(app: {loan.interest_rate}%)</span></span>}
                {statement.currentEMI !== undefined && <span>Current EMI: {formatCurrency(statement.currentEMI)} <span className="text-muted">(app: {formatCurrency(loan.emi_amount)})</span></span>}
              </div>
              {statement.disbursedToDate !== undefined && disbursedAfterFixes !== null && (
                <div className={Math.abs(statement.disbursedToDate - disbursedAfterFixes) < 1 ? 'text-success' : 'text-warning'}>
                  Disbursed to {formatDate(statement.periodTo!)}: statement {formatCurrency(statement.disbursedToDate)}, app {formatCurrency(disbursedAfterFixes)}
                  {Math.abs(statement.disbursedToDate - disbursedAfterFixes) < 1 ? ' ✓' : ' — check your tranches'}
                </div>
              )}
              <div className="text-xs text-muted mt-1">"Current" figures are as of the day the statement was downloaded.</div>
            </div>
            {accountMismatch && <div className="text-warning mb-3" role="alert">This statement is for account ending {digits(statement.accountNumber).slice(-4)}, but this loan's account ends {digits(loan.loan_account_number).slice(-4)}.</div>}

            {plan.trancheFixes.length > 0 && (
              <div className="mb-3">
                <strong className="text-md">Tranche amounts that don't match the statement</strong>
                {plan.trancheFixes.map((f, i) => (
                  <div key={f.disbursementId} className="flex flex-wrap items-center gap-2 text-sm mt-2">
                    <input className="w-auto" type="checkbox" aria-label={`Fix T${f.tranche}`} checked={f.include}
                      onChange={e => updatePlan({ ...plan, trancheFixes: plan.trancheFixes.map((x, j) => j === i ? { ...x, include: e.target.checked } : x) })} />
                    <span>T{f.tranche}: {formatCurrency(f.current)} →</span>
                    <input type="number" step="0.01" style={{ width: 140 }} aria-label={`Corrected amount for T${f.tranche}`} value={f.suggested || ''}
                      onChange={e => updatePlan({ ...plan, trancheFixes: plan.trancheFixes.map((x, j) => j === i ? { ...x, suggested: parseFloat(e.target.value) || 0 } : x) })} />
                    <span className="text-xs text-muted">{f.reason}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="mb-3" style={{ maxHeight: 340, overflow: 'auto' }}>
              <table className="text-sm">
                <thead><tr><th aria-label="Include" /><th>Date</th><th>Type</th><th className="num">Amount</th><th>Status</th><th>Details</th></tr></thead>
                <tbody>
                  {plan.rows.map((r, i) => {
                    const actionable = r.status === 'new' || r.status === 'update';
                    const [badgeClass, badgeLabel] = STATUS_BADGE[r.status];
                    return (
                      <tr key={r.key} className={actionable ? undefined : 'text-muted'}>
                        <td>
                          <input className="w-auto" type="checkbox" aria-label={`Include ${KIND_LABEL[r.row.kind]} on ${r.row.date}`} checked={r.include} disabled={!actionable}
                            onChange={e => updatePlan({ ...plan, rows: plan.rows.map((x, j) => j === i ? { ...x, include: e.target.checked } : x) })} />
                        </td>
                        <td>{formatDate(r.row.date)}</td>
                        <td>{KIND_LABEL[r.row.kind]}</td>
                        <td className="num">{r.row.negative ? `(${formatCurrency(r.row.amount)})` : formatCurrency(r.row.amount)}</td>
                        <td><span className={`badge ${badgeClass}`}>{badgeLabel}</span></td>
                        <td className="text-xs">{r.note || r.row.description}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {plan.staleEMIs.length > 0 && (
              <div className="mb-3">
                <strong className="text-md">In the app but not on this statement</strong>
                {plan.staleEMIs.map((s, i) => (
                  <label key={s.emiId} className="flex items-center gap-2 text-sm mt-2">
                    <input className="w-auto" type="checkbox" checked={s.include}
                      onChange={e => updatePlan({ ...plan, staleEMIs: plan.staleEMIs.map((x, j) => j === i ? { ...x, include: e.target.checked } : x) })} />
                    Delete EMI {s.month} ({formatCurrency(s.amount)})
                  </label>
                ))}
              </div>
            )}

            {message && <div className="text-danger mb-3" role="alert">{message}</div>}
            <div className="modal-actions">
              <button type="button" className="btn btn-outline" onClick={onClose}>Close</button>
              <button type="button" className="btn btn-outline" onClick={() => { setPlan(null); setStatement(null); setMessage(''); }}>Back</button>
              <button type="button" className="btn btn-primary" onClick={runImport} disabled={busy || changes === 0}>
                {busy ? 'Importing...' : changes === 0 ? 'Nothing to import' : `Import ${changes} change${changes > 1 ? 's' : ''}`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
