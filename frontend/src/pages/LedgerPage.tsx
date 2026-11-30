import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ledgerApi, type LedgerContext, type LedgerDraft, type LedgerEntry } from '../api/ledger';
import { useAuth } from '../context/AuthContext';
import { apiErrorMessage } from '../utils/errors';
import { accountKey, findDuplicates, indexDuplicates } from '../utils/ledgerMatching.mjs';
import { localDate, manualSourceKey, toPaise } from '../utils/smsParser.mjs';
import { hasAndroidSms } from '../native/sms';
import {
  accountLabel, blank, duplicateSignature, emptyContext, errorText, linkedKey, suggestDraft, type MemberAmounts,
} from '../components/ledger/ledgerHelpers';
import { useSmsImport } from '../components/ledger/useSmsImport';
import LedgerSummaryCards from '../components/ledger/LedgerSummaryCards';
import DeviceMemberSection from '../components/ledger/DeviceMemberSection';
import LedgerEntryForm from '../components/ledger/LedgerEntryForm';
import SmsImportSection from '../components/ledger/SmsImportSection';
import LedgerFilters from '../components/ledger/LedgerFilters';
import MemberTotals from '../components/ledger/MemberTotals';
import LedgerTable from '../components/ledger/LedgerTable';
import './LedgerPage.css';

