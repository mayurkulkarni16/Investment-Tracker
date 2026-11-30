import { useEffect, useState } from 'react';
import { CalendarCheck, Plus, RefreshCw, Upload } from 'lucide-react';
import { getMutualFunds, createMutualFund, deleteMutualFund, addMFTransaction, deleteMFTransaction, refreshNAV, updateMutualFund } from '../api/mutualFunds';
import { getSIPs, createSIP, updateSIP, deleteSIP, recordSIPInstallment, resolveSIPInstallment, confirmAllSIPInstallments, syncDueSIPInstallments } from '../api/sips';
import type { MutualFund, CreateMutualFundRequest, AddMFTransactionRequest, UpdateMutualFundRequest, SIP, SIPInstallment, CreateSIPRequest, UpdateSIPRequest, RecordSIPInstallmentRequest, ResolveSIPInstallmentRequest } from '../types';
import { useToast } from '../components/Toast';
import { useConfirm } from '../components/ConfirmDialog';
import { useAuth } from '../context/AuthContext';
import { FilterChips, LoadError, PageSkeleton, Tabs } from '../components/ui';
import { useSort } from '../utils/useSort';
import { apiErrorMessage } from '../utils/errors';
import { toInputDate } from '../utils/format';
import { FUND_SORT } from '../components/mutualFunds/helpers';
import { useCasImport } from '../components/mutualFunds/useCasImport';
import { useSipImport } from '../components/mutualFunds/useSipImport';
import { FundSummaryCards, SipSummaryCards } from '../components/mutualFunds/SummaryCards';
import FundsTable from '../components/mutualFunds/FundsTable';
import SipsTable from '../components/mutualFunds/SipsTable';
import { AddFundModal, AddTransactionModal, EditFundModal } from '../components/mutualFunds/FundModals';
import { AddSIPModal, ConfirmInstallmentModal, EditSIPModal, RecordInstallmentModal } from '../components/mutualFunds/SipModals';
import CasImportModal from '../components/mutualFunds/CasImportModal';
import SipImportModal from '../components/mutualFunds/SipImportModal';

