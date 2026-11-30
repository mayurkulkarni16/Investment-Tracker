import { useState } from 'react';
import { createSIP, recordSIPInstallment } from '../../api/sips';
import type { MutualFund, SIP } from '../../types';
import type { ImportStep, ParsedSIP } from './helpers';

const fundFor = (ps: ParsedSIP, funds: MutualFund[]) =>
  funds.find(f => f.folio_number === ps.folio || f.fund_name === ps.fund_name);

// A SIP already tracking this fund. Re-importing a statement adds its missing
// installments there instead of creating a second SIP for the same fund.
const existingSIPFor = (ps: ParsedSIP, funds: MutualFund[], sips: SIP[]) => {
  const fund = fundFor(ps, funds);
  return sips.find(s => (fund && s.fund_id === fund.id) || s.fund_name === ps.fund_name);
};

const day = (d: string) => d.slice(0, 10);

export function useSipImport(funds: MutualFund[], sips: SIP[], load: () => void) {
  const [showSIPImport, setShowSIPImport] = useState(false);
  const [sipImportFile, setSipImportFile] = useState<File | null>(null);
  const [sipImportPassword, setSipImportPassword] = useState('');
  const [sipImportLoading, setSipImportLoading] = useState(false);
  const [sipImportMessage, setSipImportMessage] = useState('');
  const [sipImportStep, setSipImportStep] = useState<ImportStep>('upload');
  const [parsedSIPs, setParsedSIPs] = useState<ParsedSIP[]>([]);

  const handleParseSIPCAS = async () => {
    if (!sipImportFile) return;
    setSipImportLoading(true);
    setSipImportMessage('');
    try {
      const { extractTextFromPDF, parseCASText } = await import('../../utils/casParser');
      const text = await extractTextFromPDF(sipImportFile, sipImportPassword);
      const casFunds = parseCASText(text);
      const sipTxns = casFunds.map(f => {
        const sipOnly = f.transactions.filter(t => t.type.includes('SIP'));
        if (sipOnly.length === 0) return null;
        const amounts = sipOnly.map(t => t.amount);
        const mostCommon = amounts.sort((a, b) => amounts.filter(v => v === a).length - amounts.filter(v => v === b).length).pop() || 0;
        const dates = sipOnly.map(t => new Date(t.date).getDate());
        const mostCommonDate = dates.sort((a, b) => dates.filter(v => v === a).length - dates.filter(v => v === b).length).pop() || 1;
        return {
          fund_name: f.fund_name, folio: f.folio_number, amount: mostCommon, sip_date: mostCommonDate,
          count: sipOnly.length, first_date: sipOnly[0].date, last_date: sipOnly[sipOnly.length - 1].date,
          installments: sipOnly.map(t => ({ date: t.date, amount: t.amount, nav: t.nav, units: t.units })),
        };
      }).filter(Boolean) as ParsedSIP[];
      if (sipTxns.length === 0) {
        setSipImportMessage('No SIP transactions found in the CAS.');
      } else {
        setParsedSIPs(sipTxns.map(ps => ({ ...ps, existing_sip_id: existingSIPFor(ps, funds, sips)?.id })));
        setSipImportStep('preview');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to parse PDF';
      setSipImportMessage(msg.includes('password') ? 'Incorrect password.' : `Error: ${msg}`);
    } finally {
      setSipImportLoading(false);
    }
  };

  const handleImportSIPs = async () => {
    setSipImportLoading(true);
    let created = 0, updated = 0, recorded = 0, alreadyRecorded = 0, linked = 0;
    try {
      for (const ps of parsedSIPs) {
        const existing = existingSIPFor(ps, funds, sips);
        let sipId = existing?.id;
        if (existing) {
          updated++;
        } else {
          const res = await createSIP({ fund_name: ps.fund_name, fund_id: fundFor(ps, funds)?.id, amount: ps.amount, frequency: 'monthly', sip_date: ps.sip_date, start_date: ps.first_date });
          created++;
          sipId = res.data?.id;
        }
        if (!sipId) continue;
        // Installments already recorded on the same day are skipped; pending ones
        // are resolved by the server when the matching installment is recorded.
        const recordedDays = new Set((existing?.installments || []).filter(i => i.status !== 'pending').map(i => day(i.date)));
        const added = new Set<string>();
        let latest: SIP | undefined;
        for (const inst of ps.installments) {
          if (recordedDays.has(day(inst.date))) { alreadyRecorded++; continue; }
          const res = await recordSIPInstallment(sipId, { date: inst.date, amount: inst.amount, nav: inst.nav, units: inst.units, status: 'success' });
          latest = res.data;
          added.add(day(inst.date));
          recorded++;
        }
        // The server links installments that are already in the fund (e.g. from
        // a CAS import on the Funds tab) instead of adding them again.
        linked += (latest?.installments || []).filter(i => i.existing_transaction && added.has(day(i.date))).length;
      }
      const parts = [`Imported ${recorded} installment${recorded === 1 ? '' : 's'}`];
      if (created) parts.push(`into ${created} new SIP${created === 1 ? '' : 's'}`);
      if (updated) parts.push(`${created ? 'and ' : 'into '}${updated} existing SIP${updated === 1 ? '' : 's'}`);
      let message = `${parts.join(' ')}.`;
      if (alreadyRecorded) message += ` ${alreadyRecorded} already recorded ${alreadyRecorded === 1 ? 'was' : 'were'} skipped.`;
      if (linked) message += ` ${linked} ${linked === 1 ? 'was' : 'were'} already in your funds and ${linked === 1 ? 'was' : 'were'} linked, not added again.`;
      setSipImportMessage(message);
      setSipImportStep('upload');
      setParsedSIPs([]);
      load();
    } catch {
      setSipImportMessage('Import failed. Some SIPs may have been partially imported.');
    } finally {
      setSipImportLoading(false);
    }
  };

  const backToUpload = () => { setSipImportStep('upload'); setParsedSIPs([]); };

  const closeSIPImport = () => {
    setShowSIPImport(false);
    setSipImportStep('upload');
    setParsedSIPs([]);
    setSipImportFile(null);
    setSipImportPassword('');
    setSipImportMessage('');
  };

  return {
    showSIPImport, setShowSIPImport,
    sipImportFile, setSipImportFile,
    sipImportPassword, setSipImportPassword,
    sipImportLoading, sipImportMessage, sipImportStep, parsedSIPs,
    handleParseSIPCAS, handleImportSIPs, backToUpload, closeSIPImport,
  };
}
