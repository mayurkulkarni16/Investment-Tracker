import type { RegimeResult } from '../../api/tax';
import { formatCurrency } from '../../utils/format';

export default function BreakdownTable({ old, nw, chosen }: { old: RegimeResult; nw: RegimeResult; chosen: string }) {
  const rows: [string, (r: RegimeResult) => number][] = [
    ['Gross salary / pension', r => r.gross_salary],
    ['Standard deduction', r => -r.standard_deduction],
    ['HRA & LTA exemptions', r => -r.exemptions],
    ['Professional tax', r => -r.professional_tax],
    ['House property', r => r.house_property],
    ['Business / profession', r => r.business_income],
    ['Other sources', r => r.other_sources],
    ['Capital gains at special rates', r => r.special_income],
    ['Gross total income', r => r.gross_total_income],
    ['Chapter VI-A deductions', r => -r.total_deductions],
    ['Total income', r => r.total_income],
    ['Tax at slab rates', r => r.slab_tax],
    ['Tax on capital gains', r => r.special_tax],
    ['87A rebate', r => -r.rebate_87a],
    ['Surcharge', r => r.surcharge],
    ['Health & education cess (4%)', r => r.cess],
    ['Total tax', r => r.total_tax],
  ];
  return (
    <div className="table-container flat mb-3">
      <table>
        <thead>
          <tr><th /><th className="text-right">Old regime{chosen === 'old' ? ' ✓' : ''}</th><th className="text-right">New regime{chosen === 'new' ? ' ✓' : ''}</th></tr>
        </thead>
        <tbody>
          {rows.map(([label, f]) => {
            const a = f(old), b = f(nw);
            if (a === 0 && b === 0 && label !== 'Total tax') return null;
            const bold = label === 'Total tax' || label === 'Total income' || label === 'Gross total income';
            const cell = (v: number) => (v === 0 && label !== 'Total tax' ? '—' : formatCurrency(v));
            return (
              <tr key={label} className={bold ? 'fw-semibold' : undefined}>
                <td>{label}</td>
                <td className="text-right">{cell(a)}</td>
                <td className="text-right">{cell(b)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
