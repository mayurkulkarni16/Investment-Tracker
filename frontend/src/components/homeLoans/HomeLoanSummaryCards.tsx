import type { HomeLoan } from '../../types';
import { formatCurrency } from '../../utils/format';

export default function HomeLoanSummaryCards({ loans }: { loans: HomeLoan[] }) {
  const activeLoans = loans.filter(l => l.status === 'active');
  const totalOutstanding = activeLoans.reduce((s, l) => s + l.outstanding_principal, 0);
  const totalEMI = activeLoans.reduce((s, l) => s + l.emi_amount, 0);
  const totalInterestPaid = loans.reduce((s, l) => s + l.total_interest_paid, 0);
  const totalPrepayments = loans.reduce((s, l) => s + l.total_prepayments, 0);
  const totalPreEMI = loans.reduce((s, l) => s + l.total_pre_emi_paid, 0);

  return (
    <div className="card-grid mb-5">
      <div className="stat-card">
        <div className="label">Outstanding Principal</div>
        <div className="value">{formatCurrency(totalOutstanding)}</div>
      </div>
      <div className="stat-card">
        <div className="label">Monthly EMI</div>
        <div className="value">{formatCurrency(totalEMI)}</div>
      </div>
      <div className="stat-card">
        <div className="label">Total Interest Paid</div>
        <div className="value negative">{formatCurrency(totalInterestPaid)}</div>
      </div>
      <div className="stat-card">
        <div className="label">Total Prepayments</div>
        <div className="value positive">{formatCurrency(totalPrepayments)}</div>
      </div>
      {totalPreEMI > 0 && (
        <div className="stat-card">
          <div className="label">Total Pre-EMI Paid</div>
          <div className="value negative">{formatCurrency(totalPreEMI)}</div>
        </div>
      )}
    </div>
  );
}
