import { ChevronDown, Copy, Pencil, Trash2 } from 'lucide-react';
import type { AlternateInvestment, AltPayout } from '../../types';
import { formatCurrency, formatDate, formatPercent, statusLabel } from '../../utils/format';
import InfoTooltip from '../InfoTooltip';
import RowActions from '../RowActions';
import { ASSET_TYPES, unitsLabel } from './assetTypes';
import { calendarDateFormat } from './payouts';
import PayoutSchedule from './PayoutSchedule';

interface InvestmentCardProps {
  investment: AlternateInvestment;
  today: string;
  isViewOnly: boolean;
  expanded: boolean;
  onToggleExpanded: () => void;
  onEdit: (investment: AlternateInvestment) => void;
  onDuplicate: (investment: AlternateInvestment) => void;
  onDelete: (investment: AlternateInvestment) => void;
  onMarkAllDue: (investment: AlternateInvestment) => void;
  onOpenReceipt: (investment: AlternateInvestment, payout: AltPayout | null) => void;
  onUndoReceipt: (investment: AlternateInvestment, payout: AltPayout | null) => void;
}

export default function InvestmentCard({
  investment: v, today, isViewOnly, expanded, onToggleExpanded,
  onEdit, onDuplicate, onDelete, onMarkAllDue, onOpenReceipt, onUndoReceipt,
}: InvestmentCardProps) {
  const type = v.asset_type || 'vehicle';
  const TypeIcon = ASSET_TYPES[type].icon;
  return (
    <div className="card" style={v.overdue_count > 0 ? { borderLeft: '4px solid var(--danger)' } : undefined}>
      <div className="flex justify-between items-start">
        <div>
          <h3 className="text-lg">
            <TypeIcon size={18} aria-label={ASSET_TYPES[type].label} className="mr-2" style={{ verticalAlign: 'text-bottom' }} />
            {v.provider}{v.asset_name ? ` · ${v.asset_name}` : ''}
            <span className={`badge badge-${v.status} ml-2`}>{statusLabel(v.status)}</span>
            {v.overdue_count > 0 && <span className="badge badge-overdue ml-2">{v.overdue_count} overdue</span>}
          </h3>
          <div className="text-muted text-md">
            {unitsLabel(type, v.units)} · {formatDate(v.purchase_date)} → {v.open_ended ? 'open-ended' : calendarDateFormat.format(new Date(v.agreement_end_date))}
            {v.agreement_number ? ` · Agreement ${v.agreement_number}` : ''}
          </div>
        </div>
        <div className="flex gap-1 items-center">
          <button className="btn btn-sm btn-ghost" aria-expanded={expanded} onClick={onToggleExpanded}>
            <ChevronDown size={14} className={`row-chevron${expanded ? ' flip' : ''}`} aria-hidden="true" />{expanded ? 'Hide payouts' : 'Payouts'}
          </button>
          {!isViewOnly && (
            <RowActions
              label={`More actions for ${v.provider}`}
              actions={[
                { label: 'Edit investment', icon: Pencil, onClick: () => onEdit(v) },
                { label: 'Duplicate as new', icon: Copy, onClick: () => onDuplicate(v) },
                { label: 'Delete investment', icon: Trash2, onClick: () => onDelete(v), danger: true },
              ]}
            />
          )}
        </div>
      </div>

      <div className="card-grid mt-3">
        <div><span className="text-muted text-sm">Invested</span><div className="fw-semibold">{formatCurrency(v.investment_amount)}</div></div>
        <div><span className="text-muted text-sm">Monthly Payout</span><div className="fw-semibold">{formatCurrency(v.monthly_payout)} <span className="text-muted text-sm">({formatCurrency(v.monthly_payout_per_unit)}/{ASSET_TYPES[type].unit})</span></div></div>
        <div><span className="text-muted text-sm">Payouts Received</span><div className="fw-semibold">{v.open_ended ? v.payouts_received_count : `${v.payouts_received_count} / ${v.payouts.length}`} · {formatCurrency(v.total_payouts_received)}</div></div>
        <div><span className="text-muted text-sm">Next Payout</span><div className="fw-semibold">{v.next_payout_date ? calendarDateFormat.format(new Date(v.next_payout_date)) : '-'}</div></div>
        <div><span className="text-muted text-sm">Capital Recovered</span><div className="fw-semibold">{(v.capital_recovered_pct || 0).toFixed(1)}%</div></div>
        <div><span className="text-muted text-sm">Break-even<InfoTooltip tip="Months of payouts needed to get the amount invested back." /></span><div className="fw-semibold">{v.break_even_months > 0 ? `${v.break_even_months.toFixed(1)} months` : '-'}</div></div>
        <div><span className="text-muted text-sm">Book Value</span><div className="fw-semibold">{formatCurrency(v.current_value)}</div></div>
        <div><span className="text-muted text-sm">Net Return</span><div className="fw-semibold" style={{ color: v.total_return >= 0 ? 'var(--success)' : 'var(--danger)' }}>{formatCurrency(v.total_return)}</div></div>
        <div><span className="text-muted text-sm">XIRR</span><div className="fw-semibold" style={{ color: v.xirr >= 0 ? 'var(--success)' : 'var(--danger)' }}>{formatPercent(v.xirr)}</div></div>
      </div>
      {v.gross_monthly_revenue > 0 && (
        <div className="text-muted text-sm mt-2">
          Stated milk sales: {formatCurrency(v.gross_monthly_revenue)}/month · your payout is {(v.monthly_payout / v.gross_monthly_revenue * 100).toFixed(0)}% of it
        </div>
      )}
      {v.identifiers?.length > 0 && (
        <div className="text-muted text-sm mt-2">{ASSET_TYPES[type].idLabel}: {v.identifiers.join(', ')}</div>
      )}

      {expanded && (
        <PayoutSchedule
          investment={v}
          today={today}
          isViewOnly={isViewOnly}
          onMarkAllDue={onMarkAllDue}
          onOpenReceipt={onOpenReceipt}
          onUndoReceipt={onUndoReceipt}
        />
      )}
    </div>
  );
}
