import { BankSms, hasAndroidSms } from '../../native/sms';
import { errorText } from './ledgerHelpers';
import type { SmsImportControls } from './useSmsImport';

interface SmsImportSectionProps extends SmsImportControls {
  busy: boolean;
  ready: boolean;
  onError: (error: string) => void;
}

export default function SmsImportSection({
  busy, ready, onError, consent, setConsent, scanMode, setScanMode, scanFrom, setScanFrom, days, setDays,
  today, scanMinDate, scanValid, scanSummary, scan, sender, setSender, receivedAt, setReceivedAt, body, setBody, previewSms,
}: SmsImportSectionProps) {
  return (
    <section className="card">
      <h2>Bank / credit-card SMS import</h2>
      <p>Recognizes common Indian bank, card, UPI and transfer SMS. App notifications and RCS are not scanned. Parsing stays on this device. Only structured fields, SMS receipt time and a fingerprint are sent to your backend, not SMS bodies. Sender names are not proof of authenticity.</p>
      {hasAndroidSms && <div className="ledger-import">
        <label className="ledger-consent"><input type="checkbox" checked={consent} disabled={busy || !ready} onChange={e => setConsent(e.target.checked)} /> I allow this scan to check my SMS inbox on this device and save recognized transaction alerts as pending records to my account. OTPs and unrelated messages are excluded.</label>
        <div className="form-row">
          <div className="form-group"><label htmlFor="scan-mode">Scan messages</label>
            <select id="scan-mode" value={scanMode} onChange={e => setScanMode(e.target.value === 'days' ? 'days' : 'date')}>
              <option value="date">From a date</option><option value="days">From the last few days</option>
            </select>
          </div>
          {scanMode === 'date'
            ? <div className="form-group"><label htmlFor="scan-from">From date (up to 90 days ago)</label><input id="scan-from" type="date" min={scanMinDate} max={today} value={scanFrom} onChange={e => setScanFrom(e.target.value)} /></div>
            : <div className="form-group"><label htmlFor="scan-days">Last days (1-90)</label><input id="scan-days" type="number" min={1} max={90} value={days} onChange={e => setDays(Number(e.target.value))} /></div>}
        </div>
        {!scanValid && <p className="text-danger">{scanMode === 'date' ? `Choose a date from ${scanMinDate} to today.` : 'Enter a number of days from 1 to 90.'}</p>}
        <div className="ledger-actions">
          <button className="btn btn-primary" disabled={busy || !ready || !consent || !scanValid} onClick={scan}>Scan and queue for review</button>
          <button className="btn btn-outline" disabled={busy} onClick={() => { BankSms.openSettings().catch(err => onError(errorText(err))); }}>Manage SMS permission</button>
        </div>
        <p className="text-muted">Scan is user-triggered, not a background listener. Rescan for new messages. Revoke permission in Android settings at any time.</p>
        {scanSummary && <p role="status" className="card"><strong>{scanSummary}</strong>{!busy && ' Pending records are listed below in the review inbox.'}</p>}
      </div>}
      <details><summary>Paste a message manually</summary>
        <p className="text-muted">Do not paste OTPs. A pasted message may duplicate a scanned/manual record: inspect existing records before confirming.</p>
        <div className="form-group"><label htmlFor="sms-sender">Sender (e.g. VM-HDFCBK)</label><input id="sms-sender" value={sender} onChange={e => setSender(e.target.value)} /></div>
        <div className="form-group"><label htmlFor="sms-date">SMS received date/time</label><input id="sms-date" type="datetime-local" value={receivedAt} onChange={e => setReceivedAt(e.target.value)} /></div>
        <div className="form-group"><label htmlFor="sms-body">Message (not stored)</label><textarea id="sms-body" maxLength={5000} rows={4} value={body} onChange={e => setBody(e.target.value)} /></div>
        <div className="ledger-actions"><button className="btn btn-outline" disabled={busy || !ready} onClick={previewSms}>Preview in transaction form</button><button className="btn btn-outline" disabled={busy} onClick={() => setBody('')}>Clear message</button></div>
      </details>
    </section>
  );
}
