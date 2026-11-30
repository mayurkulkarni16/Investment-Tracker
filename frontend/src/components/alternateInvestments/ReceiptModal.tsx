import type { FormEvent } from 'react';
import { formatCurrency } from '../../utils/format';
import { calendarDateFormat, payoutCurrency, type ReceiptDraft } from './payouts';

interface ReceiptModalProps {
  receipt: ReceiptDraft;
  today: string;
  onChange: (receipt: ReceiptDraft) => void;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
}

// Records a payout or buyback as received.
export default function ReceiptModal({ receipt, today, onChange, onSubmit, onClose }: ReceiptModalProps) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-sm" onClick={e => e.stopPropagation()}>
        <h2>{receipt.payout ? 'Record Payout Received' : 'Record Buyback Received'}</h2>
        <p className="text-muted text-md mb-3">
          {receipt.payout
            ? `Scheduled ${calendarDateFormat.format(new Date(receipt.payout.scheduled_date))} · ${payoutCurrency.format(receipt.payout.amount)}`
            : `Buyback ${formatCurrency(receipt.investment.buyback_amount)}`}
        </p>
        <form onSubmit={onSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label>Date Received</label>
              <input type="date" required max={today} value={receipt.date} onChange={e => onChange({ ...receipt, date: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Amount Received (₹)</label>
              <input type="number" min={0} step="0.01" required value={receipt.amount} onChange={e => onChange({ ...receipt, amount: parseFloat(e.target.value) || 0 })} />
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save</button>
          </div>
        </form>
      </div>
    </div>
  );
}
