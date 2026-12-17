import { useEffect, useState } from 'react';
import { getNPSAccounts, createNPSAccount, updateNPSAccount, deleteNPSAccount, addNPSContribution, refreshNPSNAV } from '../api/nps';
import type { NPSAccount, CreateNPSAccountRequest, UpdateNPSAccountRequest, AddNPSContributionRequest } from '../types';
import { formatCurrency, formatDate, formatPercent } from '../utils/format';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../components/ConfirmDialog';
import { Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import RowActions from '../components/RowActions';
import { LoadError, PageSkeleton } from '../components/ui';
import { SERIES } from '../components/chartUtils';
import { apiErrorMessage } from '../utils/errors';
import NPSStatementImport from '../components/NPSStatementImport';
import { NAVValuation, NPSContributions, StatementBalance, StatementTransactions } from '../components/NPSStatementTables';

// Units in a statement older than this miss recent contributions' units.
const STALE_UNITS_DAYS = 60;
const unitsAge = (date: string) => Math.floor((Date.now() - new Date(date).getTime()) / 86_400_000);

export default function NPSPage() {
  const { isViewOnly, viewAsUserId } = useAuth();
  const [accounts, setAccounts] = useState<NPSAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [showEdit, setShowEdit] = useState<NPSAccount | null>(null);
  const [showContrib, setShowContrib] = useState<string | null>(null);
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const [importId, setImportId] = useState<string | null>(null);
  const [details, setDetails] = useState<{ id: string; tab: 'balance' | 'transactions'; period: number } | null>(null);
  const [search, setSearch] = useState('');
  const [refreshingNAV, setRefreshingNAV] = useState(false);
  const [form, setForm] = useState<CreateNPSAccountRequest>({
    account_holder_name: '', pran: '', account_type: 'tier_1', fund_manager: '',
    date_of_joining: '', equity_pct: 50, corporate_bond_pct: 30, govt_sec_pct: 20,
    alternate_pct: 0, current_value: 0,
  });
  const [contribForm, setContribForm] = useState<AddNPSContributionRequest>({
    date: '', amount: 0, type: 'self',
  });
  const [editForm, setEditForm] = useState<UpdateNPSAccountRequest>({});

  const load = () => {
    getNPSAccounts().then(r => { setAccounts(r.data || []); setLoadError(''); }).catch(err => setLoadError(apiErrorMessage(err, 'Failed to load NPS accounts'))).finally(() => setLoading(false));
  };
  useEffect(() => { load(); }, [viewAsUserId]);
  const retry = () => { setLoadError(''); setLoading(true); load(); };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const sum = form.equity_pct + form.corporate_bond_pct + form.govt_sec_pct + form.alternate_pct;
    if (sum !== 100) { toast(`Allocation must total 100% (currently ${sum}%)`, 'error'); return; }
    try { await createNPSAccount(form); setShowAdd(false); toast('NPS account added'); load(); }
    catch { toast('Failed to add NPS account', 'error'); }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEdit) return;
    const sum = (editForm.equity_pct ?? 0) + (editForm.corporate_bond_pct ?? 0) + (editForm.govt_sec_pct ?? 0) + (editForm.alternate_pct ?? 0);
    if (sum !== 100) { toast(`Allocation must total 100% (currently ${sum}%)`, 'error'); return; }
    try { await updateNPSAccount(showEdit.id, editForm); setShowEdit(null); toast('NPS account updated'); load(); }
    catch { toast('Failed to update NPS account', 'error'); }
  };

  const handleDelete = async (id: string) => {
    if (!await confirm({ message: 'Delete this NPS account?', danger: true, confirmLabel: 'Delete' })) return;
    try { await deleteNPSAccount(id); toast('NPS account deleted'); load(); }
    catch { toast('Failed to delete', 'error'); }
  };

  const handleContrib = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showContrib) return;
    try { await addNPSContribution(showContrib, contribForm); setShowContrib(null); setContribForm({ date: '', amount: 0, type: 'self' }); toast('Contribution added'); load(); }
    catch { toast('Failed to add contribution', 'error'); }
  };

  const handleRefreshNAV = async () => {
    setRefreshingNAV(true);
    try {
      const { data } = await refreshNPSNAV();
      setAccounts(data.accounts || []);
      const name = (id: string) => data.accounts.find(a => a.id === id)?.account_holder_name ?? 'Account';
      const updated = data.results.filter(r => r.status === 'updated').length;
      const problems = data.results.filter(r => r.status !== 'updated');
      if (updated) toast(`Revalued ${updated} NPS account${updated === 1 ? '' : 's'} at the latest NAV`);
      if (problems.length) toast(problems.map(r => `${name(r.account_id)}: ${r.message}`).join('; '), problems.some(r => r.status === 'failed') ? 'error' : 'info');
    } catch (err) { toast(apiErrorMessage(err, 'Failed to refresh NAV'), 'error'); }
    finally { setRefreshingNAV(false); }
  };

  const totalValue = accounts.reduce((s, a) => s + a.current_value, 0);
  const totalContrib = accounts.reduce((s, a) => s + a.total_contribution, 0);
  const importAccount = accounts.find(a => a.id === importId);
  const detailAccount = accounts.find(a => a.id === details?.id);
  const selectedStatement = detailAccount?.statements?.[details?.period ?? 0];

  if (loading) return <PageSkeleton label="Loading" />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>NPS Accounts</h1>
          <p className="text-muted text-base">Total Value: {formatCurrency(totalValue)} | Total Contributions: {formatCurrency(totalContrib)}</p>
        </div>
        {!isViewOnly && <div className="header-actions">
          {accounts.some(a => a.statements?.length) && <button className="btn btn-outline" disabled={refreshingNAV} onClick={handleRefreshNAV} title="Value statement units at the latest NAVs published by NPS Trust">
            <RefreshCw size={15} className={refreshingNAV ? 'spin' : undefined} aria-hidden="true" />{refreshingNAV ? 'Refreshing…' : 'Refresh NAV'}
          </button>}
          <button className="btn btn-primary" onClick={() => setShowAdd(true)}><Plus size={16} aria-hidden="true" />Add NPS Account</button>
        </div>}
      </div>

      {!loadError && accounts.length > 0 && (() => {
        const gainLoss = totalValue - totalContrib;
        const gainPct = totalContrib > 0 ? (gainLoss / totalContrib) * 100 : 0;
        return (
          <div className="card-grid stat-grid mb-5">
            <div className="stat-card">
              <div className="label">NPS Accounts</div>
              <div className="value">{accounts.length}</div>
            </div>
            <div className="stat-card">
              <div className="label">Total Contributions</div>
              <div className="value">{formatCurrency(totalContrib)}</div>
            </div>
            <div className="stat-card">
              <div className="label">Current Value</div>
              <div className="value">{formatCurrency(totalValue)}</div>
            </div>
            <div className="stat-card">
              <div className="label">Total Gain/Loss</div>
              <div className={`value ${gainLoss >= 0 ? 'positive' : 'negative'}`}>{formatCurrency(gainLoss)} ({gainPct.toFixed(1)}%)</div>
            </div>
            <div className="stat-card">
              <div className="label">Avg XIRR</div>
              <div className={`value ${(() => { const w = accounts.filter(a => a.current_value > 0); const t = w.reduce((s, a) => s + a.current_value, 0); const x = t > 0 ? w.reduce((s, a) => s + a.xirr * a.current_value, 0) / t : 0; return x >= 0 ? 'positive' : 'negative'; })()}`}>
                {formatPercent((() => { const w = accounts.filter(a => a.current_value > 0); const t = w.reduce((s, a) => s + a.current_value, 0); return t > 0 ? w.reduce((s, a) => s + a.xirr * a.current_value, 0) / t : 0; })())}
              </div>
            </div>
          </div>
        );
      })()}
      {accounts.some(a => a.statements?.length) && (
        <p className="text-muted text-sm mb-3">Gain/loss and XIRR use the current value (from Refresh NAV, or entered manually) and recorded contributions. Incomplete contribution history can make these estimates inaccurate. NAV data from NPS Trust.</p>
      )}

      {loadError ? (
        <LoadError message={loadError} onRetry={retry} />
      ) : accounts.length === 0 ? (
        <div className="empty-state">
          <h3>No NPS accounts</h3>
          <p>Add one to get started.</p>
          {!isViewOnly && <button className="btn btn-primary" onClick={() => setShowAdd(true)}><Plus size={16} aria-hidden="true" />Add NPS Account</button>}
        </div>
      ) : (
        <div className="card-grid">
          <div style={{ gridColumn: '1 / -1' }}>
            <div className="search-bar mb-0">
              <input type="search" placeholder="Search by name or PRAN..." value={search} onChange={e => setSearch(e.target.value)} />
            </div>
          </div>
          {accounts.filter(a => !search || a.account_holder_name.toLowerCase().includes(search.toLowerCase()) || a.pran.toLowerCase().includes(search.toLowerCase())).map(a => (
            <div key={a.id} className="card">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-lg fw-semibold">{a.account_holder_name}</h3>
                  <p className="text-muted text-md">PRAN: {a.pran} | {a.account_type.toUpperCase()} | {a.fund_manager}</p>
                </div>
                <div className="text-right">
                  <div className="text-2xl fw-bold">{formatCurrency(a.current_value)}</div>
                  <div className="text-muted text-md">Tracked contributions: {formatCurrency(a.total_contribution)}</div>
                  <div className="text-md fw-semibold" style={{ color: a.xirr >= 0 ? 'var(--success)' : 'var(--danger)' }}>XIRR: {formatPercent(a.xirr)}</div>
                </div>
              </div>

              <div className="allocation-bar mt-3">
                <div className="allocation-segment" style={{ width: `${a.equity_pct}%`, background: 'var(--primary)' }}>E {a.equity_pct}%</div>
                <div className="allocation-segment" style={{ width: `${a.corporate_bond_pct}%`, background: 'var(--success)' }}>C {a.corporate_bond_pct}%</div>
                <div className="allocation-segment" style={{ width: `${a.govt_sec_pct}%`, background: 'var(--warning)' }}>G {a.govt_sec_pct}%</div>
                {a.alternate_pct > 0 && <div className="allocation-segment" style={{ width: `${a.alternate_pct}%`, background: SERIES.purple }}>A {a.alternate_pct}%</div>}
              </div>

              {a.nav_valuation ? (() => {
                const age = unitsAge(a.nav_valuation.units_as_of);
                const stale = age > STALE_UNITS_DAYS;
                return <p className="mt-2 text-sm" style={stale ? { padding: '8px 12px', background: 'var(--warning-soft)', borderRadius: 6, color: 'var(--warning-text)' } : { color: 'var(--text-muted)' }}>
                  Valued at NAV of {formatDate(a.nav_valuation.nav_date)} · units as of {formatDate(a.nav_valuation.units_as_of)}
                  {stale && <> ({age} days old). Contributions after that date are counted at cost, not market value. Import a newer statement for an accurate value.</>}
                </p>;
              })() : !!a.statements?.length && <p className="mt-2 text-sm text-muted">Current value is manually entered. Use Refresh NAV to value the statement units at the latest NAV.</p>}

              {a.section_80ccd1 > 0 && (
                <div className="mt-2 text-md" style={{ padding: '8px 12px', background: 'var(--success-soft)', borderRadius: 6, color: 'var(--success-text)' }}>
                  Tax: 80CCD(1): {formatCurrency(a.section_80ccd1)} | 80CCD(1B): {formatCurrency(a.section_80ccd1b)} | 80CCD(2): {formatCurrency(a.section_80ccd2)}
                </div>
              )}

              <div className="mt-3 flex flex-wrap gap-2 items-center">
                <button className="btn btn-sm btn-outline" onClick={() => setDetails({ id: a.id, tab: 'balance', period: 0 })}>View Balance</button>
                <button className="btn btn-sm btn-outline" onClick={() => setDetails({ id: a.id, tab: 'transactions', period: 0 })}>View Transactions</button>
                {!isViewOnly && <button className="btn btn-sm btn-outline" onClick={() => setImportId(a.id)}>Import Statement</button>}
                {!isViewOnly && <button className="btn btn-sm btn-outline" onClick={() => { setShowContrib(a.id); setContribForm({ date: '', amount: 0, type: 'self' }); }}><Plus size={14} aria-hidden="true" />Contribution</button>}
                {!isViewOnly && (
                  <RowActions
                    label={`More actions for NPS ${a.pran || ''}`.trim()}
                    actions={[
                      { label: 'Edit account', icon: Pencil, onClick: () => { setShowEdit(a); setEditForm({ fund_manager: a.fund_manager, equity_pct: a.equity_pct, corporate_bond_pct: a.corporate_bond_pct, govt_sec_pct: a.govt_sec_pct, alternate_pct: a.alternate_pct, current_value: a.current_value }); } },
                      { label: 'Delete account', icon: Trash2, onClick: () => handleDelete(a.id), danger: true },
                    ]}
                  />
                )}
              </div>

            </div>
          ))}
        </div>
      )}

      {importAccount && !isViewOnly && <NPSStatementImport
        account={importAccount}
        onClose={() => setImportId(null)}
        onImported={account => {
          setAccounts(current => current.map(a => a.id === account.id ? account : a));
          setImportId(null);
          setDetails({ id: account.id, tab: 'balance', period: 0 });
          toast('NPS statement imported');
        }}
      />}

      {details && detailAccount && (
        <div className="modal-overlay" onClick={() => setDetails(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="nps-details-title" onClick={e => e.stopPropagation()} style={{ maxWidth: 860 }}>
            <h2 id="nps-details-title">{detailAccount.account_holder_name}: {details.tab === 'balance' ? 'Balance' : 'Transactions'}</h2>
            <div className="flex flex-wrap gap-2 mb-3">
              <button type="button" className={`btn btn-sm ${details.tab === 'balance' ? 'btn-primary' : 'btn-outline'}`} aria-pressed={details.tab === 'balance'} onClick={() => setDetails({ ...details, tab: 'balance' })}>Balance</button>
              <button type="button" className={`btn btn-sm ${details.tab === 'transactions' ? 'btn-primary' : 'btn-outline'}`} aria-pressed={details.tab === 'transactions'} onClick={() => setDetails({ ...details, tab: 'transactions' })}>Transactions</button>
            </div>
            {details.tab === 'balance' && (detailAccount.nav_valuation
              ? <><h3 className="mb-2">Latest value</h3><NAVValuation valuation={detailAccount.nav_valuation} /><h3 className="mt-3 mb-2">Statement balance</h3></>
              : <p className="mb-3">Manually tracked current value: <strong>{formatCurrency(detailAccount.current_value)}</strong></p>)}
            {!!detailAccount.statements?.length && <div className="form-group">
              <label htmlFor="nps-statement-period">Statement period</label>
              <select id="nps-statement-period" value={details.period} onChange={e => setDetails({ ...details, period: Number(e.target.value) })}>
                {detailAccount.statements.map((s, i) => <option key={`${s.period_from}:${s.period_to}`} value={i}>{formatDate(s.period_from)} to {formatDate(s.period_to)}</option>)}
              </select>
            </div>}
            {details.tab === 'balance' ? (
              selectedStatement ? <StatementBalance statement={selectedStatement} /> : <p className="text-muted">No statement balance available yet.</p>
            ) : <>
              <h3 className="mb-2">Scheme transactions</h3>
              {selectedStatement ? <StatementTransactions statement={selectedStatement} /> : <p className="text-muted">No statement transactions available yet.</p>}
              <h3 className="mt-3 mb-2">Tracked contributions (all periods)</h3>
              <NPSContributions contributions={[...(detailAccount.contributions ?? [])].sort((a, b) => b.date.localeCompare(a.date))} />
            </>}
            <div className="modal-actions"><button type="button" className="btn btn-outline" onClick={() => setDetails(null)}>Close</button></div>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="modal-overlay" onClick={() => setShowAdd(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2>Add NPS Account</h2>
            <form onSubmit={handleAdd}>
              <div className="form-row">
                <div className="form-group"><label>Account Holder Name</label><input required value={form.account_holder_name} onChange={e => setForm({ ...form, account_holder_name: e.target.value })} /></div>
                <div className="form-group"><label>PRAN</label><input required value={form.pran} onChange={e => setForm({ ...form, pran: e.target.value })} /></div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Account Type</label>
                  <select value={form.account_type} onChange={e => setForm({ ...form, account_type: e.target.value as 'tier_1' | 'tier_2' })}>
                    <option value="tier_1">Tier 1</option><option value="tier_2">Tier 2</option>
                  </select>
                </div>
                <div className="form-group"><label>Fund Manager</label><input value={form.fund_manager} onChange={e => setForm({ ...form, fund_manager: e.target.value })} /></div>
              </div>
              <div className="form-row">
                <div className="form-group"><label>Date of Joining</label><input type="date" required value={form.date_of_joining} onChange={e => setForm({ ...form, date_of_joining: e.target.value })} /></div>
                <div className="form-group"><label>Current Value (₹)</label><input type="number" value={form.current_value || ''} onChange={e => setForm({ ...form, current_value: +e.target.value })} /></div>
              </div>
              <div className="form-row">
                <div className="form-group"><label>Equity %</label><input type="number" value={form.equity_pct} onChange={e => setForm({ ...form, equity_pct: +e.target.value })} /></div>
                <div className="form-group"><label>Corporate Bond %</label><input type="number" value={form.corporate_bond_pct} onChange={e => setForm({ ...form, corporate_bond_pct: +e.target.value })} /></div>
              </div>
              <div className="form-row">
                <div className="form-group"><label>Govt Securities %</label><input type="number" value={form.govt_sec_pct} onChange={e => setForm({ ...form, govt_sec_pct: +e.target.value })} /></div>
                <div className="form-group"><label>Alternate %</label><input type="number" value={form.alternate_pct} onChange={e => setForm({ ...form, alternate_pct: +e.target.value })} /></div>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Add</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showEdit && (
        <div className="modal-overlay" onClick={() => setShowEdit(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2>Edit NPS Account</h2>
            <form onSubmit={handleEdit}>
              <div className="form-group"><label>Fund Manager</label><input value={editForm.fund_manager || ''} onChange={e => setEditForm({ ...editForm, fund_manager: e.target.value })} /></div>
              <div className="form-group"><label>Current Value (₹)</label><input type="number" value={editForm.current_value || ''} onChange={e => setEditForm({ ...editForm, current_value: +e.target.value })} /></div>
              <div className="form-row">
                <div className="form-group"><label>Equity %</label><input type="number" value={editForm.equity_pct ?? ''} onChange={e => setEditForm({ ...editForm, equity_pct: +e.target.value })} /></div>
                <div className="form-group"><label>Corporate Bond %</label><input type="number" value={editForm.corporate_bond_pct ?? ''} onChange={e => setEditForm({ ...editForm, corporate_bond_pct: +e.target.value })} /></div>
              </div>
              <div className="form-row">
                <div className="form-group"><label>Govt Securities %</label><input type="number" value={editForm.govt_sec_pct ?? ''} onChange={e => setEditForm({ ...editForm, govt_sec_pct: +e.target.value })} /></div>
                <div className="form-group"><label>Alternate %</label><input type="number" value={editForm.alternate_pct ?? ''} onChange={e => setEditForm({ ...editForm, alternate_pct: +e.target.value })} /></div>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setShowEdit(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showContrib && (
        <div className="modal-overlay" onClick={() => setShowContrib(null)}>
          <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
            <h2>Add Contribution</h2>
            <form onSubmit={handleContrib}>
              <div className="form-group"><label>Date</label><input type="date" required value={contribForm.date} onChange={e => setContribForm({ ...contribForm, date: e.target.value })} /></div>
              <div className="form-group"><label>Amount (₹)</label><input type="number" required value={contribForm.amount || ''} onChange={e => setContribForm({ ...contribForm, amount: +e.target.value })} /></div>
              <div className="form-group">
                <label>Type</label>
                <select value={contribForm.type} onChange={e => setContribForm({ ...contribForm, type: e.target.value })}>
                  <option value="self">Self</option><option value="employer">Employer</option>
                </select>
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-outline" onClick={() => setShowContrib(null)}>Cancel</button>
                <button type="submit" className="btn btn-success">Add</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
