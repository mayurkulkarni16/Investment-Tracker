import { useEffect, useState } from 'react';
import {
  getAlternateInvestments, deleteAlternateInvestment,
  updateAltPayout, markDueAltPayoutsReceived, updateAltBuyback,
} from '../api/alternateInvestments';
import type { AlternateInvestment, AltPayout, AltAssetType } from '../types';
import { toInputDate } from '../utils/format';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import { useConfirm } from '../components/ConfirmDialog';
import { apiErrorMessage } from '../utils/errors';
import { Plus } from 'lucide-react';
import { PageSkeleton, LoadError } from '../components/ui';
import { ASSET_TYPES, ASSET_TYPE_KEYS, unitsLabel } from '../components/alternateInvestments/assetTypes';
import { payoutCurrency, todayInput, type ReceiptDraft } from '../components/alternateInvestments/payouts';
import { useInvestmentForm } from '../components/alternateInvestments/useInvestmentForm';
import PortfolioSummary from '../components/alternateInvestments/PortfolioSummary';
import InvestmentCard from '../components/alternateInvestments/InvestmentCard';
import InvestmentFormModal from '../components/alternateInvestments/InvestmentFormModal';
import ReceiptModal from '../components/alternateInvestments/ReceiptModal';

export default function AlternateInvestmentsPage() {
  const { isViewOnly, viewAsUserId } = useAuth();
  const { toast } = useToast();
  const { confirm } = useConfirm();
  const [items, setItems] = useState<AlternateInvestment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [typeFilter, setTypeFilter] = useState<AltAssetType | 'all'>('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptDraft | null>(null);
  const today = todayInput();

  const load = () => {
    getAlternateInvestments()
      .then(r => { setItems(r.data || []); setLoadError(''); })
      .catch(err => setLoadError(apiErrorMessage(err, 'Failed to load alternate investments')))
      .finally(() => setLoading(false));
  };

  const retry = () => { setLoadError(''); setLoading(true); load(); };

  const {
    editing, setEditing, form, setForm, idText, setIdText, presetNote, presetIndex, priceInclGst,
    openAdd, openEdit, openDuplicate, changeAssetType, applyPreset, changePriceInclGst, changeGstPercent, setOpenEnded, handleSubmit,
  } = useInvestmentForm(typeFilter, load);

  useEffect(() => { load(); }, [viewAsUserId]);

  const replaceItem = (updated: AlternateInvestment) => setItems(prev => prev.map(i => (i.id === updated.id ? updated : i)));

  const handleDelete = async (v: AlternateInvestment) => {
    if (!await confirm({ message: `Delete ${v.provider} (${unitsLabel(v.asset_type || 'vehicle', v.units)}) and its payout history?`, danger: true, confirmLabel: 'Delete' })) return;
    try { await deleteAlternateInvestment(v.id); toast('Deleted'); load(); }
    catch { toast('Failed to delete', 'error'); }
  };

  const openReceipt = (investment: AlternateInvestment, payout: AltPayout | null) => {
    const scheduled = payout ? toInputDate(payout.scheduled_date) : toInputDate(investment.agreement_end_date);
    setReceipt({
      investment, payout,
      date: scheduled <= today ? scheduled : today,
      amount: payout ? payout.amount : investment.buyback_amount,
    });
  };

  const saveReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receipt) return;
    const body = { status: 'received' as const, received_date: receipt.date, amount: receipt.amount };
    try {
      const res = receipt.payout
        ? await updateAltPayout(receipt.investment.id, receipt.payout.payout_id, body)
        : await updateAltBuyback(receipt.investment.id, body);
      replaceItem(res.data);
      setReceipt(null);
      toast(receipt.payout ? 'Payout marked received' : 'Buyback marked received');
    } catch { toast('Failed to save receipt', 'error'); }
  };

  const undoReceipt = async (investment: AlternateInvestment, payout: AltPayout | null) => {
    try {
      const res = payout
        ? await updateAltPayout(investment.id, payout.payout_id, { status: 'pending' })
        : await updateAltBuyback(investment.id, { status: 'pending' });
      replaceItem(res.data);
      toast('Marked as not received');
    } catch { toast('Failed to update', 'error'); }
  };

  const markAllDue = async (investment: AlternateInvestment) => {
    const due = investment.payouts.filter(p => p.status === 'pending' && toInputDate(p.scheduled_date) <= today);
    if (due.length === 0) { toast('No due payouts to mark'); return; }
    const total = due.reduce((s, p) => s + p.amount, 0);
    if (!await confirm({ message: `Confirm you received all ${due.length} due payout(s) totalling ${payoutCurrency.format(total)} in full, on their scheduled dates?`, confirmLabel: 'Mark received' })) return;
    try {
      const res = await markDueAltPayoutsReceived(investment.id);
      replaceItem(res.data);
      toast(`${due.length} payout(s) marked received`);
    } catch { toast('Failed to update', 'error'); }
  };

  if (loading) return <PageSkeleton label="Loading" />;

  const presentTypes = ASSET_TYPE_KEYS.filter(t => items.some(i => (i.asset_type || 'vehicle') === t));
  const shown = typeFilter === 'all' ? items : items.filter(i => (i.asset_type || 'vehicle') === typeFilter);

  return (
    <div>
      <div className="page-header">
        <h1>Alternate Investments</h1>
        {!isViewOnly && <button className="btn btn-primary" onClick={openAdd}><Plus size={16} aria-hidden="true" />Add Investment</button>}
      </div>

      {loadError ? <LoadError message={loadError} onRetry={retry} /> : (
        <>
          {presentTypes.length > 1 && (
            <div className="flex gap-2 mb-4" role="group" aria-label="Filter by asset type">
              {(['all', ...presentTypes] as const).map(t => (
                <button key={t} className={`btn btn-sm ${typeFilter === t ? 'btn-primary' : 'btn-outline'}`} aria-pressed={typeFilter === t} onClick={() => setTypeFilter(t)}>
                  {t === 'all' ? 'All' : ASSET_TYPES[t].label}
                </button>
              ))}
            </div>
          )}

          <PortfolioSummary shown={shown} />

          {items.length === 0 ? (
            <div className="empty-state">
              <h3>No alternate investments yet</h3>
              <p>Track operator-managed schemes such as EV fleet leasing or cow ownership: monthly payouts, overdue payments, buyback and actual returns.</p>
              {!isViewOnly && <button className="btn btn-primary" onClick={openAdd}><Plus size={16} aria-hidden="true" />Add Investment</button>}
            </div>
          ) : shown.map(v => (
            <InvestmentCard
              key={v.id}
              investment={v}
              today={today}
              isViewOnly={isViewOnly}
              expanded={expanded === v.id}
              onToggleExpanded={() => setExpanded(expanded === v.id ? null : v.id)}
              onEdit={openEdit}
              onDuplicate={openDuplicate}
              onDelete={handleDelete}
              onMarkAllDue={markAllDue}
              onOpenReceipt={openReceipt}
              onUndoReceipt={undoReceipt}
            />
          ))}
        </>
      )}

      {editing && (
        <InvestmentFormModal
          editing={editing}
          form={form}
          idText={idText}
          presetNote={presetNote}
          presetIndex={presetIndex}
          priceInclGst={priceInclGst}
          onFormChange={setForm}
          onIdTextChange={setIdText}
          onAssetTypeChange={changeAssetType}
          onPresetChange={applyPreset}
          onPriceInclGstChange={changePriceInclGst}
          onGstPercentChange={changeGstPercent}
          onOpenEndedChange={setOpenEnded}
          onSubmit={handleSubmit}
          onClose={() => setEditing(null)}
        />
      )}

      {receipt && (
        <ReceiptModal
          receipt={receipt}
          today={today}
          onChange={setReceipt}
          onSubmit={saveReceipt}
          onClose={() => setReceipt(null)}
        />
      )}
    </div>
  );
}