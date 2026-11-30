import { useEffect, useState } from 'react';
import { getGoals, createGoal, updateGoal, deleteGoal, linkInvestment, batchLinkInvestments, unlinkInvestment } from '../api/goals';
import { getMutualFunds } from '../api/mutualFunds';
import { getStocks } from '../api/stocks';
import { getFixedDeposits } from '../api/fixedDeposits';
import { useAuth } from '../context/AuthContext';
import { getNPSAccounts } from '../api/nps';
import { getProvidentFunds } from '../api/providentFund';
import { getCorporateBonds } from '../api/corporateBonds';
import { getAlternateInvestments } from '../api/alternateInvestments';
import type { Goal, CreateGoalRequest, UpdateGoalRequest, LinkInvestmentRequest } from '../types';
import { formatCurrency, formatDate, formatCompactINR } from '../utils/format';
import { useToast } from '../components/Toast';
import { useConfirm } from '../components/ConfirmDialog';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { Link2, Pencil, Trash2, Plus } from 'lucide-react';
import RowActions from '../components/RowActions';
import { LoadError, PageSkeleton } from '../components/ui';
import { SERIES } from '../components/chartUtils';
import { apiErrorMessage } from '../utils/errors';

const CATEGORIES = ['retirement', 'education', 'house', 'car', 'wedding', 'emergency', 'travel', 'other'];
const ICONS: Record<string, string> = { retirement: '🏖️', education: '🎓', house: '🏠', car: '🚗', wedding: '💍', emergency: '🆘', travel: '✈️', other: '🎯' };