export default function MutualFundsPage() {
  const { isViewOnly, viewAsUserId } = useAuth();
  const [funds, setFunds] = useState<MutualFund[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [showTx, setShowTx] = useState<string | null>(null);
  const [showEdit, setShowEdit] = useState<MutualFund | null>(null);
  const [expandedFund, setExpandedFund] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'elss'>('all');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'funds' | 'sips'>('funds');
  const [submitting, setSubmitting] = useState(false);
  const [refreshingNAV, setRefreshingNAV] = useState(false);
  const [checkingDue, setCheckingDue] = useState(false);
  const { toast } = useToast();
  const { confirm } = useConfirm();

  // SIP state
  const [sips, setSips] = useState<SIP[]>([]);
  const [showAddSIP, setShowAddSIP] = useState(false);
  const [showEditSIP, setShowEditSIP] = useState<SIP | null>(null);
  const [showRecordSIP, setShowRecordSIP] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{ sip: SIP; inst: SIPInstallment } | null>(null);
  const [confirmForm, setConfirmForm] = useState<ResolveSIPInstallmentRequest>({ action: 'confirm' });
  const [expandedSIP, setExpandedSIP] = useState<string | null>(null);
  const [sipForm, setSipForm] = useState<CreateSIPRequest>({ fund_name: '', amount: 0, frequency: 'monthly', sip_date: 1, start_date: '' });
  const [editSIPForm, setEditSIPForm] = useState<UpdateSIPRequest>({});
  const [recordForm, setRecordForm] = useState<RecordSIPInstallmentRequest>({ date: '', amount: 0, status: 'success' });

  const [form, setForm] = useState<CreateMutualFundRequest>({ fund_name: '', amc: '', fund_type: 'Equity', scheme_code: '', is_elss: false });
  const [txForm, setTxForm] = useState<AddMFTransactionRequest>({ date: '', type: 'purchase', amount: 0, nav_at_purchase: 0 });
  const [editForm, setEditForm] = useState<UpdateMutualFundRequest>({ fund_name: '', amc: '', fund_type: 'Equity', scheme_code: '', is_elss: false });

  const load = () => {
    Promise.all([
      getMutualFunds().then(r => setFunds(r.data || [])),
      getSIPs().then(r => setSips(r.data || [])),
    ])
      .then(() => setLoadError(''))
      .catch(err => setLoadError(apiErrorMessage(err, 'Failed to load mutual funds')))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [viewAsUserId]);
  const retry = () => { setLoadError(''); setLoading(true); load(); };

  const casImport = useCasImport(load);
  const sipImport = useSipImport(funds, sips, load);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createMutualFund(form);
      setShowAdd(false);
      setForm({ fund_name: '', amc: '', fund_type: 'Equity', scheme_code: '', is_elss: false });
      toast('Mutual fund added successfully');
      load();
    } catch { toast('Failed to add mutual fund', 'error'); }
    finally { setSubmitting(false); }
  };

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showTx) return;
    setSubmitting(true);
    try {
      await addMFTransaction(showTx, txForm);
      setShowTx(null);
      setTxForm({ date: '', type: 'purchase', amount: 0, nav_at_purchase: 0 });
      toast('Transaction added');
      load();
    } catch { toast('Failed to add transaction', 'error'); }
    finally { setSubmitting(false); }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEdit) return;
    setSubmitting(true);
    try {
      await updateMutualFund(showEdit.id, editForm);
      setShowEdit(null);
      toast('Fund updated');
      load();
    } catch { toast('Failed to update fund', 'error'); }
    finally { setSubmitting(false); }
  };

  const openEdit = (f: MutualFund) => {
    setEditForm({
      fund_name: f.fund_name,
      amc: f.amc,
      fund_type: f.fund_type,
      scheme_code: f.scheme_code,
      folio_number: f.folio_number,
      is_elss: f.is_elss,
      notes: f.notes,
    });
    setShowEdit(f);
  };

  const handleDelete = async (id: string) => {
    if (!await confirm({ message: 'Delete this mutual fund?', danger: true, confirmLabel: 'Delete' })) return;
    try { await deleteMutualFund(id); toast('Fund deleted'); load(); }
    catch { toast('Failed to delete fund', 'error'); }
  };

  const handleDeleteTxn = async (fundId: string, txnId: string) => {
    if (!await confirm({ message: 'Delete this transaction? Fund totals will be recalculated.', danger: true, confirmLabel: 'Delete' })) return;
    try { await deleteMFTransaction(fundId, txnId); toast('Transaction deleted'); load(); }
    catch { toast('Failed to delete transaction', 'error'); }
  };

  const handleRefresh = async () => {
    setRefreshingNAV(true);
    try { await refreshNAV(); toast('NAV refreshed'); load(); }
    catch { toast('Failed to refresh NAV', 'error'); }
    finally { setRefreshingNAV(false); }
  };

  // SIP handlers
  const handleAddSIP = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fund = funds.find(f => f.id === sipForm.fund_id);
      await createSIP({ ...sipForm, fund_name: fund?.fund_name || sipForm.fund_name });
      setShowAddSIP(false);
      setSipForm({ fund_name: '', amount: 0, frequency: 'monthly', sip_date: 1, start_date: '' });
      toast('SIP added');
      load();
    } catch { toast('Failed to add SIP', 'error'); }
    finally { setSubmitting(false); }
  };

  const handleRecordSIP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showRecordSIP) return;
    setSubmitting(true);
    try {
      await recordSIPInstallment(showRecordSIP, recordForm);
      setShowRecordSIP(null);
      setRecordForm({ date: '', amount: 0, status: 'success' });
      toast('Installment recorded');
      load();
    } catch { toast('Failed to record installment', 'error'); }
    finally { setSubmitting(false); }
  };

  const handleEditSIP = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEditSIP) return;
    setSubmitting(true);
    try {
      await updateSIP(showEditSIP.id, editSIPForm);
      setShowEditSIP(null);
      toast('SIP updated');
      load();
    } catch { toast('Failed to update SIP', 'error'); }
    finally { setSubmitting(false); }
  };

  const openRecordSIP = (sip: SIP) => { setShowRecordSIP(sip.id); setRecordForm({ date: '', amount: sip.amount, status: 'success' }); };

  const openEditSIP = (sip: SIP) => { setShowEditSIP(sip); setEditSIPForm({ amount: sip.amount, sip_date: sip.sip_date, end_date: sip.end_date, notes: sip.notes }); };

  const handleToggleSIP = async (sip: SIP) => {
    const newStatus = sip.status === 'active' ? 'paused' : 'active';
    try { await updateSIP(sip.id, { status: newStatus }); toast(`SIP ${newStatus}`); load(); }
    catch { toast('Failed to update SIP', 'error'); }
  };

  const handleDeleteSIP = async (id: string) => {
    if (!await confirm({ message: 'Delete this SIP?', danger: true, confirmLabel: 'Delete' })) return;
    try { await deleteSIP(id); toast('SIP deleted'); load(); }
    catch { toast('Failed to delete SIP', 'error'); }
  };

  // Pending installments created from each SIP's schedule
  const handleCheckDue = async () => {
    setCheckingDue(true);
    try {
      const { data } = await syncDueSIPInstallments();
      toast(data.created > 0 ? `${data.created} installment${data.created === 1 ? '' : 's'} to confirm` : 'No new installments due');
      if (data.errors?.length) toast(`Couldn't price some installments: ${data.errors.join('; ')}`, 'error');
      load();
    } catch (err) { toast(apiErrorMessage(err, 'Failed to check for due installments'), 'error'); }
    finally { setCheckingDue(false); }
  };

  const resolveInstallment = async (sip: SIP, inst: SIPInstallment, data: ResolveSIPInstallmentRequest, done: string) => {
    try { await resolveSIPInstallment(sip.id, inst.installment_id, data); toast(done); load(); return true; }
    catch (err) { toast(apiErrorMessage(err, 'Failed to update installment'), 'error'); return false; }
  };

  const openConfirmInstallment = (sip: SIP, inst: SIPInstallment) => {
    setConfirmTarget({ sip, inst });
    setConfirmForm({ action: 'confirm', date: toInputDate(inst.date), amount: inst.amount, nav: inst.nav, units: inst.units });
  };

  const handleConfirmInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmTarget) return;
    setSubmitting(true);
    if (await resolveInstallment(confirmTarget.sip, confirmTarget.inst, confirmForm, 'Installment confirmed')) setConfirmTarget(null);
    setSubmitting(false);
  };

  const handleUndoInstallment = async (sip: SIP, inst: SIPInstallment) => {
    const message = inst.status === 'success'
      ? 'Return this installment to pending? Its transaction will be removed from the fund.'
      : 'Return this installment to pending?';
    if (!await confirm({ message, confirmLabel: 'Undo' })) return;
    await resolveInstallment(sip, inst, { action: 'revert' }, 'Installment returned to pending');
  };

  const handleConfirmAll = async (sip: SIP) => {
    const n = sip.pending_installments;
    if (!await confirm({ message: `Confirm ${n} pending installment${n === 1 ? '' : 's'} of ${sip.fund_name} as shown? They will be added to the fund.`, confirmLabel: 'Confirm all' })) return;
    try { await confirmAllSIPInstallments(sip.id); toast(`${n} installment${n === 1 ? '' : 's'} confirmed`); load(); }
    catch (err) { toast(apiErrorMessage(err, 'Failed to confirm installments'), 'error'); }
  };

  const filtered = (filter === 'elss' ? funds.filter(f => f.is_elss) : funds)
    .filter(f => !search || f.fund_name.toLowerCase().includes(search.toLowerCase()) || f.amc?.toLowerCase().includes(search.toLowerCase()) || f.folio_number?.toLowerCase().includes(search.toLowerCase()));
  const { sorted, sortCol, sortDir, onSort } = useSort(filtered, FUND_SORT);
  const elssCount = funds.filter(f => f.is_elss).length;

  if (loading) return <PageSkeleton label="Loading mutual funds" />;

  const totalInvested = filtered.reduce((s, f) => s + f.total_invested, 0);
  const totalCurrent = filtered.reduce((s, f) => s + f.current_value, 0);
  const totalGain = totalCurrent - totalInvested;
  const totalGainPct = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0;
  const xirrBase = filtered.filter(f => f.total_invested > 0);
  const xirrWeight = xirrBase.reduce((s, f) => s + f.total_invested, 0);
  const avgXirr = xirrWeight > 0 ? xirrBase.reduce((s, f) => s + f.xirr * f.total_invested, 0) / xirrWeight : 0;
  const sortProps = { sortCol, sortDir, onSort };
  const totals = { totalInvested, totalCurrent, totalGain, totalGainPct, avgXirr };

  return (
    <div>
      <div className="page-header">
        <h1>Mutual Funds</h1>
        {!isViewOnly && (
          <div className="header-actions">
            {tab === 'funds' ? (
              <>
                <button className="btn btn-outline" disabled={refreshingNAV} onClick={handleRefresh} title="Fetch the latest NAVs from mfapi.in">
                  <RefreshCw size={15} className={refreshingNAV ? 'spin' : undefined} aria-hidden="true" />{refreshingNAV ? 'Refreshing…' : 'Refresh NAV'}
                </button>
                <button className="btn btn-outline" onClick={() => casImport.setShowImport(true)}><Upload size={15} aria-hidden="true" />Import CAS</button>
                <button className="btn btn-primary" onClick={() => setShowAdd(true)}><Plus size={16} aria-hidden="true" />Add fund</button>
              </>
            ) : (
              <>
                {sips.length > 0 && (
                  <button className="btn btn-outline" disabled={checkingDue} onClick={handleCheckDue} title="Create pending installments, at each date's NAV, for SIP dates that haven't been recorded">
                    <CalendarCheck size={15} aria-hidden="true" />{checkingDue ? 'Checking…' : 'Check for due installments'}
                  </button>
                )}
                <button className="btn btn-outline" onClick={() => sipImport.setShowSIPImport(true)}><Upload size={15} aria-hidden="true" />Import from CAS</button>
                <button className="btn btn-primary" onClick={() => setShowAddSIP(true)}><Plus size={16} aria-hidden="true" />Add SIP</button>
              </>
            )}
          </div>
        )}
      </div>

      {loadError ? <LoadError message={loadError} onRetry={retry} /> : (<>
      <Tabs
        ariaLabel="Mutual fund views"
        value={tab}
        onChange={setTab}
        tabs={[{ value: 'funds', label: 'Funds', count: funds.length }, { value: 'sips', label: 'SIPs', count: sips.length }]}
      />

      {tab === 'funds' && (<>
      {funds.length > 0 && <FundSummaryCards {...totals} />}

      {funds.length === 0 ? (
        <div className="empty-state">
          <h3>No mutual funds yet</h3>
          <p>Add your first fund by hand, or import all your folios at once from a CAS statement.</p>
          {!isViewOnly && (
            <div className="header-actions justify-center">
              <button className="btn btn-outline" onClick={() => casImport.setShowImport(true)}><Upload size={15} aria-hidden="true" />Import CAS</button>
              <button className="btn btn-primary" onClick={() => setShowAdd(true)}><Plus size={16} aria-hidden="true" />Add fund</button>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="toolbar">
            <div className="search-bar">
              <input type="search" placeholder="Search by fund, AMC or folio" aria-label="Search funds" value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            {elssCount > 0 && (
              <FilterChips
                ariaLabel="Filter funds"
                value={filter}
                onChange={setFilter}
                options={[{ value: 'all', label: 'All funds', count: funds.length }, { value: 'elss', label: 'ELSS (tax saver)', count: elssCount }]}
              />
            )}
          </div>

          {filtered.length === 0 ? (
            <div className="empty-state">
              <h3>No funds match</h3>
              <p>Nothing matches your search or filter.</p>
              <button className="btn btn-outline" onClick={() => { setSearch(''); setFilter('all'); }}>Clear filters</button>
            </div>
          ) : (
            <FundsTable
              sorted={sorted}
              sortProps={sortProps}
              expandedFund={expandedFund}
              setExpandedFund={setExpandedFund}
              isViewOnly={isViewOnly}
              {...totals}
              onAddTx={setShowTx}
              onEdit={openEdit}
              onDelete={handleDelete}
              onDeleteTxn={handleDeleteTxn}
            />
          )}
          <p className="table-note">NAV data via mfapi.in · may be delayed by 1 business day</p>
        </>
      )}
      </>)}

      {tab === 'sips' && (
        <>
          {sips.length === 0 ? (
            <div className="empty-state">
              <h3>No SIPs set up</h3>
              <p>Add a Systematic Investment Plan to track your monthly investments and installments.</p>
              {!isViewOnly && <button className="btn btn-primary" onClick={() => setShowAddSIP(true)}><Plus size={16} aria-hidden="true" />Add SIP</button>}
            </div>
          ) : (
            <>
              <SipSummaryCards sips={sips} />

              <SipsTable
                sips={sips}
                expandedSIP={expandedSIP}
                setExpandedSIP={setExpandedSIP}
                isViewOnly={isViewOnly}
                onRecord={openRecordSIP}
                onConfirmAll={handleConfirmAll}
                onEdit={openEditSIP}
                onToggle={handleToggleSIP}
                onDelete={handleDeleteSIP}
                onConfirm={(sip, inst) => resolveInstallment(sip, inst, { action: 'confirm' }, 'Installment confirmed')}
                onEditConfirm={openConfirmInstallment}
                onSkip={(sip, inst) => resolveInstallment(sip, inst, { action: 'skip' }, 'Installment skipped')}
                onUndo={handleUndoInstallment}
              />
            </>
          )}
        </>
      )}
      </>)}

      {/* Confirm pending SIP installment with edits */}
      {confirmTarget && (
        <ConfirmInstallmentModal fundName={confirmTarget.sip.fund_name} form={confirmForm} setForm={setConfirmForm} submitting={submitting} onSubmit={handleConfirmInstallment} onClose={() => setConfirmTarget(null)} />
      )}

      {/* Add SIP Modal */}
      {showAddSIP && (
        <AddSIPModal funds={funds} form={sipForm} setForm={setSipForm} submitting={submitting} onSubmit={handleAddSIP} onClose={() => setShowAddSIP(false)} />
      )}

      {/* Record SIP Installment Modal */}
      {showRecordSIP && (
        <RecordInstallmentModal form={recordForm} setForm={setRecordForm} submitting={submitting} onSubmit={handleRecordSIP} onClose={() => setShowRecordSIP(null)} />
      )}

      {/* SIP CAS Import Modal */}
      {sipImport.showSIPImport && (
        <SipImportModal
          sipImportStep={sipImport.sipImportStep}
          sipImportFile={sipImport.sipImportFile}
          sipImportPassword={sipImport.sipImportPassword}
          sipImportMessage={sipImport.sipImportMessage}
          sipImportLoading={sipImport.sipImportLoading}
          parsedSIPs={sipImport.parsedSIPs}
          onFileChange={sipImport.setSipImportFile}
          onPasswordChange={sipImport.setSipImportPassword}
          onParse={sipImport.handleParseSIPCAS}
          onImport={sipImport.handleImportSIPs}
          onBack={sipImport.backToUpload}
          onClose={sipImport.closeSIPImport}
        />
      )}

      {/* Edit SIP Modal */}
      {showEditSIP && (
        <EditSIPModal sip={showEditSIP} form={editSIPForm} setForm={setEditSIPForm} submitting={submitting} onSubmit={handleEditSIP} onClose={() => setShowEditSIP(null)} />
      )}

      {/* Add Fund Modal */}
      {showAdd && (
        <AddFundModal form={form} setForm={setForm} submitting={submitting} onSubmit={handleAdd} onClose={() => setShowAdd(false)} />
      )}

      {/* Edit Fund Modal */}
      {showEdit && (
        <EditFundModal form={editForm} setForm={setEditForm} submitting={submitting} onSubmit={handleEdit} onClose={() => setShowEdit(null)} />
      )}

      {/* Add Transaction Modal */}
      {showTx && (
        <AddTransactionModal form={txForm} setForm={setTxForm} submitting={submitting} onSubmit={handleAddTx} onClose={() => setShowTx(null)} />
      )}

      {/* Import CAS Modal */}
      {casImport.showImport && (
        <CasImportModal
          importStep={casImport.importStep}
          importFile={casImport.importFile}
          importPassword={casImport.importPassword}
          importMessage={casImport.importMessage}
          importLoading={casImport.importLoading}
          parsedFunds={casImport.parsedFunds}
          onFileChange={casImport.setImportFile}
          onPasswordChange={casImport.setImportPassword}
          onParse={casImport.handleParsePDF}
          onImport={casImport.handleImport}
          onBack={casImport.backToUpload}
          onClose={casImport.closeImport}
        />
      )}
    </div>
  );
}
