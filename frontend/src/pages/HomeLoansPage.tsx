import { useEffect, useState } from 'react';
import {
  getHomeLoans, createHomeLoan, deleteHomeLoan, updateHomeLoan, recordEMI, updateEMI, deleteEMI, addPrepayment, updatePrepayment, deletePrepayment,
  changeRate, updateRateChange, deleteRateChange, getAmortization, addDisbursement, updateDisbursement, deleteDisbursement, markConstructionComplete, recalculateLoan,
} from '../api/homeLoans';
import type {
  HomeLoan, CreateHomeLoanRequest, UpdateHomeLoanRequest, HomeLoanEMIRequest, AddPrepaymentRequest, ChangeRateRequest, AmortizationEntry, AddDisbursementRequest,
  DisbursementEntry, ImportStatementSummary,
} from '../types';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../components/ConfirmDialog';
import { Plus } from 'lucide-react';
import { LoadError, PageSkeleton } from '../components/ui';
import { apiErrorMessage } from '../utils/errors';
import { formatCurrency, formatDate, toInputDate } from '../utils/format';
import HomeLoanSummaryCards from '../components/homeLoans/HomeLoanSummaryCards';
import HomeLoanCard from '../components/homeLoans/HomeLoanCard';
import type { LoanHistoryActions } from '../components/homeLoans/LoanHistory';
import StatementImportModal from '../components/homeLoans/StatementImportModal';
import { AddHomeLoanModal, EditHomeLoanModal } from '../components/homeLoans/LoanFormModals';
import { DisbursementModal, MarkCompleteModal, PrepaymentModal, RateChangeModal, RecordEMIModal } from '../components/homeLoans/LoanActionModals';
import { emptyDisbForm, emptyEmiForm, emptyLoanForm, emptyPrepayForm, emptyRateForm, filterHomeLoans } from '../components/homeLoans/homeLoanUtils';

function importSummaryText(s: ImportStatementSummary): string {
  const parts = [
    [s.emis_added, 'EMI added', 'EMIs added'], [s.emis_updated, 'EMI updated', 'EMIs updated'],
    [s.pre_emis_applied, 'pre-EMI applied', 'pre-EMIs applied'], [s.disbursements_updated, 'tranche corrected', 'tranches corrected'],
    [s.disbursements_added, 'tranche added', 'tranches added'], [s.prepayments_added, 'prepayment added', 'prepayments added'],
    [s.deleted, 'entry deleted', 'entries deleted'],
  ].filter(([n]) => Number(n) > 0).map(([n, one, many]) => `${n} ${Number(n) === 1 ? one : many}`);
  return parts.length ? `Statement imported: ${parts.join(', ')}` : 'Statement already up to date';
}

