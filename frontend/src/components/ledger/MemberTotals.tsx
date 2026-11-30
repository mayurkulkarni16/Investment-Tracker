import { money, type MemberAmounts } from './ledgerHelpers';

export default function MemberTotals({ memberTotals, memberName }: {
  memberTotals: Map<string, MemberAmounts>;
  memberName: (id: string) => string;
}) {
  return (
    <><h3>Confirmed totals by member</h3>
    <p className="text-muted">For the selected month and account, regardless of the member and status filters. Unassigned records remain separate.</p>
    {memberTotals.size === 0 ? <p>No confirmed income or expenses for this period.</p> :
      <ul className="ledger-member-totals">{[...memberTotals].map(([id, amounts]) => <li key={id || 'unassigned'}>
        <strong>{memberName(id)}</strong><span>Income {money(amounts.income)}</span><span>Expenses less refunds {money(amounts.expense - amounts.refund)}</span><span>Net {money(amounts.income - amounts.expense + amounts.refund)}</span>
      </li>)}</ul>}</>
  );
}
