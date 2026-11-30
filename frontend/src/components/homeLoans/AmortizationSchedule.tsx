import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Line } from 'recharts';
import type { AmortizationEntry } from '../../types';
import { formatCurrency, formatCompactINR } from '../../utils/format';

export default function AmortizationSchedule({ amortization }: { amortization: AmortizationEntry[] }) {
  return (
    <div className="mt-3">
      <strong className="text-md">Amortization Schedule (Remaining)</strong>
      <div className="mt-3 mb-4">
        <ResponsiveContainer width="100%" height={250}>
          <AreaChart data={amortization}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="month" fontSize={11} />
            <YAxis tickFormatter={(v) => formatCompactINR(Number(v))} fontSize={11} />
            <Tooltip formatter={(v) => formatCurrency(Number(v))} />
            <Legend />
            <Area type="monotone" dataKey="principal_portion" name="Principal" stackId="emi" stroke="#6366f1" fill="#6366f1" fillOpacity={0.25} />
            <Area type="monotone" dataKey="interest_portion" name="Interest" stackId="emi" stroke="#ef4444" fill="#ef4444" fillOpacity={0.2} />
            <Line type="monotone" dataKey="outstanding_after" name="Outstanding" stroke="#f57f17" strokeWidth={2} dot={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div style={{ maxHeight: 300, overflowY: 'auto' }}>
      <table className="text-sm mt-2">
        <thead><tr><th>#</th><th className="num">EMI</th><th className="num">Principal</th><th className="num">Interest</th><th className="num">Outstanding</th></tr></thead>
        <tbody>
          {amortization.map(a => (
            <tr key={a.month}>
              <td>{a.month}</td>
              <td className="num">{formatCurrency(a.emi)}</td>
              <td className="num">{formatCurrency(a.principal_portion)}</td>
              <td className="num">{formatCurrency(a.interest_portion)}</td>
              <td className="num">{formatCurrency(a.outstanding_after)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
