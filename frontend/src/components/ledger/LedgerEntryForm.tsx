import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { LedgerContext, LedgerDraft, LedgerEntry } from '../../api/ledger';
import { accountKey, memberForAccount, type DuplicateMatch } from '../../utils/ledgerMatching.mjs';
import DuplicateWarnings from './DuplicateWarnings';
import { accountLabel, linkedKey, suggestDraft, suggestManualDraft } from './ledgerHelpers';

interface LedgerEntryFormProps {
  form: LedgerDraft;
  setForm: (form: LedgerDraft) => void;
  amount: string;
  setAmount: (amount: string) => void;
  editID: string;
  acknowledged: string;
  setAcknowledged: (signature: string) => void;
  formMatches: DuplicateMatch[];
  formSignature: string;
  context: LedgerContext;
  deviceMember: string;
  busy: boolean;
  ready: boolean;
  memberName: (id: string) => string;
  accountName: (entry: LedgerDraft) => string;
  setNotice: (notice: string) => void;
  onSubmit: (event: FormEvent) => void;
  onReset: () => void;
  onShowEntry: (entry: LedgerEntry) => void;
}

export default function LedgerEntryForm({
  form, setForm, amount, setAmount, editID, acknowledged, setAcknowledged, formMatches, formSignature,
  context, deviceMember, busy, ready, memberName, accountName, setNotice, onSubmit, onReset, onShowEntry,
}: LedgerEntryFormProps) {
  return (
    <section className="card">
      <h2>{editID ? 'Review / edit transaction' : 'Add transaction'}</h2>
      <form onSubmit={onSubmit}>
        <fieldset disabled={busy || !ready}>
          <div className="form-row">
            <div className="form-group"><label htmlFor="ledger-kind">Type</label>
              <select id="ledger-kind" value={form.kind} onChange={e => {
                const kind = e.target.value;
                if (kind === 'income' || kind === 'expense' || kind === 'refund' || kind === 'transfer' || kind === 'bill') setForm({ ...form, kind });
              }}><option value="expense">Expense</option><option value="income">Income</option><option value="refund">Expense refund / reversal</option><option value="transfer">Transfer / card repayment</option><option value="bill">Bill notice (not an expense)</option></select>
            </div>
            <div className="form-group"><label htmlFor="ledger-amount">Amount (INR)</label><input id="ledger-amount" inputMode="decimal" required value={amount} onChange={e => setAmount(e.target.value)} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label htmlFor="ledger-date">Transaction date</label><input id="ledger-date" type="date" required value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></div>
            <div className="form-group"><label htmlFor="ledger-status">Status</label>
              <select id="ledger-status" value={form.status} disabled={!editID && form.source === 'sms'} onChange={e => {
                const value = e.target.value;
                if (value === 'pending' || value === 'confirmed' || value === 'rejected') setForm({ ...form, status: value });
              }}><option value="pending">Pending review</option><option value="confirmed">Confirmed</option><option value="rejected">Rejected / duplicate</option></select>
            </div>
          </div>
          <div className="form-group"><label htmlFor="ledger-description">Description (do not paste SMS or OTPs here)</label><input id="ledger-description" maxLength={200} required value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></div>
          <div className="form-row">
            <div className="form-group"><label htmlFor="ledger-category">Category</label><input id="ledger-category" maxLength={60} value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} /></div>
            <div className="form-group"><label htmlFor="ledger-bank">Bank / card issuer</label><input id="ledger-bank" maxLength={60} value={form.bank} onChange={e => {
              const suggestion = suggestManualDraft({ ...form, bank: e.target.value }, context, deviceMember);
              setForm(suggestion.draft);
              if (/^\d{4}$/.test(suggestion.draft.account)) setNotice(suggestion.message);
            }} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label htmlFor="ledger-account">Account / card last four only</label><input id="ledger-account" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={form.account} onChange={e => {
              const suggestion = suggestManualDraft({ ...form, account: e.target.value }, context, deviceMember);
              setForm(suggestion.draft);
              if (/^\d{4}$/.test(suggestion.draft.account)) setNotice(suggestion.message);
            }} /></div>
            <div className="form-group"><label htmlFor="ledger-due">Due date (optional)</label><input id="ledger-due" type="date" value={form.due_date} onChange={e => setForm({ ...form, due_date: e.target.value })} /></div>
          </div>
          <div className="form-row">
            <div className="form-group"><label htmlFor="ledger-linked-account">Saved account / card</label>
              <select id="ledger-linked-account" value={linkedKey(form)} onChange={e => {
                const account = context.accounts.find(item => accountKey(item) === e.target.value);
                if (!account) {
                  setForm({ ...form, linked_account_type: '', linked_account_id: '' });
                  return;
                }
                setForm({
                  ...form, linked_account_type: account.type, linked_account_id: account.id,
                  bank: account.bank || form.bank, account: account.last_four,
                  profile_id: memberForAccount(account, deviceMember),
                });
                setNotice(account.member_ids.length > 1 ? 'Joint account: check which member made this transaction.' : 'Account selected. Check the member before saving.');
              }}>
                <option value="">Not linked</option>
                {form.linked_account_id && !context.accounts.some(account => accountKey(account) === linkedKey(form)) && <option value={linkedKey(form)}>{accountName(form)}</option>}
                {context.accounts.map(account => <option value={accountKey(account)} key={accountKey(account)}>{accountLabel(account)}</option>)}
              </select>
            </div>
            <div className="form-group"><label htmlFor="ledger-member">Transaction member</label>
              <select id="ledger-member" value={form.profile_id} onChange={e => setForm({ ...form, profile_id: e.target.value })}>
                <option value="">Unassigned</option>
                {form.profile_id && !context.members.some(member => member.id === form.profile_id) && <option value={form.profile_id}>Deleted member</option>}
                {context.members.map(member => <option value={member.id} key={member.id}>{member.name}</option>)}
              </select>
            </div>
          </div>
          <div className="ledger-actions">
            <button className="btn btn-outline" type="button" onClick={() => { const result = suggestDraft(form, context, deviceMember); setForm(result.draft); setNotice(result.message); }}>Suggest from bank / last four</button>
            <Link to="/family" className="btn btn-outline">Set account owners</Link>
          </div>
          <p className="text-muted">Link saved accounts/cards here and assign their owners on Family. Editing the bank or last four clears the link. Existing unassigned records are not changed automatically.</p>
          <DuplicateWarnings matches={formMatches} memberName={memberName} onShow={onShowEntry} />
          {form.status === 'confirmed' && formMatches.length > 0 && !formMatches.some(match => match.reason === 'exact') &&
            <label className="ledger-consent"><input type="checkbox" checked={acknowledged === formSignature} onChange={e => setAcknowledged(e.target.checked ? formSignature : '')} /> I compared these records and want to confirm this transaction.</label>}
          <div className="ledger-actions"><button className="btn btn-primary" type="submit">{busy ? 'Working...' : 'Save'}</button><button className="btn btn-outline" type="button" onClick={onReset}>Clear / cancel edit</button></div>
        </fieldset>
      </form>
    </section>
  );
}
