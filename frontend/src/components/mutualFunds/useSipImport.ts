import { useState } from 'react';
import { createSIP, recordSIPInstallment } from '../../api/sips';
import type { MutualFund } from '../../types';
import type { ImportStep, ParsedSIP } from './helpers';

export function useSipImport(funds: MutualFund[], load: () => void) {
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
        setParsedSIPs(sipTxns);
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
    let created = 0, recorded = 0;
    try {
      for (const ps of parsedSIPs) {
        const matchedFund = funds.find(f => f.folio_number === ps.folio || f.fund_name === ps.fund_name);
        const res = await createSIP({ fund_name: ps.fund_name, fund_id: matchedFund?.id, amount: ps.amount, frequency: 'monthly', sip_date: ps.sip_date, start_date: ps.first_date });
        created++;
        const sipId = res.data?.id;
        if (sipId) {
          for (const inst of ps.installments) {
            await recordSIPInstallment(sipId, { date: inst.date, amount: inst.amount, nav: inst.nav, units: inst.units, status: 'success' });
            recorded++;
          }
        }
      }
      setSipImportMessage(`Imported ${created} SIPs with ${recorded} installments.`);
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
