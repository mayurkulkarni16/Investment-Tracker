import { useState } from 'react';
import { Link } from 'react-router-dom';
import { sectionLabel } from '../../api/tax';
import type { MemberTaxReport } from '../../api/tax';
import type { Occupation } from '../../types';
import { OCCUPATION_LABELS } from '../../types';
import { formatCurrency } from '../../utils/format';
import BreakdownTable from './BreakdownTable';

export default function MemberRegimeCard({ m }: { m: MemberTaxReport }) {
  const [open, setOpen] = useState(false);
  const c = m.comparison;
  const max = Math.max(c.old.total_tax, c.new.total_tax, 1);
  const h = c.headroom;
  const settled = Math.abs(m.balance_payable) < 1;
  const bar = (label: string, value: number, best: boolean) => (
    <div className="mb-2">
      <div className="flex justify-between text-sm">
        <span>{label}{best && <span className="badge badge-active ml-1">Best</span>}</span>
        <span className="fw-semibold">{formatCurrency(value)}</span>
      </div>
      <div style={{ height: 6, background: 'var(--border, #e0e0e0)', borderRadius: 3 }}>
        <div style={{ width: `${(value / max) * 100}%`, height: 6, borderRadius: 3, background: best ? 'var(--success, #16a34a)' : 'var(--text-muted, #9aa0a6)' }} />
      </div>
    </div>
  );
  return (
    <div className="card" style={{ borderTop: `4px solid ${m.color || 'var(--primary)'}` }}>
      <div className="flex items-center gap-2 mb-1">
        <strong className="text-lg">{m.name}</strong>
        <span className="badge text-muted capitalize" style={{ background: 'var(--bg-secondary, #f1f3f4)' }}>{m.relationship}</span>
        <Link className="ml-auto text-sm" to={`/family/${m.profile_id}/income?fy=${c.fy}`}>Edit income →</Link>
      </div>
      <div className="text-muted text-sm mb-3">
        {[m.occupation ? OCCUPATION_LABELS[m.occupation as Occupation] : 'Occupation not set', m.age ? `${m.age} yrs` : '', !m.resident ? 'NRI' : '',
          `Income ${formatCurrency(m.income.total)}`].filter(Boolean).join(' · ')}
      </div>
      {bar('Old regime', c.old.total_tax, c.recommended === 'old')}
      {bar('New regime', c.new.total_tax, c.recommended === 'new')}
      <div className="text-md mt-2">
        {c.savings > 0
          ? <>The <strong className="capitalize">{c.recommended}</strong> regime saves <strong className="text-success">{formatCurrency(c.savings)}</strong>.</>
          : <>Both regimes cost the same; the new regime is the default.</>}
        {m.preferred_regime && m.preferred_regime !== c.recommended && m.extra_tax_vs_best > 0 && (
          <div className="text-danger text-sm">Declared {m.preferred_regime} regime costs {formatCurrency(m.extra_tax_vs_best)} extra.</div>
        )}
        {c.recommended === 'new' && c.break_even_deductions > 0 && (
          <div className="text-muted text-sm">Old regime needs {formatCurrency(c.break_even_deductions)} more deductions to break even.</div>
        )}
        {c.recommended === 'new' && c.break_even_deductions < 0 && (
          <div className="text-muted text-sm">No realistic level of deductions makes the old regime cheaper.</div>
        )}
      </div>
      <div className="flex gap-4 text-sm mt-2 flex-wrap">
        <span>Marginal rate: {(c[m.chosen_regime].marginal_rate || 0).toFixed(1)}%</span>
        <span>Tax paid: {formatCurrency(m.tax_paid)}</span>
        <span className={settled ? 'text-muted' : m.balance_payable > 0 ? 'text-danger' : 'text-success'}>
          {settled
            ? 'Nothing payable'
            : <>{m.balance_payable > 0 ? 'Payable' : 'Refund'}: {formatCurrency(Math.abs(m.balance_payable))}</>}
        </span>
      </div>
      {(h.sec_80c > 0 || h.sec_80ccd1b > 0 || h.sec_80d_self > 0) && (c.recommended === 'old' || c.break_even_deductions > 0) && (
        <div className="text-sm text-muted mt-2">
          Room left (old regime): 80C {formatCurrency(h.sec_80c)} · NPS 80CCD(1B) {formatCurrency(h.sec_80ccd1b)} · 80D {formatCurrency(h.sec_80d_self)}
        </div>
      )}
      {m.warnings.length > 0 && (
        <ul className="text-sm mt-2 mb-0" style={{ paddingLeft: 18 }}>
          {m.warnings.slice(0, open ? undefined : 2).map((w, i) => <li key={i} className="text-warning">{w}</li>)}
        </ul>
      )}
      <button type="button" className="btn btn-sm btn-ghost mt-2" onClick={() => setOpen(o => !o)}>{open ? 'Hide details' : 'Show calculation'}</button>
      {open && (
        <div className="mt-2">
          <BreakdownTable old={c.old} nw={c.new} chosen={m.chosen_regime} />
          {c.old.deductions.length > 0 && (
            <>
              <h4 className="fw-semibold mb-2">Old-regime deductions</h4>
              <div className="payout-list mb-3">
                {c.old.deductions.map((d, i) => (
                  <div className="payout-item" key={i}>
                    <span>{sectionLabel(d.code, d.new_section)} — {d.label}</span>
                    <span>{formatCurrency(d.allowed)}{d.limit ? <span className="text-muted text-xs"> / {formatCurrency(d.limit)}</span> : null}</span>
                  </div>
                ))}
              </div>
            </>
          )}
          {c.new.deductions.length > 0 && (
            <div className="text-sm text-muted">New regime: {c.new.deductions.map(d => `${sectionLabel(d.code, d.new_section)} ${formatCurrency(d.allowed)}`).join(', ')}</div>
          )}
        </div>
      )}
    </div>
  );
}
