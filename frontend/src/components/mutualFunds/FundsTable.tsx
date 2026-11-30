import { Fragment } from 'react';
import { ChevronRight, List, Pencil, Plus, Trash2 } from 'lucide-react';
import type { MutualFund } from '../../types';
import { formatCurrency, formatPercent, formatDate } from '../../utils/format';
import RowActions from '../RowActions';
import { SortableTh, type SortDir } from '../ui';
import type { FundTotals } from './helpers';

interface FundsTableProps extends FundTotals {
  sorted: MutualFund[];
  sortProps: { sortCol: string; sortDir: SortDir; onSort: (col: string) => void };
  expandedFund: string | null;
  setExpandedFund: (id: string | null) => void;
  isViewOnly: boolean;
  onAddTx: (fundId: string) => void;
  onEdit: (fund: MutualFund) => void;
  onDelete: (fundId: string) => void;
  onDeleteTxn: (fundId: string, txnId: string) => void;
}

export default function FundsTable({
  sorted, sortProps, expandedFund, setExpandedFund, isViewOnly,
  totalInvested, totalCurrent, totalGain, totalGainPct, avgXirr,
  onAddTx, onEdit, onDelete, onDeleteTxn,
}: FundsTableProps) {
  return (
    <div className="table-container table-stack">
      <table>
        <thead>
          <tr>
            <SortableTh col="fund_name" {...sortProps}>Fund</SortableTh>
            <SortableTh col="fund_type" {...sortProps}>Type</SortableTh>
            <SortableTh col="total_invested" align="right" {...sortProps}>Invested</SortableTh>
            <SortableTh col="current_value" align="right" {...sortProps}>Value</SortableTh>
            <SortableTh col="gain_loss" align="right" {...sortProps}>Gain / loss</SortableTh>
            <SortableTh col="xirr" align="right" {...sortProps}>XIRR</SortableTh>
            <SortableTh col="current_nav" align="right" {...sortProps}>NAV</SortableTh>
            <th><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {sorted.map(f => {
            const open = expandedFund === f.id;
            const txCount = f.transactions?.length || 0;
            const up = f.gain_loss >= 0;
            const toggle = () => { if (txCount > 0) setExpandedFund(open ? null : f.id); };
            return (
              <Fragment key={f.id}>
                <tr className={open ? 'is-expanded' : undefined} style={{ cursor: txCount > 0 ? 'pointer' : undefined }} onClick={toggle}>
                  <td className="cell-primary">
                    <div className="cell-title">
                      {txCount > 0 && <ChevronRight size={15} className={`row-chevron${open ? ' open' : ''}`} aria-hidden="true" />}
                      <span className="cell-main">{f.fund_name}</span>
                      {f.is_elss && <span className="badge badge-elss">ELSS</span>}
                    </div>
                    <span className="cell-sub">{f.amc}{f.folio_number ? ` · Folio ${f.folio_number}` : ''}</span>
                  </td>
                  <td data-label="Type"><span className="badge badge-neutral">{f.fund_type}</span></td>
                  <td className="num" data-label="Invested">{formatCurrency(f.total_invested)}</td>
                  <td className="num" data-label="Current value"><span className="cell-main">{formatCurrency(f.current_value)}</span><span className="cell-sub">{f.total_units.toLocaleString('en-IN', { maximumFractionDigits: 3 })} units</span></td>
                  <td className="num" data-label="Gain / loss">
                    <span className={`${up ? 'text-success' : 'text-danger'} fw-semibold`}>{up ? '+' : ''}{formatCurrency(f.gain_loss)}</span>
                    <span className="cell-sub"><span className={`pill pill-sm ${up ? 'pill-up' : 'pill-down'}`}>{formatPercent(f.gain_loss_percent)}</span></span>
                  </td>
                  <td className={`num ${f.xirr >= 0 ? 'text-success' : 'text-danger'}`} data-label="XIRR">{formatPercent(f.xirr)}</td>
                  <td className="num" data-label="NAV">
                    {f.nav_pending ? (
                      <span className="text-muted" title="The latest NAV hasn't been fetched yet; the value uses the NAV of your latest transaction">NAV pending</span>
                    ) : (
                      <>₹{f.current_nav.toFixed(2)}</>
                    )}
                    {f.nav_last_updated && <span className="cell-sub">{formatDate(f.nav_last_updated)}</span>}
                  </td>
                  <td className="cell-actions">
                    <RowActions
                      inline={isViewOnly ? 0 : 1}
                      label={`Actions for ${f.fund_name}`}
                      actions={[
                        { label: 'Add transaction', inlineLabel: 'Add txn', icon: Plus, onClick: () => onAddTx(f.id), hidden: isViewOnly },
                        { label: open ? 'Hide transactions' : `View transactions (${txCount})`, icon: List, onClick: toggle, hidden: txCount === 0 },
                        { label: 'Edit fund', icon: Pencil, onClick: () => onEdit(f), hidden: isViewOnly },
                        { label: 'Delete fund', icon: Trash2, onClick: () => onDelete(f.id), danger: true, hidden: isViewOnly },
                      ]}
                    />
                  </td>
                </tr>
                {open && txCount > 0 && (
                  <tr className="row-detail">
                    <td className="p-0" colSpan={8}>
                      <div className="row-detail-panel">
                        <div className="row-detail-head">
                          <strong className="text-base">Transactions</strong>
                          <span className="text-muted text-sm">{txCount} transaction{txCount === 1 ? '' : 's'}</span>
                        </div>
                        <table>
                          <thead>
                            <tr>
                              <th>Date</th>
                              <th>Type</th>
                              <th className="num">Amount</th>
                              <th className="num">NAV</th>
                              <th className="num">Units</th>
                              {f.is_elss && <th>Lock-in ends</th>}
                              {!isViewOnly && <th><span className="sr-only">Actions</span></th>}
                            </tr>
                          </thead>
                          <tbody>
                            {[...f.transactions].sort((a, b) => b.date.localeCompare(a.date)).map(tx => {
                              const out = tx.type === 'redemption' || tx.type === 'switch_out';
                              return (
                                <tr key={tx.transaction_id}>
                                  <td>{formatDate(tx.date)}</td>
                                  <td><span className={`badge ${out ? 'badge-matured' : 'badge-active'} capitalize`}>{tx.type.replace(/_/g, ' ')}</span></td>
                                  <td className="num">{formatCurrency(tx.amount)}</td>
                                  <td className="num">₹{tx.nav_at_purchase.toFixed(4)}</td>
                                  <td className="num">{tx.units.toFixed(3)}</td>
                                  {f.is_elss && <td>{tx.lock_in_end ? formatDate(tx.lock_in_end) : '-'}</td>}
                                  {!isViewOnly && (
                                    <td className="cell-actions">
                                      <button
                                        className="btn btn-sm btn-danger"
                                        title="Delete transaction"
                                        aria-label={`Delete ${tx.type} of ${formatCurrency(tx.amount)} on ${formatDate(tx.date)}`}
                                        onClick={e => { e.stopPropagation(); onDeleteTxn(f.id, tx.transaction_id); }}
                                      >
                                        <Trash2 size={14} aria-hidden="true" />
                                      </button>
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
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
        {sorted.length > 1 && (
          <tfoot>
            <tr>
              <td className="cell-primary">Total · {sorted.length} funds</td>
              <td />
              <td className="num" data-label="Invested">{formatCurrency(totalInvested)}</td>
              <td className="num" data-label="Current value">{formatCurrency(totalCurrent)}</td>
              <td className="num" data-label="Gain / loss">
                <span className={totalGain >= 0 ? 'text-success' : 'text-danger'}>{totalGain >= 0 ? '+' : ''}{formatCurrency(totalGain)}</span>
                <span className="cell-sub">{formatPercent(totalGainPct)}</span>
              </td>
              <td className={`num ${avgXirr >= 0 ? 'text-success' : 'text-danger'}`} data-label="XIRR">{formatPercent(avgXirr)}</td>
              <td />
              <td className="cell-actions" />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
