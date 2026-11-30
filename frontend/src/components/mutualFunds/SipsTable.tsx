import { Fragment } from 'react';
import { ChevronRight, CircleCheck, List, Pause, Pencil, Play, Trash2 } from 'lucide-react';
import type { SIP } from '../../types';
import { formatCurrency, formatDate } from '../../utils/format';
import RowActions from '../RowActions';

interface SipsTableProps {
  sips: SIP[];
  expandedSIP: string | null;
  setExpandedSIP: (id: string | null) => void;
  isViewOnly: boolean;
  onRecord: (sip: SIP) => void;
  onEdit: (sip: SIP) => void;
  onToggle: (sip: SIP) => void;
  onDelete: (sipId: string) => void;
}

export default function SipsTable({ sips, expandedSIP, setExpandedSIP, isViewOnly, onRecord, onEdit, onToggle, onDelete }: SipsTableProps) {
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
            const toggle = () => { if (instCount > 0) setExpandedSIP(open ? null : sip.id); };
            const suffix = sip.sip_date === 1 || sip.sip_date === 21 || sip.sip_date === 31 ? 'st' : sip.sip_date === 2 || sip.sip_date === 22 ? 'nd' : sip.sip_date === 3 || sip.sip_date === 23 ? 'rd' : 'th';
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
                  <td data-label="Schedule"><span className="capitalize">{sip.frequency}</span><span className="cell-sub">on the {sip.sip_date}{suffix}</span></td>
                  <td data-label="Next SIP">{sip.status === 'active' ? formatDate(sip.next_sip_date) : '—'}</td>
                  <td data-label="Installments">
                    {sip.completed_installments}/{sip.total_installments}
                    {sip.missed_installments > 0 && <span className="cell-sub text-danger">{sip.missed_installments} missed</span>}
                  </td>
                  <td className="num" data-label="Invested">{formatCurrency(sip.total_invested)}</td>
                  <td data-label="Status"><span className={`badge ${sip.status === 'active' ? 'badge-active' : sip.status === 'paused' ? 'badge-pending' : 'badge-matured'} capitalize`}>{sip.status}</span></td>
                  <td className="cell-actions">
                    <RowActions
                      inline={isViewOnly ? 0 : 1}
                      label={`Actions for ${sip.fund_name} SIP`}
                      actions={[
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
                          <span className="text-muted text-sm">{instCount} installment{instCount === 1 ? '' : 's'}</span>
                        </div>
                        <table>
                          <thead><tr><th>Date</th><th className="num">Amount</th><th className="num">NAV</th><th className="num">Units</th><th>Status</th></tr></thead>
                          <tbody>
                            {[...sip.installments].reverse().map(inst => (
                              <tr key={inst.installment_id}>
                                <td>{formatDate(inst.date)}</td>
                                <td className="num">{formatCurrency(inst.amount)}</td>
                                <td className="num">{inst.nav ? `₹${inst.nav.toFixed(4)}` : '-'}</td>
                                <td className="num">{inst.units ? inst.units.toFixed(3) : '-'}</td>
                                <td><span className={`badge ${inst.status === 'success' ? 'badge-active' : inst.status === 'skipped' ? 'badge-pending' : 'badge-matured'} capitalize`}>{inst.status}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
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
