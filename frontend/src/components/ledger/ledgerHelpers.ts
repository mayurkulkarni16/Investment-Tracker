import type { LedgerAccount, LedgerContext, LedgerDraft } from '../../api/ledger';
import { suggestAttribution, type DuplicateMatch } from '../../utils/ledgerMatching.mjs';
import { localDate } from '../../utils/smsParser.mjs';

export interface Suggestion {
  draft: LedgerDraft;
  message: string;
  account: LedgerAccount | null;
}
export interface MemberAmounts {
  income: number;
  expense: number;
  refund: number;
}

export const money = (paise: number) => (paise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });
export const blank = (): LedgerDraft => ({
  source_key: '', source: 'manual', status: 'confirmed', kind: 'expense', amount_paise: 0,
  date: localDate(Date.now()), description: '', category: 'Uncategorized', bank: '', account: '', due_date: '',
  profile_id: '', linked_account_type: '', linked_account_id: '', sms_received_at: '',
});
export const errorText = (error: unknown) => error instanceof Error ? error.message : 'Operation failed. Please retry.';
export const emptyContext = (): LedgerContext => ({ members: [], accounts: [] });
export const linkedKey = (entry: LedgerDraft) => entry.linked_account_id ? `${entry.linked_account_type}:${entry.linked_account_id}` : '';
export const accountLabel = (account: LedgerAccount) =>
  `${account.name || 'Unnamed'} (${account.type === 'credit_card' ? 'card' : 'account'}${account.bank ? `, ${account.bank}` : ''}${account.last_four ? `, XX${account.last_four}` : ''}${account.status === 'closed' ? ', closed' : ''})`;

export function duplicateSignature(draft: LedgerDraft, matches: DuplicateMatch[], editID: string) {
  return JSON.stringify([
    editID, draft.date, draft.kind, draft.amount_paise, draft.bank, draft.account, draft.profile_id,
    draft.linked_account_type, draft.linked_account_id, draft.sms_received_at,
    matches.map(match => [match.entry.id, match.entry.updated_at, match.reason]).sort(),
  ]);
}

export function suggestDraft(draft: LedgerDraft, context: LedgerContext, deviceMember: string): Suggestion {
  const result = suggestAttribution(draft, context, deviceMember);
  const linkedAccountType: LedgerDraft['linked_account_type'] = result.account?.type || '';
  return {
    draft: {
      ...draft, profile_id: result.profileId,
      linked_account_type: linkedAccountType, linked_account_id: result.account?.id || '',
    },
    message: result.message,
    account: result.account,
  };
}

export function suggestManualDraft(draft: LedgerDraft, context: LedgerContext, deviceMember: string): Suggestion {
  const result = suggestDraft(draft, context, deviceMember);
  if (!result.account) {
    return { draft: { ...draft, linked_account_type: '', linked_account_id: '' }, message: result.message, account: null };
  }
  const memberIsOwner = result.account.member_ids.includes(draft.profile_id);
  if (!result.draft.profile_id && draft.profile_id && (result.account.member_ids.length === 0 || memberIsOwner)) {
    result.draft.profile_id = draft.profile_id;
  }
  return result;
}