export default function HomeLoansPage() {
  const { isViewOnly, viewAsUserId } = useAuth();
  const [loans, setLoans] = useState<HomeLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [showEdit, setShowEdit] = useState<HomeLoan | null>(null);
  const [showEMI, setShowEMI] = useState<string | null>(null);
  const [showPrepay, setShowPrepay] = useState<string | null>(null);
  const [showRate, setShowRate] = useState<string | null>(null);
  const [expandedLoan, setExpandedLoan] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [amortization, setAmortization] = useState<AmortizationEntry[] | null>(null);
  const [showAmort, setShowAmort] = useState<string | null>(null);
  const [showDisb, setShowDisb] = useState<string | null>(null);
  const [showMarkComplete, setShowMarkComplete] = useState<string | null>(null);
  const [importLoan, setImportLoan] = useState<HomeLoan | null>(null);
  // Set when a modal edits an existing entry instead of adding one.
  const [editingEmiId, setEditingEmiId] = useState<string | null>(null);
  const [editingPrepayId, setEditingPrepayId] = useState<string | null>(null);
  const [editingRateId, setEditingRateId] = useState<string | null>(null);
  const [editingDisbId, setEditingDisbId] = useState<string | null>(null);
  const { toast } = useToast();
  const { confirm } = useConfirm();

  const [form, setForm] = useState<CreateHomeLoanRequest>(emptyLoanForm());
  const [editForm, setEditForm] = useState<UpdateHomeLoanRequest>({});
  const [emiForm, setEmiForm] = useState<HomeLoanEMIRequest>(emptyEmiForm());
  const [prepayForm, setPrepayForm] = useState<AddPrepaymentRequest>(emptyPrepayForm());
  const [rateForm, setRateForm] = useState<ChangeRateRequest>(emptyRateForm());
  const [disbForm, setDisbForm] = useState<AddDisbursementRequest>(emptyDisbForm());

  const load = () => {
    getHomeLoans()
      .then(r => { setLoans(r.data || []); setLoadError(''); })
      .catch(err => setLoadError(apiErrorMessage(err, 'Failed to load home loans')))
      .finally(() => setLoading(false));
  };

  const retryLoad = () => { setLoadError(''); setLoading(true); load(); };

  const refreshAmortization = (id: string) => {
    if (showAmort !== id) return;
    // Best-effort: keep the current schedule if the refresh fails.
    getAmortization(id).then(r => setAmortization(r.data)).catch(() => {});
  };

  useEffect(() => { load(); }, [viewAsUserId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createHomeLoan(form);
      setShowAdd(false);
      setForm(emptyLoanForm());
      toast('Home loan added');
      load();
    } catch { toast('Failed to add home loan', 'error'); }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEdit) return;
    try { await updateHomeLoan(showEdit.id, editForm); setShowEdit(null); toast('Home loan updated'); load(); }
    catch { toast('Failed to update home loan', 'error'); }
  };

  const openEdit = (l: HomeLoan) => {
    setEditForm({ bank_name: l.bank_name, loan_account_number: l.loan_account_number, property_address: l.property_address, loan_purpose: l.loan_purpose, co_borrower: l.co_borrower, notes: l.notes });
    setShowEdit(l);
  };

  const handleDelete = async (id: string) => {
    if (!await confirm({ message: 'Delete this home loan?', danger: true, confirmLabel: 'Delete' })) return;
    try { await deleteHomeLoan(id); toast('Home loan deleted'); load(); }
    catch { toast('Failed to delete home loan', 'error'); }
  };

  // Runs a change, then refreshes the page; returns false (after a toast) if the API rejects it.
  const applyChange = async (loanId: string, action: () => Promise<unknown>, success: string, failure: string) => {
    try { await action(); toast(success); load(); refreshAmortization(loanId); return true; }
    catch (err) { toast(apiErrorMessage(err, failure), 'error'); return false; }
  };

  const closeEMI = () => { setShowEMI(null); setEditingEmiId(null); setEmiForm(emptyEmiForm()); };
  const handleRecordEMI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEMI) return;
    const payload = { ...emiForm, amount: emiForm.amount || undefined };
    const ok = editingEmiId
      ? await applyChange(showEMI, () => updateEMI(showEMI, editingEmiId, payload), 'EMI updated', 'Failed to update EMI')
      : await applyChange(showEMI, () => recordEMI(showEMI, payload), 'EMI recorded', 'Failed to record EMI');
    if (ok) closeEMI();
  };

  const closePrepay = () => { setShowPrepay(null); setEditingPrepayId(null); setPrepayForm(emptyPrepayForm()); };
  const handlePrepay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showPrepay) return;
    const ok = editingPrepayId
      ? await applyChange(showPrepay, () => updatePrepayment(showPrepay, editingPrepayId, prepayForm), 'Prepayment updated', 'Failed to update prepayment')
      : await applyChange(showPrepay, () => addPrepayment(showPrepay, prepayForm), 'Prepayment added', 'Failed to add prepayment');
    if (ok) closePrepay();
  };

  const closeRate = () => { setShowRate(null); setEditingRateId(null); setRateForm(emptyRateForm()); };
  const handleRateChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showRate) return;
    const ok = editingRateId
      ? await applyChange(showRate, () => updateRateChange(showRate, editingRateId, rateForm), 'Rate change updated', 'Failed to update rate change')
      : await applyChange(showRate, () => changeRate(showRate, rateForm), 'Rate updated', 'Failed to update rate');
    if (ok) closeRate();
  };

  const handleShowAmort = async (id: string) => {
    if (showAmort === id) { setShowAmort(null); setAmortization(null); return; }
    try { const res = await getAmortization(id); setAmortization(res.data); setShowAmort(id); }
    catch { toast('Failed to load amortization', 'error'); }
  };

  const closeDisb = () => { setShowDisb(null); setEditingDisbId(null); setDisbForm(emptyDisbForm()); };
  const handleAddDisbursement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showDisb) return;
    const payload = { ...disbForm, pre_emi_amount: disbForm.pre_emi_amount || undefined };
    const ok = editingDisbId
      ? await applyChange(showDisb, () => updateDisbursement(showDisb, editingDisbId, payload), 'Disbursement updated', 'Failed to update disbursement')
      : await applyChange(showDisb, () => addDisbursement(showDisb, payload), 'Disbursement added', 'Failed to add disbursement');
    if (ok) closeDisb();
  };

  const openEditDisbursement = (l: HomeLoan, d: DisbursementEntry) => {
    setDisbForm({ date: toInputDate(d.date), amount: d.amount, pre_emi_amount: d.pre_emi_override || undefined, notes: d.notes });
    setEditingDisbId(d.disbursement_id);
    setShowDisb(l.id);
  };

  const handleDeleteDisbursement = async (l: HomeLoan, d: DisbursementEntry) => {
    if (!await confirm({ message: `Delete tranche T${d.tranche} (${formatCurrency(d.amount)} on ${formatDate(d.date)})? EMIs and pre-EMIs will be recalculated.`, danger: true, confirmLabel: 'Delete' })) return;
    await applyChange(l.id, () => deleteDisbursement(l.id, d.disbursement_id), 'Disbursement deleted', 'Failed to delete disbursement');
  };

  const historyActions: LoanHistoryActions = {
    onEditEMI: (l, emi) => {
      setEmiForm({ month: emi.month, paid_date: toInputDate(emi.paid_date || emi.due_date), amount: emi.amount_override || undefined });
      setEditingEmiId(emi.emi_id);
      setShowEMI(l.id);
    },
    onDeleteEMI: async (l, emi) => {
      if (!await confirm({ message: `Delete the ${emi.month} EMI (${formatCurrency(emi.emi_amount)})? Later EMIs will be recalculated.`, danger: true, confirmLabel: 'Delete' })) return;
      await applyChange(l.id, () => deleteEMI(l.id, emi.emi_id), 'EMI deleted', 'Failed to delete EMI');
    },
    onEditPrepayment: (l, p) => {
      setPrepayForm({ date: toInputDate(p.date), amount: p.amount, type: p.type, notes: p.notes });
      setEditingPrepayId(p.prepayment_id);
      setShowPrepay(l.id);
    },
    onDeletePrepayment: async (l, p) => {
      if (!await confirm({ message: `Delete the ${formatCurrency(p.amount)} prepayment on ${formatDate(p.date)}?`, danger: true, confirmLabel: 'Delete' })) return;
      await applyChange(l.id, () => deletePrepayment(l.id, p.prepayment_id), 'Prepayment deleted', 'Failed to delete prepayment');
    },
    onEditRateChange: (l, r) => {
      if (!r.rate_change_id) return;
      setRateForm({ effective_date: toInputDate(r.effective_date), new_rate: r.new_rate });
      setEditingRateId(r.rate_change_id);
      setShowRate(l.id);
    },
    onDeleteRateChange: async (l, r) => {
      if (!r.rate_change_id) return;
      const rateChangeId = r.rate_change_id;
      if (!await confirm({ message: `Delete the change to ${r.new_rate}% on ${formatDate(r.effective_date)}?`, danger: true, confirmLabel: 'Delete' })) return;
      await applyChange(l.id, () => deleteRateChange(l.id, rateChangeId), 'Rate change deleted', 'Failed to delete rate change');
    },
  };

  const handleImported = (loanId: string, summary: ImportStatementSummary) => {
    setImportLoan(null);
    toast(importSummaryText(summary));
    load();
    refreshAmortization(loanId);
  };

  const handleMarkComplete = async () => {
    if (!showMarkComplete) return;
    try { await markConstructionComplete(showMarkComplete); setShowMarkComplete(null); toast('Marked construction complete'); load(); refreshAmortization(showMarkComplete); }
    catch { toast('Failed to mark complete', 'error'); }
  };

  const handleRecalculate = async (id: string) => {
    if (!await confirm({ message: 'Recalculate all EMIs and pre-EMIs using the correct interest rate at each point in time? This replays all transactions chronologically.', danger: false, confirmLabel: 'Confirm' })) return;
    try { await recalculateLoan(id); toast('Loan recalculated'); load(); refreshAmortization(id); }
    catch { toast('Failed to recalculate', 'error'); }
  };

  if (loading) return <PageSkeleton label="Loading" />;

  return (
    <div>
      <div className="page-header">
        <h1>Home Loans</h1>
        {!isViewOnly && <button className="btn btn-primary" onClick={() => setShowAdd(true)}><Plus size={16} aria-hidden="true" />Add Loan</button>}
      </div>

      {/* Summary cards */}
      {!loadError && <HomeLoanSummaryCards loans={loans} />}

      {loadError ? (
        <LoadError message={loadError} onRetry={retryLoad} />
      ) : loans.length === 0 ? (
        <div className="empty-state">
          <h3>No home loans yet</h3>
          <p>Add your first home loan to start tracking.</p>
          {!isViewOnly && <button className="btn btn-primary" onClick={() => setShowAdd(true)}><Plus size={16} aria-hidden="true" />Add Loan</button>}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex gap-3 items-center">
            <div className="search-bar flex-1 mb-0">
              <input type="search" placeholder="Search by bank name..." value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <div className="flex gap-1">
              {['all', 'active', 'closed'].map(s => (
                <button key={s} className={`chip${statusFilter === s ? ' active' : ''}`} aria-pressed={statusFilter === s} onClick={() => setStatusFilter(s)}>{s.charAt(0).toUpperCase() + s.slice(1)}</button>
              ))}
            </div>
          </div>
          {filterHomeLoans(loans, search, statusFilter).map(l => (
            <HomeLoanCard
              key={l.id}
              loan={l}
              isViewOnly={isViewOnly}
              isHistoryOpen={expandedLoan === l.id}
              isAmortOpen={showAmort === l.id}
              amortization={amortization}
              onRecordEMI={setShowEMI}
              onAddDisbursement={setShowDisb}
              onMarkComplete={setShowMarkComplete}
              onPrepay={setShowPrepay}
              onChangeRate={setShowRate}
              onToggleAmortization={handleShowAmort}
              onToggleHistory={() => setExpandedLoan(expandedLoan === l.id ? null : l.id)}
              onEdit={openEdit}
              onRecalculate={handleRecalculate}
              onImportStatement={setImportLoan}
              onEditDisbursement={openEditDisbursement}
              onDeleteDisbursement={handleDeleteDisbursement}
              historyActions={historyActions}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {/* Add Loan Modal */}
      {showAdd && <AddHomeLoanModal form={form} setForm={setForm} onSubmit={handleAdd} onClose={() => setShowAdd(false)} />}

      {/* Edit Loan Modal */}
      {showEdit && <EditHomeLoanModal form={editForm} setForm={setEditForm} onSubmit={handleEdit} onClose={() => setShowEdit(null)} />}

      {/* Record / Edit EMI Modal */}
      {showEMI && <RecordEMIModal form={emiForm} setForm={setEmiForm} onSubmit={handleRecordEMI} onClose={closeEMI} editing={!!editingEmiId} />}

      {/* Prepayment Modal */}
      {showPrepay && <PrepaymentModal form={prepayForm} setForm={setPrepayForm} onSubmit={handlePrepay} onClose={closePrepay} editing={!!editingPrepayId} />}

      {/* Rate Change Modal */}
      {showRate && <RateChangeModal form={rateForm} setForm={setRateForm} onSubmit={handleRateChange} onClose={closeRate} editing={!!editingRateId} />}

      {/* Add / Edit Disbursement Modal */}
      {showDisb && <DisbursementModal form={disbForm} setForm={setDisbForm} onSubmit={handleAddDisbursement} onClose={closeDisb} editing={!!editingDisbId} />}

      {/* Mark Construction Complete Modal */}
      {showMarkComplete && <MarkCompleteModal onConfirm={handleMarkComplete} onClose={() => setShowMarkComplete(null)} />}

      {/* Import Loan Statement Modal */}
      {importLoan && <StatementImportModal loan={importLoan} onClose={() => setImportLoan(null)} onImported={summary => handleImported(importLoan.id, summary)} />}
    </div>
  );
}
