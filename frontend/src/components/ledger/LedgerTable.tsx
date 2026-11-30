import type { LedgerDraft, LedgerEntry } from '../../api/ledger';
import type { DuplicateMatch } from '../../utils/ledgerMatching.mjs';
import DuplicateWarnings from './DuplicateWarnings';
import { money } from './ledgerHelpers';

interface LedgerTableProps {
  entries: LedgerEntry[];
  duplicatesByID: Record<string, DuplicateMatch[]>;
  isViewOnly: boolean;
  busy: boolean;
  memberName: (id: string) => string;
  accountName: (entry: LedgerDraft) => string;
  onShowEntry: (entry: LedgerEntry) => void;
  onEdit: (entry: LedgerEntry) => void;
}

export default function LedgerTable({ entries, duplicatesByID, isViewOnly, busy, memberName, accountName, onShowEntry, onEdit }: LedgerTableProps) {
  return entries.length === 0 ? <p>No matching records. Pending imports are not included in totals.</p>
    : <div className="table-container"><table className="ledger-table"><thead><tr><th>Date</th><th>Description / member</th><th>Type / status</th><th>Amount</th><th>Account / due</th>{!isViewOnly && <th>Action</th>}</tr></thead>
      <tbody>{entries.map(entry => <tr key={entry.id} id={`ledger-entry-${entry.id}`}>
        <td data-label="Date">{entry.date}</td>
        <td data-label="Transaction"><div>{entry.description}<br /><small>{entry.category} / {entry.source}</small><br /><strong>{entry.status === 'pending' ? 'Suggested member' : 'Member'}: {memberName(entry.profile_id)}</strong>
          <DuplicateWarnings matches={duplicatesByID[entry.id] || []} memberName={memberName} onShow={onShowEntry} /></div></td>
        <td data-label="Type / status"><div>{entry.kind}<br />{entry.status}</div></td>
        <td data-label="Amount">{money(entry.amount_paise)}</td>
        <td data-label="Account"><div>{accountName(entry)}<br />{entry.bank} {entry.account && `XX${entry.account}`}<br />{entry.due_date && `Due ${entry.due_date}`}</div></td>
        {!isViewOnly && <td data-label="Action"><button className="btn btn-outline btn-sm" disabled={busy} onClick={() => onEdit(entry)}>Review / edit</button></td>}
      </tr>)}</tbody></table></div>;
}
