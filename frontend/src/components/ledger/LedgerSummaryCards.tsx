import type { LedgerDraft } from '../../api/ledger';
import { money } from './ledgerHelpers';

export default function LedgerSummaryCards({ total }: { total: (kind: LedgerDraft['kind']) => number }) {
  return (
    <><div className="card-grid">
        <div className="stat-card"><div className="label">Confirmed income</div><div className="value positive">{money(total('income'))}</div></div>
        <div className="stat-card"><div className="label">Confirmed expenses less refunds</div><div className="value negative">{money(total('expense') - total('refund'))}</div></div>
        <div className="stat-card"><div className="label">Net income minus expenses</div><div className="value">{money(total('income') - total('expense') + total('refund'))}</div></div>
      </div>
      <p className="text-muted">Totals use the selected month, member and account. Only confirmed records count; the status filter affects the list only.</p></>
  );
}
