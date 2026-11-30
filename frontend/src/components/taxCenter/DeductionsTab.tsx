import type { MemberTaxReport } from '../../api/tax';
import type { TaxSummary } from '../../types';
import { formatCurrency } from '../../utils/format';

export default function DeductionsTab({ summary, memberId, members }: { summary: TaxSummary; memberId: string; members: MemberTaxReport[] }) {
  const memberName = memberId ? members.find(m => m.profile_id === memberId)?.name : undefined;
  return (
    <div>
      <div className="stat-card mb-4" style={{ background: 'var(--primary-soft)' }}>
        <div className="label">Total Deductions (FY {summary.fy || 'Current'}){memberName ? ` · ${memberName}` : ''}</div>
        <div className="value" style={{ color: '#4f46e5' }}>{formatCurrency(summary.total_deductions)}</div>
        <div className="text-muted text-sm">From tracked investments; old regime only except employer NPS.</div>
      </div>

      <div className="card mb-4">
        <h3 className="text-lg fw-semibold mb-3">Section 80C <span className="text-muted text-md fw-normal">(Limit: {formatCurrency(summary.section_80c.limit)})</span></h3>
        <div className="payout-list">
          {summary.section_80c.epf_contribution > 0 && <div className="payout-item"><span>EPF / VPF Contribution</span><span>{formatCurrency(summary.section_80c.epf_contribution)}</span></div>}
          {summary.section_80c.ppf_contribution > 0 && <div className="payout-item"><span>PPF Contribution</span><span>{formatCurrency(summary.section_80c.ppf_contribution)}</span></div>}
          {summary.section_80c.elss_investment > 0 && <div className="payout-item"><span>ELSS Investment</span><span>{formatCurrency(summary.section_80c.elss_investment)}</span></div>}
          {summary.section_80c.home_loan_principal > 0 && <div className="payout-item"><span>Home Loan Principal</span><span>{formatCurrency(summary.section_80c.home_loan_principal)}</span></div>}
          {summary.section_80c.life_insurance > 0 && <div className="payout-item"><span>Life Insurance</span><span>{formatCurrency(summary.section_80c.life_insurance)}</span></div>}
          <div className="payout-item fw-semibold" style={{ borderTop: '2px solid var(--border)', paddingTop: 8 }}>
            <span>Total / Deduction</span>
            <span>{formatCurrency(summary.section_80c.total)} / {formatCurrency(summary.section_80c.deduction)}</span>
          </div>
        </div>
      </div>

      <div className="card mb-4">
        <h3 className="text-lg fw-semibold mb-3">Section 80CCD (NPS Tier-1)</h3>
        <div className="payout-list">
          <div className="payout-item"><span>80CCD(1) - Own contributions</span><span>{formatCurrency(summary.section_80ccd.nps_80ccd1)}</span></div>
          <div className="payout-item"><span>80CCD(1B) - Additional ₹50K</span><span>{formatCurrency(summary.section_80ccd.nps_80ccd1b)}</span></div>
          <div className="payout-item"><span>80CCD(2) - Employer (both regimes)</span><span>{formatCurrency(summary.section_80ccd.nps_80ccd2)}</span></div>
        </div>
      </div>

      {summary.section_80d && (summary.section_80d.health_insurance > 0 || summary.section_80d.parents > 0) && (
        <div className="card mb-4">
          <h3 className="text-lg fw-semibold mb-3">Section 80D (Health insurance)</h3>
          <div className="payout-list">
            <div className="payout-item"><span>Self, spouse &amp; children <span className="text-muted text-xs">(limit {formatCurrency(summary.section_80d.limit)})</span></span><span>{formatCurrency(summary.section_80d.health_insurance)}</span></div>
            <div className="payout-item"><span>Parents <span className="text-muted text-xs">(limit {formatCurrency(summary.section_80d.parents_limit)})</span></span><span>{formatCurrency(summary.section_80d.parents)}</span></div>
            <div className="payout-item fw-semibold" style={{ borderTop: '2px solid var(--border)', paddingTop: 8 }}><span>Deduction</span><span>{formatCurrency(summary.section_80d.deduction)}</span></div>
          </div>
        </div>
      )}

      <div className="card mb-4">
        <h3 className="text-lg fw-semibold mb-3">Section 24(b) <span className="text-muted text-md fw-normal">(Self-occupied limit: {formatCurrency(summary.section_24b.limit)})</span></h3>
        <div className="payout-list">
          {summary.section_24b.home_loan_interest > 0 && <div className="payout-item"><span>Home Loan Interest</span><span>{formatCurrency(summary.section_24b.home_loan_interest)}</span></div>}
          {summary.section_24b.pre_emi_interest > 0 && <div className="payout-item"><span>Pre-EMI Interest</span><span>{formatCurrency(summary.section_24b.pre_emi_interest)}</span></div>}
          <div className="payout-item fw-semibold" style={{ borderTop: '2px solid var(--border)', paddingTop: 8 }}>
            <span>Total / Deduction</span>
            <span>{formatCurrency(summary.section_24b.total)} / {formatCurrency(summary.section_24b.deduction)}</span>
          </div>
        </div>
      </div>

      {(summary.interest_income > 0 || summary.dividend_income > 0 || (summary.rental_income || 0) > 0 || (summary.other_rental_income || 0) > 0) && (
        <div className="card">
          <h3 className="text-lg fw-semibold mb-3">Taxable Income from Investments</h3>
          <div className="payout-list">
            {summary.interest_income > 0 && <div className="payout-item"><span>Interest (FD, bonds)</span><span>{formatCurrency(summary.interest_income)}</span></div>}
            {summary.dividend_income > 0 && <div className="payout-item"><span>Dividends</span><span>{formatCurrency(summary.dividend_income)}</span></div>}
            {(summary.rental_income || 0) > 0 && <div className="payout-item"><span>Rent from let-out property</span><span>{formatCurrency(summary.rental_income || 0)}</span></div>}
            {(summary.other_rental_income || 0) > 0 && <div className="payout-item"><span>Alternate investment payouts</span><span>{formatCurrency(summary.other_rental_income || 0)}</span></div>}
          </div>
        </div>
      )}
    </div>
  );
}