export default function LedgerPage() {
  const { user, viewAsUserId, isViewOnly } = useAuth();
  const owner = viewAsUserId || user?.id || '';
  const deviceKey = `finboard:ledger-device-member:${user?.id || ''}`;
  const [storedDeviceMember, setStoredDeviceMember] = useState(() => localStorage.getItem(deviceKey) || '');
  const [snapshot, setSnapshot] = useState<{ owner: string; entries: LedgerEntry[]; context: LedgerContext }>({
    owner: '', entries: [], context: emptyContext(),
  });
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<LedgerDraft>(blank);
  const [editID, setEditID] = useState('');
  const [amount, setAmount] = useState('');
  const [acknowledged, setAcknowledged] = useState('');
  const [month, setMonth] = useState(() => localDate(Date.now()).slice(0, 7));
  const [status, setStatus] = useState('all');
  const [memberFilter, setMemberFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([ledgerApi.list(), ledgerApi.context()]).then(([ledger, context]) => {
      if (active) {
        setSnapshot({ owner, entries: ledger.data, context: context.data });
        setLoadError('');
      }
    }).catch(err => {
      if (active) setLoadError(apiErrorMessage(err, 'Could not load the ledger and family/account details.'));
    });
    return () => { active = false; };
  }, [owner, reloadKey]);

  const ready = snapshot.owner === owner && !loadError;
  const entries = useMemo(() => snapshot.owner === owner ? snapshot.entries : [], [snapshot.owner, snapshot.entries, owner]);
  const context = snapshot.owner === owner ? snapshot.context : emptyContext();
  const deviceMember = !isViewOnly && context.members.some(member => member.id === storedDeviceMember) ? storedDeviceMember : '';
  const memberName = (id: string) => !id ? 'Unassigned' : context.members.find(member => member.id === id)?.name || `Deleted member (${id.slice(-6)})`;
  const accountName = (entry: LedgerDraft) => {
    if (!entry.linked_account_id) return 'Not linked';
    const account = context.accounts.find(item => accountKey(item) === linkedKey(entry));
    return account ? accountLabel(account) : `Deleted account${entry.account ? ` (XX${entry.account})` : ''}`;
  };
  const matchesAccount = (entry: LedgerDraft) => accountFilter === 'all'
    || (accountFilter === 'unlinked' ? !entry.linked_account_id : linkedKey(entry) === accountFilter);
  const matchesMember = (entry: LedgerDraft) => memberFilter === 'all'
    || (memberFilter === 'unassigned' ? !entry.profile_id : entry.profile_id === memberFilter);
  const inPeriod = (entry: LedgerDraft) => !month || entry.date.startsWith(month);
  const filtered = entries.filter(entry => inPeriod(entry) && matchesAccount(entry) && matchesMember(entry) && (status === 'all' || entry.status === status));
  const total = (kind: LedgerDraft['kind']) => entries.filter(entry =>
    entry.status === 'confirmed' && entry.kind === kind && inPeriod(entry) && matchesAccount(entry) && matchesMember(entry)
  ).reduce((sum, entry) => sum + entry.amount_paise, 0);

  const memberTotals = new Map<string, MemberAmounts>();
  for (const member of context.members) memberTotals.set(member.id, { income: 0, expense: 0, refund: 0 });
  for (const entry of entries) {
    if (entry.status !== 'confirmed' || !inPeriod(entry) || !matchesAccount(entry)) continue;
    if (entry.kind !== 'income' && entry.kind !== 'expense' && entry.kind !== 'refund') continue;
    const current = memberTotals.get(entry.profile_id) || { income: 0, expense: 0, refund: 0 };
    current[entry.kind] += entry.amount_paise;
    memberTotals.set(entry.profile_id, current);
  }
  const missingMembers = [...new Set(entries.map(entry => entry.profile_id).filter(id => id && !context.members.some(member => member.id === id)))];
  const missingAccounts = new Map<string, LedgerEntry>();
  for (const entry of entries) {
    const key = linkedKey(entry);
    if (key && !context.accounts.some(account => accountKey(account) === key)) missingAccounts.set(key, entry);
  }
  const duplicatesByID = useMemo(() => indexDuplicates(entries), [entries]);
  const formDraft = useMemo(() => {
    try {
      return { ...form, amount_paise: toPaise(amount), id: editID || undefined };
    } catch {
      return null;
    }
  }, [form, amount, editID]);
  const formMatches = formDraft ? findDuplicates(formDraft, entries) : [];
  const formSignature = formDraft ? duplicateSignature(formDraft, formMatches, editID) : '';

  const reset = () => { setForm(blank()); setEditID(''); setAmount(''); setAcknowledged(''); };
  const refresh = () => setReloadKey(key => key + 1);
  const showEntry = (entry: LedgerEntry) => {
    setMonth(''); setStatus('all'); setMemberFilter('all'); setAccountFilter('all');
    window.setTimeout(() => document.getElementById(`ledger-entry-${entry.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  };

  const setDeviceMember = (id: string) => {
    try {
      if (id) localStorage.setItem(deviceKey, id);
      else localStorage.removeItem(deviceKey);
      setStoredDeviceMember(id);
      setError('');
    } catch {
      setError('Could not save this device setting. Check browser or app storage and try again.');
    }
  };

  const suggest = (draft: LedgerDraft) => suggestDraft(draft, context, deviceMember);
  const sms = useSmsImport({
    isViewOnly, ready, entries, suggest, refresh, setBusy, setError, setNotice,
    setForm, setEditID, setAcknowledged, setAmount, setStatus, setMonth, setMemberFilter, setAccountFilter,
  });

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (isViewOnly || !ready) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const draft = { ...form, amount_paise: toPaise(amount), source_key: form.source_key || await manualSourceKey() };
      setForm(draft);
      const latest = (await ledgerApi.list()).data;
      setSnapshot(current => current.owner === owner ? { ...current, entries: latest } : current);
      const matches = findDuplicates({ ...draft, id: editID || undefined }, latest);
      if (!editID && matches.some(match => match.reason === 'exact')) {
        setError('This SMS was already imported. Show and review the existing record instead.');
        return;
      }
      if (draft.status === 'confirmed' && matches.length && acknowledged !== duplicateSignature(draft, matches, editID)) {
        setError('Possible duplicates found. Compare them and confirm the review checkbox before saving.');
        return;
      }
      if (editID) await ledgerApi.update(editID, draft);
      else await ledgerApi.create(draft);
      reset(); sms.setBody(''); setNotice('Saved. Only confirmed records affect totals.'); refresh();
    } catch (err) {
      setError(apiErrorMessage(err, errorText(err)));
    } finally { setBusy(false); }
  };

  const edit = (entry: LedgerEntry) => {
    setForm(entry); setEditID(entry.id); setAmount((entry.amount_paise / 100).toFixed(2)); setAcknowledged('');
    setNotice('Check the account and member. Choose transfer for repayments; refunds are not necessarily income. Mark a duplicate rejected to exclude it.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const exportCSV = async () => {
    setBusy(true); setError('');
    try {
      const result = await ledgerApi.export();
      const url = URL.createObjectURL(result.data);
      const link = document.createElement('a');
      link.href = url; link.download = 'income-expenses.csv'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { setError(apiErrorMessage(err, 'Could not export ledger.')); }
    finally { setBusy(false); }
  };

  return (
    <div className="ledger-page">
      <div className="page-header"><h1>Income &amp; Expenses</h1>
        {!hasAndroidSms && <button className="btn btn-outline" disabled={busy || !ready} onClick={exportCSV}>Export CSV</button>}
      </div>
      <p className="text-muted mb-4">Shared household ledger. Transfers and bill notices are excluded from spending. Records do not update investment cashflow, net worth or the Credit Cards module.</p>
      {loadError && <div role="alert" className="card text-danger">{loadError} <button className="btn btn-outline" onClick={refresh}>Retry</button></div>}
      {!ready && !loadError && <p>Loading ledger and family/account details...</p>}
      {error && <div role="alert" className="card text-danger">{error}</div>}
      {notice && <div role="status" className="card">{notice}</div>}

      {ready && <LedgerSummaryCards total={total} />}

      {!isViewOnly && <>
        <DeviceMemberSection
          members={context.members} deviceMember={deviceMember} storedDeviceMember={storedDeviceMember}
          ready={ready} busy={busy} onDeviceMemberChange={setDeviceMember}
        />
        <LedgerEntryForm
          form={form} setForm={setForm} amount={amount} setAmount={setAmount} editID={editID}
          acknowledged={acknowledged} setAcknowledged={setAcknowledged} formMatches={formMatches} formSignature={formSignature}
          context={context} deviceMember={deviceMember} busy={busy} ready={ready}
          memberName={memberName} accountName={accountName} setNotice={setNotice}
          onSubmit={save} onReset={reset} onShowEntry={showEntry}
        />
        <SmsImportSection {...sms} busy={busy} ready={ready} onError={setError} />
      </>}

      <section className="card">
        <h2>Transactions and review inbox</h2>
        <LedgerFilters
          month={month} setMonth={setMonth} status={status} setStatus={setStatus}
          memberFilter={memberFilter} setMemberFilter={setMemberFilter} accountFilter={accountFilter} setAccountFilter={setAccountFilter}
          context={context} missingMembers={missingMembers} missingAccounts={missingAccounts} accountName={accountName}
        />
        {ready && <MemberTotals memberTotals={memberTotals} memberName={memberName} />}
        {ready && <LedgerTable
          entries={filtered} duplicatesByID={duplicatesByID} isViewOnly={isViewOnly} busy={busy}
          memberName={memberName} accountName={accountName} onShowEntry={showEntry} onEdit={edit}
        />}
      </section>
    </div>
  );
}
