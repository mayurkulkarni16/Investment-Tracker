import { Fragment } from 'react';
import { CheckCheck, ChevronRight, CircleCheck, List, Pause, Pencil, Play, Trash2 } from 'lucide-react';
import type { SIP, SIPInstallment } from '../../types';
import { formatCurrency, formatDate, ordinalSuffix } from '../../utils/format';
import RowActions from '../RowActions';

export interface InstallmentActions {
  onConfirm: (sip: SIP, inst: SIPInstallment) => void;
  onEditConfirm: (sip: SIP, inst: SIPInstallment) => void;
  onSkip: (sip: SIP, inst: SIPInstallment) => void;
  onUndo: (sip: SIP, inst: SIPInstallment) => void;
}

interface SipsTableProps extends InstallmentActions {
  sips: SIP[];
  expandedSIP: string | null;
  setExpandedSIP: (id: string | null) => void;
  isViewOnly: boolean;
  onRecord: (sip: SIP) => void;
  onConfirmAll: (sip: SIP) => void;
  onEdit: (sip: SIP) => void;
  onToggle: (sip: SIP) => void;
  onDelete: (sipId: string) => void;
}

const STATUS_LABELS: Record<string, string> = { pending: 'To confirm' };
const STATUS_BADGES: Record<string, string> = { success: 'badge-active', skipped: 'badge-paused', pending: 'badge-pending' };

