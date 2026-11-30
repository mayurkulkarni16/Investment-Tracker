import type { PreviewPayout } from '../../utils/alternateInvestmentSchedule';
import { formatCurrency } from '../../utils/format';
import { calendarDateFormat, payoutCurrency } from './payouts';

interface InvestmentPreviewProps {
  openEnded: boolean;
  previewInvestment: number;
  previewMonthly: number;
  previewPayoutTotal: number | undefined;
  installmentCount: number | undefined;
  lastPayout: PreviewPayout | undefined;
  previewBuyback: number;
  previewIrr: number | null;
  previewMilkRevenue: number;
}

// Live summary of the terms entered in the add/edit form.
export default function InvestmentPreview({
  openEnded, previewInvestment, previewMonthly, previewPayoutTotal, installmentCount,
  lastPayout, previewBuyback, previewIrr, previewMilkRevenue,
}: InvestmentPreviewProps) {
  return (
    <div className="card p-3 mb-4 text-md">
      <div className="form-row gap-2">
        <div>Total investment: <strong>{formatCurrency(previewInvestment)}</strong></div>
        <div>Monthly payout: <strong>{formatCurrency(previewMonthly)}</strong></div>
        {previewPayoutTotal !== undefined && (
          <div>{openEnded ? 'First year payouts' : `Total payouts (${installmentCount} installments)`}: <strong>{payoutCurrency.format(previewPayoutTotal)}</strong></div>
        )}
        {!openEnded && lastPayout && (
          <div>Final payout / agreement end: <strong>{calendarDateFormat.format(lastPayout.date)} · {payoutCurrency.format(lastPayout.amount)}</strong></div>
        )}
        {!openEnded && <div>Buyback: <strong>{formatCurrency(previewBuyback)}</strong></div>}
        <div>Investment equals <strong>{(previewInvestment / previewMonthly).toFixed(1)} full monthly payouts</strong></div>
        <div>Estimated annual return: <strong>{previewIrr === null ? '-' : `${previewIrr.toFixed(0)}% / year`}</strong></div>
      </div>
      {previewMilkRevenue > 0 && (
        <div className="text-muted mt-2">
          Stated milk sales: {formatCurrency(previewMilkRevenue)}/month. The payout is {(previewMonthly / previewMilkRevenue * 100).toFixed(0)}% of that, before feed, care and labour costs.
        </div>
      )}
      {previewIrr !== null && previewIrr > 25 && (
        <div className="text-danger mt-2">
          This promises about {previewIrr.toFixed(0)}% a year. Fixed returns this high are far above what regulated investments pay, so make sure you've verified the provider.
        </div>
      )}
    </div>
  );
}
