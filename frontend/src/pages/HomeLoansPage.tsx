import { useEffect, useState } from 'react';
import { getHomeLoans, createHomeLoan, deleteHomeLoan, updateHomeLoan, recordEMI, addPrepayment, changeRate, getAmortization, addDisbursement, markConstructionComplete, recalculateLoan } from '../api/homeLoans';
import type { HomeLoan, CreateHomeLoanRequest, UpdateHomeLoanRequest, AddEMIPaymentRequest, AddPrepaymentRequest, ChangeRateRequest, AmortizationEntry, AddDisbursementRequest } from '../types';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../components/ConfirmDialog';
import { Plus } from 'lucide-react';
import { LoadError, PageSkeleton } from '../components/ui';
import { apiErrorMessage } from '../utils/errors';
import HomeLoanSummaryCards from '../components/homeLoans/HomeLoanSummaryCards';
import HomeLoanCard from '../components/homeLoans/HomeLoanCard';
import { AddHomeLoanModal, EditHomeLoanModal } from '../components/homeLoans/LoanFormModals';
import { DisbursementModal, MarkCompleteModal, PrepaymentModal, RateChangeModal, RecordEMIModal } from '../components/homeLoans/LoanActionModals';
import { emptyDisbForm, emptyEmiForm, emptyLoanForm, emptyPrepayForm, emptyRateForm, filterHomeLoans } from '../components/homeLoans/homeLoanUtils';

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
  const { toast } = useToast();
  const { confirm } = useConfirm();

  const [form, setForm] = useState<CreateHomeLoanRequest>(emptyLoanForm());
  const [editForm, setEditForm] = useState<UpdateHomeLoanRequest>({});
  const [emiForm, setEmiForm] = useState<AddEMIPaymentRequest>(emptyEmiForm());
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

  const handleRecordEMI = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEMI) return;
    try { await recordEMI(showEMI, emiForm); setShowEMI(null); setEmiForm(emptyEmiForm()); toast('EMI recorded'); load(); refreshAmortization(showEMI); }
    catch { toast('Failed to record EMI', 'error'); }
  };

  const handlePrepay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showPrepay) return;
    try { await addPrepayment(showPrepay, prepayForm); setShowPrepay(null); setPrepayForm(emptyPrepayForm()); toast('Prepayment added'); load(); refreshAmortization(showPrepay); }
    catch { toast('Failed to add prepayment', 'error'); }
  };

  const handleRateChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showRate) return;
    try { await changeRate(showRate, rateForm); setShowRate(null); setRateForm(emptyRateForm()); toast('Rate updated'); load(); refreshAmortization(showRate); }
    catch { toast('Failed to update rate', 'error'); }
  };

  const handleShowAmort = async (id: string) => {
    if (showAmort === id) { setShowAmort(null); setAmortization(null); return; }
    try { const res = await getAmortization(id); setAmortization(res.data); setShowAmort(id); }
    catch { toast('Failed to load amortization', 'error'); }
  };

  const handleAddDisbursement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showDisb) return;
    try { await addDisbursement(showDisb, disbForm); setShowDisb(null); setDisbForm(emptyDisbForm()); toast('Disbursement added'); load(); refreshAmortization(showDisb); }
    catch { toast('Failed to add disbursement', 'error'); }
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
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {/* Add Loan Modal */}
      {showAdd && <AddHomeLoanModal form={form} setForm={setForm} onSubmit={handleAdd} onClose={() => setShowAdd(false)} />}

      {/* Edit Loan Modal */}
      {showEdit && <EditHomeLoanModal form={editForm} setForm={setEditForm} onSubmit={handleEdit} onClose={() => setShowEdit(null)} />}

      {/* Record EMI Modal */}
      {showEMI && <RecordEMIModal form={emiForm} setForm={setEmiForm} onSubmit={handleRecordEMI} onClose={() => setShowEMI(null)} />}

      {/* Prepayment Modal */}
      {showPrepay && <PrepaymentModal form={prepayForm} setForm={setPrepayForm} onSubmit={handlePrepay} onClose={() => setShowPrepay(null)} />}

      {/* Rate Change Modal */}
      {showRate && <RateChangeModal form={rateForm} setForm={setRateForm} onSubmit={handleRateChange} onClose={() => setShowRate(null)} />}

      {/* Add Disbursement Modal */}
      {showDisb && <DisbursementModal form={disbForm} setForm={setDisbForm} onSubmit={handleAddDisbursement} onClose={() => setShowDisb(null)} />}

      {/* Mark Construction Complete Modal */}
      {showMarkComplete && <MarkCompleteModal onConfirm={handleMarkComplete} onClose={() => setShowMarkComplete(null)} />}
    </div>
  );
}
