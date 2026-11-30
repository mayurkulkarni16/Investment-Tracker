import { useState } from 'react';
import { isAxiosError } from 'axios';
import { ledgerApi, type LedgerDraft, type LedgerEntry } from '../../api/ledger';
import { apiErrorMessage } from '../../utils/errors';
import { localDate, parseSms, smsFingerprint } from '../../utils/smsParser.mjs';
import { BankSms, type SmsScanCursor } from '../../native/sms';
import { errorText, type Suggestion } from './ledgerHelpers';

type ScanMode = 'days' | 'date';

interface SmsImportOptions {
  isViewOnly: boolean;
  ready: boolean;
  entries: LedgerEntry[];
  suggest: (draft: LedgerDraft) => Suggestion;
  refresh: () => void;
  setBusy: (busy: boolean) => void;
  setError: (error: string) => void;
  setNotice: (notice: string) => void;
  setForm: (form: LedgerDraft) => void;
  setEditID: (id: string) => void;
  setAcknowledged: (signature: string) => void;
  setAmount: (amount: string) => void;
  setStatus: (status: string) => void;
  setMonth: (month: string) => void;
  setMemberFilter: (filter: string) => void;
  setAccountFilter: (filter: string) => void;
}

export interface SmsImportControls {
  sender: string;
  setSender: (sender: string) => void;
  body: string;
  setBody: (body: string) => void;
  receivedAt: string;
  setReceivedAt: (receivedAt: string) => void;
  days: number;
  setDays: (days: number) => void;
  scanMode: ScanMode;
  setScanMode: (mode: ScanMode) => void;
  scanFrom: string;
  setScanFrom: (date: string) => void;
  consent: boolean;
  setConsent: (consent: boolean) => void;
  today: string;
  scanMinDate: string;
  scanValid: boolean;
  scanSummary: string;
  previewSms: () => Promise<void>;
  scan: () => Promise<void>;
}

// Android inbox scan and manual SMS paste flow; page-level state is updated through the passed setters.
export function useSmsImport({
  isViewOnly, ready, entries, suggest, refresh, setBusy, setError, setNotice,
  setForm, setEditID, setAcknowledged, setAmount, setStatus, setMonth, setMemberFilter, setAccountFilter,
}: SmsImportOptions): SmsImportControls {
  const [sender, setSender] = useState('');
  const [body, setBody] = useState('');
  const [receivedAt, setReceivedAt] = useState(() => `${localDate(Date.now())}T12:00`);
  const [days, setDays] = useState(7);
  const [scanMode, setScanMode] = useState<ScanMode>('date');
  const [scanFrom, setScanFrom] = useState(() => `${localDate(Date.now()).slice(0, 7)}-01`);
  const [consent, setConsent] = useState(false);

  const previewSms = async () => {
    setError(''); setNotice('');
    try {
      const message = { sender, body, receivedAt };
      const parsed = parseSms(message);
      if (!parsed.draft) { setNotice(parsed.reason || 'No supported transaction.'); return; }
      const result = suggest({ ...parsed.draft, source_key: await smsFingerprint(message) });
      setForm(result.draft); setEditID(''); setAcknowledged('');
      setAmount((parsed.draft.amount_paise / 100).toFixed(2));
      setNotice([parsed.warning, result.message].filter(Boolean).join(' '));
    } catch (err) { setError(errorText(err)); }
  };

  const [scanBounds] = useState(() => ({ today: localDate(Date.now()), min: localDate(Date.now() - 89 * 86_400_000) }));
  const [scanSummary, setScanSummary] = useState('');
  const { today, min: scanMinDate } = scanBounds;
  const scanFromMs = new Date(`${scanFrom}T00:00:00`).getTime();
  const scanValid = scanMode === 'date'
    ? /^\d{4}-\d{2}-\d{2}$/.test(scanFrom) && scanFrom >= scanMinDate && scanFrom <= today && Number.isFinite(scanFromMs)
    : Number.isInteger(days) && days >= 1 && days <= 90;

  const scan = async () => {
    if (!consent || isViewOnly || !ready || !scanValid) return;
    setBusy(true); setError(''); setNotice(''); setScanSummary('Scanning messages...');
    let queued = 0;
    let existing = 0;
    let skipped = 0;
    let failed = 0;
    let scanned = 0;
    let unlinked = 0;
    let unassigned = 0;
    const summary = () => `Checked ${scanned} inbox messages: ${queued} accepted for review, ${existing} already imported, ${skipped} skipped, ${failed} failed.`;
    try {
      const knownKeys = new Set(entries.map(entry => entry.source_key));
      const options = scanMode === 'date' ? { days: 90, sinceMs: scanFromMs } : { days };
      let cursor: SmsScanCursor | undefined;
      do {
        const page = await BankSms.scan({ ...options, cursor });
        if (!Number.isInteger(page.scanned) || page.scanned < page.messages.length) {
          throw new Error('This Android app version does not support the full SMS scan. Update the app and retry.');
        }
        const omitted = page.scanned - page.messages.length;
        scanned += omitted;
        skipped += omitted;
        for (const message of page.messages) {
          scanned++;
          let parsed: ReturnType<typeof parseSms>;
          try {
            parsed = parseSms(message);
          } catch {
            failed++;
            continue;
          }
          if (!parsed.draft) { skipped++; continue; }
          const source_key = await smsFingerprint(message);
          if (knownKeys.has(source_key)) { existing++; continue; }
          const attributed = suggest({ ...parsed.draft, source_key });
          try {
            const saved = (await ledgerApi.create(attributed.draft)).data;
            knownKeys.add(source_key);
            if (saved.status === 'pending') {
              queued++;
              if (!saved.linked_account_id) unlinked++;
              if (!saved.profile_id) unassigned++;
            } else {
              existing++;
            }
          } catch (err) {
            failed++;
            // Continue if this draft alone was rejected; stop on auth, network or service errors.
            if (!isAxiosError(err) || ![400, 422].includes(err.response?.status ?? 0)) throw err;
          }
        }
        setScanSummary(`Scanning… ${summary()}`);
        cursor = page.nextCursor;
      } while (cursor);
      setStatus('pending'); setMonth(''); setMemberFilter('all'); setAccountFilter('all');
      setScanSummary(summary());
      setNotice(`${unlinked} pending alerts could not be linked to one account; ${unassigned} have no suggested member. Review the account, member and possible duplicates on each pending record.`);
      if (failed) setError('Some messages could not be parsed or saved. The scan continued; use manual entry for any missing transactions.');
    } catch (err) {
      setError(`${apiErrorMessage(err, errorText(err))} Retry is safe for identical SMS records.`);
      setScanSummary(`Scan stopped before completing the window. ${summary()}`);
    } finally { setBusy(false); refresh(); }
  };

  return {
    sender, setSender, body, setBody, receivedAt, setReceivedAt, days, setDays,
    scanMode, setScanMode, scanFrom, setScanFrom, consent, setConsent,
    today, scanMinDate, scanValid, scanSummary, previewSms, scan,
  };
}
