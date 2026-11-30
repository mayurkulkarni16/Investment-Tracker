import { Link } from 'react-router-dom';
import type { FamilyTaxReport } from '../../api/tax';
import { formatCurrency } from '../../utils/format';
import { CATEGORY_LABEL } from './constants';
import ClubbingCard from './ClubbingCard';
import MemberRegimeCard from './MemberRegimeCard';

export default function FamilyTab({ report, readOnly, onSettingsChanged }: { report: FamilyTaxReport; readOnly: boolean; onSettingsChanged: () => void }) {
  if (report.members.length === 0) {
    return (
      <div className="empty-state">
        <h3>No family members yet</h3>
        <p>Add yourself and your family (with occupation and date of birth), then enter each earning member's income.</p>
        <Link className="btn btn-primary" to="/family">Go to Family</Link>
      </div>
    );
  }
  const savers = report.suggestions.filter(s => s.category !== 'data');
  const data = report.suggestions.filter(s => s.category === 'data');
  return (
    <div>
      <div className="card-grid stat-grid mb-4">
        <div className="stat-card">
          <div className="label">Household tax (best regimes)</div>
          <div className="value">{formatCurrency(report.total_tax_best)}</div>
          <div className="text-muted text-sm">FY {report.fy} · {report.act}</div>
        </div>
        <div className="stat-card">
          <div className="label">With declared regimes</div>
          <div className="value">{formatCurrency(report.total_tax_preferred)}</div>
        </div>
        <div className="stat-card" style={{ background: report.regime_savings > 0 ? 'var(--warning-soft)' : undefined }}>
          <div className="label">Saving from switching regimes</div>
          <div className={`value ${report.regime_savings > 0 ? 'text-warning' : ''}`}>{formatCurrency(report.regime_savings)}</div>
        </div>
        <div className="stat-card">
          <div className="label">Members</div>
          <div className="value">{report.members.length}</div>
          {report.unassigned_items > 0 && <div className="text-muted text-sm">{report.unassigned_items} item(s) unassigned → {report.default_member_name}</div>}
        </div>
      </div>

      <ClubbingCard report={report} readOnly={readOnly} onChanged={onSettingsChanged} />

      {savers.length > 0 && (
        <div className="card mb-4">
          <h3 className="text-lg fw-semibold mb-3">Ways to reduce family tax</h3>
          <div className="payout-list">
            {savers.map(s => (
              <div className="payout-item" key={s.id} style={{ alignItems: 'flex-start' }}>
                <div>
                  <div className="fw-semibold">{s.title} <span className="badge badge-neutral ml-1">{CATEGORY_LABEL[s.category] || s.category}</span></div>
                  <div className="text-muted text-sm">{s.detail}</div>
                </div>
                {s.est_saving > 0 && <span className="text-success fw-semibold" style={{ whiteSpace: 'nowrap' }}>~{formatCurrency(s.est_saving)}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card-grid mb-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))' }}>
        {report.members.map(m => <MemberRegimeCard key={m.profile_id} m={m} />)}
      </div>

      {data.length > 0 && (
        <div className="card mb-4" style={{ borderLeft: '4px solid var(--warning)' }}>
          {data.map(s => <div key={s.id} className="text-sm mb-1"><strong>{s.title}.</strong> <span className="text-muted">{s.detail}</span></div>)}
        </div>
      )}
      <p className="text-muted text-xs">{report.disclaimer}</p>
    </div>
  );
}
