import type { LedgerEntry } from '../../api/ledger';
import type { DuplicateMatch } from '../../utils/ledgerMatching.mjs';
import { money } from './ledgerHelpers';

export default function DuplicateWarnings({ matches, memberName, onShow }: {
  matches: DuplicateMatch[];
  memberName: (id: string) => string;
  onShow: (entry: LedgerEntry) => void;
}) {
  if (matches.length === 0) return null;
  return (
    <div className="ledger-duplicates">
      <strong>Possible duplicate{matches.length === 1 ? '' : 's'} ({matches.length})</strong>
      <p>Compare the records before confirming. Similar payments can be legitimate; nothing is rejected automatically.</p>
      <ul>
        {matches.map(({ entry, reason }) => (
          <li key={entry.id}>
            {reason === 'exact' ? 'Identical SMS already imported' : reason === 'within_minutes' ? 'SMS times are within 5 minutes' : 'Same day; receipt time unavailable'}
            {' — '}{entry.date}, {money(entry.amount_paise)}, {entry.bank || 'bank not specified'}
            {entry.account && ` XX${entry.account}`}, {memberName(entry.profile_id)}, {entry.status}
            {' — '}{entry.description}.{' '}
            <button type="button" className="ledger-link-button" onClick={() => onShow(entry)}>Show record</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
