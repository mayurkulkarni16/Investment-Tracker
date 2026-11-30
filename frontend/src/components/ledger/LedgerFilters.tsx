import type { LedgerContext, LedgerDraft, LedgerEntry } from '../../api/ledger';
import { accountKey } from '../../utils/ledgerMatching.mjs';
import { accountLabel } from './ledgerHelpers';

interface LedgerFiltersProps {
  month: string;
  setMonth: (month: string) => void;
  status: string;
  setStatus: (status: string) => void;
  memberFilter: string;
  setMemberFilter: (filter: string) => void;
  accountFilter: string;
  setAccountFilter: (filter: string) => void;
  context: LedgerContext;
  missingMembers: string[];
  missingAccounts: Map<string, LedgerEntry>;
  accountName: (entry: LedgerDraft) => string;
}

export default function LedgerFilters({
  month, setMonth, status, setStatus, memberFilter, setMemberFilter, accountFilter, setAccountFilter,
  context, missingMembers, missingAccounts, accountName,
}: LedgerFiltersProps) {
  return (
    <>
      <div className="form-row">
        <div className="form-group"><label htmlFor="ledger-month">Month (clear for all months)</label><input id="ledger-month" type="month" value={month} onChange={e => setMonth(e.target.value)} /></div>
        <div className="form-group"><label htmlFor="ledger-filter">Status</label><select id="ledger-filter" value={status} onChange={e => setStatus(e.target.value)}><option value="all">All</option><option value="pending">Pending review</option><option value="confirmed">Confirmed</option><option value="rejected">Rejected</option></select></div>
      </div>
      <div className="form-row">
        <div className="form-group"><label htmlFor="ledger-member-filter">Member</label><select id="ledger-member-filter" value={memberFilter} onChange={e => setMemberFilter(e.target.value)}>
          <option value="all">All members</option><option value="unassigned">Unassigned</option>
          {context.members.map(member => <option value={member.id} key={member.id}>{member.name}</option>)}
          {missingMembers.map(id => <option value={id} key={id}>Deleted member ({id.slice(-6)})</option>)}
        </select></div>
        <div className="form-group"><label htmlFor="ledger-account-filter">Account / card</label><select id="ledger-account-filter" value={accountFilter} onChange={e => setAccountFilter(e.target.value)}>
          <option value="all">All accounts</option><option value="unlinked">Not linked</option>
          {context.accounts.map(account => <option value={accountKey(account)} key={accountKey(account)}>{accountLabel(account)}</option>)}
          {[...missingAccounts].map(([key, entry]) => <option value={key} key={key}>{accountName(entry)}</option>)}
        </select></div>
      </div>
    </>
  );
}