export default function SipsTable({ sips, expandedSIP, setExpandedSIP, isViewOnly, onRecord, onConfirmAll, onEdit, onToggle, onDelete, ...instActions }: SipsTableProps) {
  return (
    <div className="table-container table-stack">
      <table>
        <thead>
          <tr>
            <th>Fund</th>
            <th className="num">Amount</th>
            <th>Schedule</th>
            <th>Next SIP</th>
            <th>Installments</th>
            <th className="num">Invested</th>
            <th>Status</th>
            <th><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {sips.map(sip => {
            const open = expandedSIP === sip.id;
            const instCount = sip.installments?.length || 0;
            const pending = sip.pending_installments || 0;
            const toggle = () => { if (instCount > 0) setExpandedSIP(open ? null : sip.id); };
            return (
              <Fragment key={sip.id}>
                <tr className={open ? 'is-expanded' : undefined} style={{ cursor: instCount > 0 ? 'pointer' : undefined }} onClick={toggle}>
                  <td className="cell-primary">
                    <div className="cell-title">
                      {instCount > 0 && <ChevronRight size={15} className={`row-chevron${open ? ' open' : ''}`} aria-hidden="true" />}
                      <span className="cell-main">{sip.fund_name}</span>
                    </div>
                    <span className="cell-sub">Since {formatDate(sip.start_date)} · {sip.months_active} month{sip.months_active === 1 ? '' : 's'}</span>
                  </td>
                  <td className="num cell-main" data-label="Amount">{formatCurrency(sip.amount)}</td>
                  <td data-label="Schedule">
                    <span className="capitalize">{sip.frequency}</span>
                    <span className="cell-sub">{sip.frequency === 'weekly' ? `every ${new Date(sip.start_date).toLocaleDateString('en-IN', { weekday: 'long' })}` : `on the ${sip.sip_date}${ordinalSuffix(sip.sip_date)}`}</span>
                  </td>
                  <td data-label="Next SIP">{sip.status === 'active' && sip.next_sip_date ? formatDate(sip.next_sip_date) : '—'}</td>
                  <td data-label="Installments">
                    {sip.completed_installments}/{sip.total_installments}
                    {sip.missed_installments > 0 && <span className="cell-sub text-danger">{sip.missed_installments} missed</span>}
                    {pending > 0 && <span className="cell-sub"><span className="badge badge-pending">{pending} to confirm</span></span>}
                  </td>
                  <td className="num" data-label="Invested">{formatCurrency(sip.total_invested)}</td>
                  <td data-label="Status"><span className={`badge ${sip.status === 'active' ? 'badge-active' : sip.status === 'paused' ? 'badge-pending' : 'badge-matured'} capitalize`}>{sip.status}</span></td>
                  <td className="cell-actions">
                    <RowActions
                      inline={isViewOnly ? 0 : 1}
                      label={`Actions for ${sip.fund_name} SIP`}
                      actions={[
                        { label: `Confirm ${pending} pending installment${pending === 1 ? '' : 's'}`, inlineLabel: `Confirm ${pending}`, icon: CheckCheck, onClick: () => onConfirmAll(sip), hidden: isViewOnly || pending === 0 },
                        { label: 'Record installment', inlineLabel: 'Record', icon: CircleCheck, onClick: () => onRecord(sip), hidden: isViewOnly },
                        { label: open ? 'Hide installments' : `View installments (${instCount})`, icon: List, onClick: toggle, hidden: instCount === 0 },
                        { label: 'Edit SIP', icon: Pencil, onClick: () => onEdit(sip), hidden: isViewOnly },
                        { label: sip.status === 'active' ? 'Pause SIP' : 'Resume SIP', icon: sip.status === 'active' ? Pause : Play, onClick: () => onToggle(sip), hidden: isViewOnly },
                        { label: 'Delete SIP', icon: Trash2, onClick: () => onDelete(sip.id), danger: true, hidden: isViewOnly },
                      ]}
                    />
                  </td>
                </tr>
                {open && instCount > 0 && (
                  <tr className="row-detail">
                    <td className="p-0" colSpan={8}>
                      <div className="row-detail-panel">
                        <div className="row-detail-head">
                          <strong className="text-base">Installment history</strong>
                          <span className="text-muted text-sm">
                            {instCount} installment{instCount === 1 ? '' : 's'}
                            {pending > 0 && ` · ${pending} to confirm (${formatCurrency(sip.pending_amount)}), not yet counted in totals`}
                          </span>
                        </div>
                        <InstallmentTable sip={sip} isViewOnly={isViewOnly} {...instActions} />
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function InstallmentTable({ sip, isViewOnly, onConfirm, onEditConfirm, onSkip, onUndo }: InstallmentActions & { sip: SIP; isViewOnly: boolean }) {
  const rows = [...sip.installments].sort((a, b) => b.date.localeCompare(a.date));
  const showActions = !isViewOnly && rows.some(i => i.status === 'pending' || i.auto);
  return (
    <table>
      <thead>
        <tr>
          <th>Date</th><th className="num">Amount</th><th className="num">NAV</th><th className="num">Units</th><th>Status</th>
          {showActions && <th><span className="sr-only">Actions</span></th>}
        </tr>
      </thead>
      <tbody>
        {rows.map(inst => (
          <tr key={inst.installment_id}>
            <td>
              {formatDate(inst.date)}
              {inst.auto && <span className="cell-sub">From SIP schedule</span>}
              {inst.existing_transaction && <span className="cell-sub">Matched a purchase already in the fund</span>}
            </td>
            <td className="num">{formatCurrency(inst.amount)}</td>
            <td className="num">{inst.nav ? `₹${inst.nav.toFixed(4)}` : '-'}</td>
            <td className="num">{inst.units ? inst.units.toFixed(3) : '-'}</td>
            <td><span className={`badge ${STATUS_BADGES[inst.status] || 'badge-matured'} capitalize`}>{STATUS_LABELS[inst.status] || inst.status}</span></td>
            {showActions && (
              <td className="cell-actions">
                {inst.status === 'pending' ? (
                  <div className="flex gap-1 justify-end flex-wrap">
                    <button type="button" className="btn btn-sm btn-success" onClick={() => onConfirm(sip, inst)}>Confirm</button>
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => onEditConfirm(sip, inst)}>Edit</button>
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => onSkip(sip, inst)}>Skip</button>
                  </div>
                ) : inst.auto ? (
                  <div className="flex justify-end">
                    <button type="button" className="btn btn-sm btn-ghost" onClick={() => onUndo(sip, inst)}>Undo</button>
                  </div>
                ) : null}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