export default function GoalsPage() {
  const { isViewOnly, viewAsUserId } = useAuth();
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [showEdit, setShowEdit] = useState<Goal | null>(null);
  const [showLink, setShowLink] = useState<string | null>(null);
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [form, setForm] = useState<CreateGoalRequest>({ name: '', category: 'retirement', target_amount: 0, target_date: '', assumed_return_rate: 0, inflation_rate: 6 });
  const [editForm, setEditForm] = useState<UpdateGoalRequest>({});
  const [linkForm, setLinkForm] = useState<LinkInvestmentRequest>({ investment_type: 'mutual_fund', investment_id: '', investment_name: '', allocated_pct: 100 });
  const [availableInvestments, setAvailableInvestments] = useState<{ id: string; name: string }[]>([]);
  const [selectedInvestments, setSelectedInvestments] = useState<{ id: string; name: string }[]>([]);
  const [loadingInv, setLoadingInv] = useState(false);

  const load = () => { getGoals().then(r => { setGoals(r.data || []); setLoadError(''); }).catch(err => setLoadError(apiErrorMessage(err, 'Failed to load goals'))).finally(() => setLoading(false)); };
  useEffect(() => { load(); }, [viewAsUserId]);
  const retry = () => { setLoadError(''); setLoading(true); load(); };

  const fetchInvestments = async (type: string) => {
    setLoadingInv(true);
    try {
      let items: { id: string; name: string }[] = [];
      switch (type) {
        case 'mutual_fund': { const r = await getMutualFunds(); items = (r.data || []).map(i => ({ id: i.id, name: i.fund_name })); break; }
        case 'stock': { const r = await getStocks(); items = (r.data || []).map(i => ({ id: i.id, name: `${i.stock_name} (${i.symbol})` })); break; }
        case 'fixed_deposit': { const r = await getFixedDeposits(); items = (r.data || []).map(i => ({ id: i.id, name: `${i.bank_name} - ${i.fd_number}` })); break; }
        case 'nps': { const r = await getNPSAccounts(); items = (r.data || []).map(i => ({ id: i.id, name: `${i.account_holder_name} (${i.pran})` })); break; }
        case 'provident_fund': { const r = await getProvidentFunds(); items = (r.data || []).map(i => ({ id: i.id, name: `${i.employer_name} - ${i.account_number}` })); break; }
        case 'corporate_bond': { const r = await getCorporateBonds(); items = (r.data || []).map(i => ({ id: i.id, name: `${i.bond_name} (${i.issuer})` })); break; }
        case 'alternate_investment': { const r = await getAlternateInvestments(); items = (r.data || []).map(i => ({ id: i.id, name: [i.provider, i.asset_name].filter(Boolean).join(' · ') })); break; }
      }
      setAvailableInvestments(items);
    } catch { setAvailableInvestments([]); }
    setLoadingInv(false);
  };

  const handleAdd = async (e: React.FormEvent) => { e.preventDefault(); try { await createGoal({ ...form, icon: ICONS[form.category] || '🎯' }); setShowAdd(false); toast('Goal added'); load(); } catch { toast('Failed to add goal', 'error'); } };
  const handleEdit = async (e: React.FormEvent) => { e.preventDefault(); if (!showEdit) return; try { await updateGoal(showEdit.id, editForm); setShowEdit(null); toast('Goal updated'); load(); } catch { toast('Failed to update goal', 'error'); } };
  const handleDelete = async (id: string) => { if (!await confirm({ message: 'Delete this goal?', danger: true, confirmLabel: 'Delete' })) return; try { await deleteGoal(id); toast('Goal deleted'); load(); } catch { toast('Failed to delete goal', 'error'); } };
  const handleLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showLink) return;
    try {
      if (selectedInvestments.length > 0) {
        const investments = selectedInvestments.map(inv => ({
          investment_type: linkForm.investment_type,
          investment_id: inv.id,
          investment_name: inv.name,
          allocated_pct: linkForm.allocated_pct,
        }));
        await batchLinkInvestments(showLink, investments);
        toast(`${selectedInvestments.length} investment(s) linked`);
      } else if (linkForm.investment_id) {
        await linkInvestment(showLink, linkForm);
        toast('Investment linked');
      }
      setShowLink(null);
      setSelectedInvestments([]);
      load();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error;
      toast(msg ? `Failed to link: ${msg}` : 'Failed to link investment', 'error');
    }
  };
  const handleUnlink = async (goalId: string, invId: string) => { try { await unlinkInvestment(goalId, invId); toast('Investment unlinked'); load(); } catch { toast('Failed to unlink', 'error'); } };

  if (loading) return <PageSkeleton label="Loading" />;

  return (
    <div>
      <div className="page-header">
        <h1>Financial Goals</h1>
        {!isViewOnly && <button className="btn btn-primary" onClick={() => setShowAdd(true)}><Plus size={16} aria-hidden="true" />Add Goal</button>}
      </div>

      {!loadError && goals.length > 0 && (() => {
        const totalTarget = goals.reduce((s, g) => s + g.target_amount, 0);
        const totalCurrent = goals.reduce((s, g) => s + g.current_value, 0);
        const onTrack = goals.filter(g => g.on_track).length;
        const overallProgress = totalTarget > 0 ? (totalCurrent / totalTarget) * 100 : 0;
        return (
          <div className="card-grid stat-grid mb-5">
            <div className="stat-card">
              <div className="label">Goals (On Track)</div>
              <div className="value">{onTrack} / {goals.length}</div>
            </div>
            <div className="stat-card">
              <div className="label">Total Target</div>
              <div className="value">{formatCurrency(totalTarget)}</div>
            </div>
            <div className="stat-card">
              <div className="label">Current Value</div>
              <div className="value">{formatCurrency(totalCurrent)}</div>
            </div>
            <div className="stat-card">
              <div className="label">Overall Progress</div>
              <div className="value">{overallProgress.toFixed(1)}%</div>
            </div>
          </div>
        );
      })()}

      {loadError ? (
        <LoadError message={loadError} onRetry={retry} />
      ) : goals.length === 0 ? (
        <div className="empty-state">
          <h3>No goals set</h3>
          <p>Start planning your financial future!</p>
          {!isViewOnly && <button className="btn btn-primary" onClick={() => setShowAdd(true)}><Plus size={16} aria-hidden="true" />Add Goal</button>}
        </div>
      ) : (
        <div className="card-grid">
          <div className="flex gap-3 items-center" style={{ gridColumn: '1 / -1' }}>
            <div className="search-bar flex-1 mb-0">
              <input type="search" placeholder="Search goals..." value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <div className="flex gap-1">
              {['all', 'on_track', 'behind', 'achieved'].map(s => (
                <button key={s} className={`chip${statusFilter === s ? ' active' : ''}`} aria-pressed={statusFilter === s} onClick={() => setStatusFilter(s)}>{s === 'on_track' ? 'On Track' : s.charAt(0).toUpperCase() + s.slice(1)}</button>
              ))}
            </div>
          </div>
          {goals.filter(g => {
            const matchSearch = !search || g.name.toLowerCase().includes(search.toLowerCase()) || g.category.toLowerCase().includes(search.toLowerCase());
            const matchStatus = statusFilter === 'all' || (statusFilter === 'on_track' && g.on_track) || (statusFilter === 'behind' && !g.on_track && g.progress_pct < 100) || (statusFilter === 'achieved' && g.progress_pct >= 100);
            return matchSearch && matchStatus;
          }).map(g => (
            <div key={g.id} className="card cursor-pointer" onClick={() => setExpanded(expanded === g.id ? null : g.id)}>
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-lg fw-semibold">{g.icon} {g.name}</h3>
                  <p className="text-muted text-md">{g.category} | Target: {new Date(g.target_date).toLocaleDateString()}</p>
                </div>
                <span className={`badge ${g.on_track ? 'badge-active' : 'badge-matured'}`}>
                  {g.on_track ? 'On Track' : 'Behind'}
                </span>
              </div>

              <div className="mt-3">
                <div className="flex justify-between text-md mb-1 flex-wrap gap-1">
                  <span className="fw-semibold">{formatCurrency(g.current_value)}</span>
                  <span className="text-muted">
                    of {formatCurrency(g.target_amount)}
                    {g.inflation_rate > 0 && g.inflated_target > g.target_amount && (
                      <span className="text-muted" title={`${g.inflation_rate}% inflation`}> ({formatCurrency(g.inflated_target)} in {new Date(g.target_date).getFullYear()} money)</span>
                    )}
                  </span>
                </div>
                <div className="w-full" style={{ background: 'var(--border)', borderRadius: 6, height: 10, overflow: 'hidden' }}>
                  <div style={{
                    width: `${Math.min(g.progress_pct, 100)}%`, height: '100%', borderRadius: 6,
                    background: g.progress_pct >= 100 ? 'var(--success)' : g.progress_pct >= 50 ? 'var(--primary)' : 'var(--warning)',
                  }}></div>
                </div>
                <p className="text-muted text-sm mt-1">
                  {g.progress_pct?.toFixed(1)}% complete | {g.months_remaining} months left | Investing {formatCurrency(g.monthly_contribution || 0)}/mo
                  {' '}at {g.effective_return_rate}%{g.assumed_return_rate > 0 ? '' : ' (auto)'}
                  {g.additional_monthly_needed > 0 && <span className="text-danger"> | Need {formatCurrency(g.additional_monthly_needed)}/mo more</span>}
                  {g.shortfall > 0 && <span className="text-danger"> | Projected shortfall: {formatCurrency(g.shortfall)}</span>}
                  {g.projected_date && <span> | Est. completion: {formatDate(g.projected_date)}</span>}
                </p>
              </div>

              {expanded === g.id && g.projection_points && g.projection_points.length > 1 && (
                <div className="mt-4">
                  <h4 className="text-base fw-semibold mb-2">Goal Projection (current value + current contributions)</h4>
                  <ResponsiveContainer width="100%" height={200}>
                    <LineChart data={g.projection_points}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="month" fontSize={11} label={{ value: 'Months', position: 'insideBottom', offset: -3, fontSize: 11 }} />
                      <YAxis tickFormatter={(v) => formatCompactINR(Number(v))} fontSize={11} />
                      <Tooltip formatter={(val) => formatCurrency(val as number)} labelFormatter={(l) => `Month ${l}`} />
                      <ReferenceLine y={g.inflated_target || g.target_amount} stroke={SERIES.negative} strokeDasharray="5 5" label={{ value: 'Target', fill: SERIES.negative, fontSize: 11 }} />
                      <Line type="monotone" dataKey="value" name="Projected" stroke={SERIES.primary} dot={false} strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}

              <div className="mt-3 flex gap-2 items-center" onClick={e => e.stopPropagation()}>
                {!isViewOnly && <button className="btn btn-sm btn-outline" onClick={() => { setShowLink(g.id); fetchInvestments(linkForm.investment_type); }}><Link2 size={14} aria-hidden="true" />Link investment</button>}
                {!isViewOnly && (
                  <RowActions
                    label={`More actions for ${g.name}`}
                    actions={[
                      { label: 'Edit goal', icon: Pencil, onClick: () => { setShowEdit(g); setEditForm({ name: g.name, category: g.category, target_amount: g.target_amount, target_date: g.target_date?.slice(0, 10), assumed_return_rate: g.assumed_return_rate, inflation_rate: g.inflation_rate || 0, priority: g.priority, status: g.status, notes: g.notes }); } },
                      { label: 'Delete goal', icon: Trash2, onClick: () => handleDelete(g.id), danger: true },
                    ]}
                  />
                )}
              </div>

              {expanded === g.id && g.linked_investments?.length > 0 && (
                <div className="mt-3">
                  <h4 className="text-base fw-semibold mb-1">Linked Investments</h4>
                  {g.linked_investments.map(li => (
                    <div key={li.investment_id} className="payout-item text-md">
                      <span>{li.investment_name} ({li.investment_type}) — {li.allocated_pct}%</span>
                      {!isViewOnly && <button className="btn btn-sm btn-danger" onClick={(e) => { e.stopPropagation(); handleUnlink(g.id, li.investment_id); }}>Remove</button>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showAdd && (
        <div className="modal-overlay" onClick={() => setShowAdd(false)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <h2>Add Goal</h2>
            <form onSubmit={handleAdd}>
              <div className="form-group"><label>Goal Name</label><input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></div>
              <div className="form-row">
                <div className="form-group">
                  <label>Category</label>
                  <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                    {CATEGORIES.map(c => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
                  </select>
                </div>
                <div className="form-group"><label>Target Amount (₹)</label><input type="number" required value={form.target_amount || ''} onChange={e => setForm({ ...form, target_amount: +e.target.value })} /></div>
              </div>
              <div className="form-row">
                <div className="form-group"><label>Target Date</label><input type="date" required value={form.target_date} onChange={e => setForm({ ...form, target_date: e.target.value })} /></div>
                <div className="form-group"><label>Inflation %</label><input type="number" min={0} max={20} step="0.5" value={form.inflation_rate ?? 0} onChange={e => setForm({ ...form, inflation_rate: e.target.value === '' ? 0 : +e.target.value })} /></div>
              </div>
              <div className="form-group">
                <label>Expected Return %</label>
                <input type="number" min={0} max={50} step="0.1" placeholder="Auto (from linked investments)" value={form.assumed_return_rate || ''} onChange={e => setForm({ ...form, assumed_return_rate: e.target.value === '' ? 0 : +e.target.value })} />
                <div className="text-muted text-xs mt-1">Leave blank to use the long-term return of the investments you link. Set inflation to 0 if the target is already in future rupees.</div>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Add</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showLink && (
        <div className="modal-overlay" onClick={() => { setShowLink(null); setSelectedInvestments([]); }}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <h2>Link Investment</h2>
            <form onSubmit={handleLink}>
              <div className="form-group">
                <label>Investment Type</label>
                <select value={linkForm.investment_type} onChange={e => { const type = e.target.value; setLinkForm({ ...linkForm, investment_type: type, investment_id: '', investment_name: '' }); setSelectedInvestments([]); fetchInvestments(type); }}>
                  <option value="mutual_fund">Mutual Fund</option><option value="stock">Stock</option><option value="fixed_deposit">Fixed Deposit</option>
                  <option value="nps">NPS</option><option value="provident_fund">Provident Fund</option><option value="corporate_bond">Corporate Bond</option>
                  <option value="alternate_investment">Alternate Investment</option>
                </select>
                {linkForm.investment_type === 'alternate_investment' && (
                  <small className="text-muted">Counts the payouts still due before the goal date (reinvested at the goal's return), plus the buyback if it is paid by then, otherwise the book value on the goal date. Principal that is not returned is not counted.</small>
                )}
                {linkForm.investment_type === 'corporate_bond' && (
                  <small className="text-muted">Counts coupons and principal repaid before the goal date (reinvested at the goal's return). Principal maturing after the goal date counts at face value.</small>
                )}
              </div>
              <div className="form-group">
                <label>Select Investment(s)</label>
                {loadingInv ? <p className="text-muted text-md">Loading...</p> : (() => {
                  const goal = goals.find(g => g.id === showLink);
                  const linkedIds = new Set((goal?.linked_investments || []).map(li => li.investment_id));
                  const filtered = availableInvestments.filter(inv => !linkedIds.has(inv.id));
                  if (filtered.length === 0) return <p className="text-muted text-md">No {linkForm.investment_type.replace(/_/g, ' ')}s available to link.</p>;
                  return (
                    <div style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8, padding: '4px 0' }}>
                      <div style={{ padding: '6px 12px', borderBottom: '1px solid var(--border)' }}>
                        <label className="flex items-center cursor-pointer text-md fw-semibold m-0" style={{ gap: 10 }}>
                          <input type="checkbox" style={{ width: 16, height: 16, flexShrink: 0 }} checked={selectedInvestments.length === filtered.length} onChange={e => {
                            if (e.target.checked) { setSelectedInvestments(filtered); setLinkForm({ ...linkForm, investment_id: '', investment_name: '' }); }
                            else setSelectedInvestments([]);
                          }} />
                          <span>Select All ({filtered.length})</span>
                        </label>
                      </div>
                      {filtered.map(inv => (
                        <label className="flex items-center cursor-pointer text-md m-0" key={inv.id} style={{ gap: 10, padding: '6px 12px' }}>
                          <input type="checkbox" style={{ width: 16, height: 16, flexShrink: 0 }} checked={selectedInvestments.some(s => s.id === inv.id)} onChange={e => {
                            if (e.target.checked) { setSelectedInvestments([...selectedInvestments, inv]); setLinkForm({ ...linkForm, investment_id: '', investment_name: '' }); }
                            else setSelectedInvestments(selectedInvestments.filter(s => s.id !== inv.id));
                          }} />
                          <span>{inv.name}</span>
                        </label>
                      ))}
                    </div>
                  );
                })()}
                {selectedInvestments.length > 0 && <p className="text-sm text-muted mt-1">{selectedInvestments.length} selected</p>}
              </div>
              <div className="form-group"><label>Allocation % (each)</label><input type="number" min={1} max={100} value={linkForm.allocated_pct} onChange={e => setLinkForm({ ...linkForm, allocated_pct: +e.target.value })} /></div>
              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => { setShowLink(null); setSelectedInvestments([]); }}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={selectedInvestments.length === 0 && !linkForm.investment_id}>Link{selectedInvestments.length > 1 ? ` (${selectedInvestments.length})` : ''}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showEdit && (
        <div className="modal-overlay" onClick={() => setShowEdit(null)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <h2>Edit Goal</h2>
            <form onSubmit={handleEdit}>
              <div className="form-group"><label>Name</label><input value={editForm.name || ''} onChange={e => setEditForm({ ...editForm, name: e.target.value })} /></div>
              <div className="form-row">
                <div className="form-group">
                  <label>Category</label>
                  <select value={editForm.category || ''} onChange={e => setEditForm({ ...editForm, category: e.target.value })}>
                    {CATEGORIES.map(c => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Priority</label>
                  <select value={editForm.priority || 'medium'} onChange={e => setEditForm({ ...editForm, priority: e.target.value })}>
                    <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group"><label>Target Amount (₹)</label><input type="number" value={editForm.target_amount || ''} onChange={e => setEditForm({ ...editForm, target_amount: +e.target.value })} /></div>
                <div className="form-group"><label>Target Date</label><input type="date" value={editForm.target_date || ''} onChange={e => setEditForm({ ...editForm, target_date: e.target.value })} /></div>
              </div>
              <div className="form-row">
                <div className="form-group"><label>Return Rate (%)</label><input type="number" min={0} max={50} step="0.1" placeholder="Auto" value={editForm.assumed_return_rate || ''} onChange={e => setEditForm({ ...editForm, assumed_return_rate: e.target.value === '' ? 0 : +e.target.value })} /></div>
                <div className="form-group"><label>Inflation (%)</label><input type="number" min={0} max={20} step="0.5" value={editForm.inflation_rate ?? 0} onChange={e => setEditForm({ ...editForm, inflation_rate: e.target.value === '' ? 0 : +e.target.value })} /></div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Status</label>
                  <select value={editForm.status || 'active'} onChange={e => setEditForm({ ...editForm, status: e.target.value })}>
                    <option value="active">Active</option><option value="paused">Paused</option><option value="achieved">Achieved</option><option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>
              <div className="form-group"><label>Notes</label><textarea value={editForm.notes || ''} onChange={e => setEditForm({ ...editForm, notes: e.target.value })} rows={2} /></div>
              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setShowEdit(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
