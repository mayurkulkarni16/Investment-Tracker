import type { AlternateInvestment, AltPayout } from '../../types';
import { formatCurrency, formatDate, toInputDate } from '../../utils/format';
import { calendarDateFormat, payoutCurrency, payoutState, stateBadge } from './payouts';

interface PayoutScheduleProps {
  investment: AlternateInvestment;
  today: string;
  isViewOnly: boolean;
  onMarkAllDue: (investment: AlternateInvestment) => void;
  onOpenReceipt: (investment: AlternateInvestment, payout: AltPayout | null) => void;
  onUndoReceipt: (investment: AlternateInvestment, payout: AltPayout | null) => void;
}

// Expanded payout and buyback tables for one investment.
export default function PayoutSchedule({ investment: v, today, isViewOnly, onMarkAllDue, onOpenReceipt, onUndoReceipt }: PayoutScheduleProps) {
  const dueCount = v.payouts.filter(p => p.status === 'pending' && toInputDate(p.scheduled_date) <= today).length;
  return (
    <div className="mt-4">
      <div className="flex justify-between items-center mb-2">
        <h4>Monthly Payouts</h4>
        {!isViewOnly && dueCount > 0 && (
          <button className="btn btn-sm btn-success" onClick={() => onMarkAllDue(v)}>Mark all due as received ({dueCount})</button>
        )}
      </div>
      {v.billing_start_date && (
        <p className="text-muted text-sm mb-2">Billing from {calendarDateFormat.format(new Date(v.billing_start_date))}; payouts on the 5th after each billing month.</p>
      )}
      {v.open_ended && <p className="text-muted text-sm mb-2">Open-ended: the schedule always runs 12 months ahead.{v.valuation_method === 'straight_line' && v.useful_life_months ? ` Book value falls to nil over ${v.useful_life_months} months.` : ''}</p>}
      <div className="table-container mb-4" style={{ maxHeight: 420, overflowY: 'auto' }}>
        <table>
          <thead><tr><th>#</th><th>Scheduled</th><th className="num">Amount</th><th>Status</th><th>Received</th><th>Action</th></tr></thead>
          <tbody>
            {v.payouts.map((p, idx) => {
              const st = payoutState(p, today);
              const short = p.status === 'received' && p.received_amount < p.amount;
              return (
                <tr key={p.payout_id}>
                  <td>{idx + 1}</td>
                  <td>{calendarDateFormat.format(new Date(p.scheduled_date))}</td>
                  <td className="num">{payoutCurrency.format(p.amount)}</td>
                  <td><span className={`badge ${stateBadge[st]}`}>{st}</span></td>
                  <td>
                    {p.status === 'received' ? (
                      <>
                        {payoutCurrency.format(p.received_amount)} on {formatDate(p.received_date || p.scheduled_date)}
                        {short && <span className="badge badge-overdue ml-2">short {payoutCurrency.format(p.amount - p.received_amount)}</span>}
                      </>
                    ) : '-'}
                  </td>
                  <td>
                    {!isViewOnly && (p.status === 'received'
                      ? <button className="btn btn-sm btn-outline" onClick={() => onUndoReceipt(v, p)}>Undo</button>
                      : st !== 'upcoming' && <button className="btn btn-sm btn-success" onClick={() => onOpenReceipt(v, p)}>Mark Received</button>)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {v.buyback_amount > 0 && (
        <>
          <h4 className="mb-2">Buyback ({v.buyback_percent}% of cost)</h4>
          <div className="table-container">
            <table>
              <thead><tr><th>Due</th><th className="num">Amount</th><th>Status</th><th>Received</th><th>Action</th></tr></thead>
              <tbody>
                <tr>
                  <td>{calendarDateFormat.format(new Date(v.agreement_end_date))}</td>
                  <td className="num">{formatCurrency(v.buyback_amount)}</td>
                  <td><span className={`badge badge-${v.buyback_status}`}>{v.buyback_status}</span></td>
                  <td>{v.buyback_status === 'received' ? `${formatCurrency(v.buyback_received)} on ${formatDate(v.buyback_received_date || '')}` : '-'}</td>
                  <td>
                    {!isViewOnly && (v.buyback_status === 'received'
                      ? <button className="btn btn-sm btn-outline" onClick={() => onUndoReceipt(v, null)}>Undo</button>
                      : <button className="btn btn-sm btn-success" onClick={() => onOpenReceipt(v, null)}>Mark Received</button>)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}
      {v.notes && <div className="text-muted text-md mt-3">{v.notes}</div>}
    </div>
  );
}
