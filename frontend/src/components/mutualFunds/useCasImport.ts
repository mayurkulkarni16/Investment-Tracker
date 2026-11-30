import { useState } from 'react';
import { importFromCAS } from '../../api/mutualFunds';
import type { ParsedCASFund } from '../../utils/casParser';
import type { ImportStep } from './helpers';

export function useCasImport(load: () => void) {
  const [showImport, setShowImport] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPassword, setImportPassword] = useState('');
  const [parsedFunds, setParsedFunds] = useState<ParsedCASFund[]>([]);
  const [importLoading, setImportLoading] = useState(false);
  const [importStep, setImportStep] = useState<ImportStep>('upload');
  const [importMessage, setImportMessage] = useState('');

  const handleParsePDF = async () => {
    if (!importFile) return;
    setImportLoading(true);
    setImportMessage('');
    try {
      const { extractTextFromPDF, parseCASText } = await import('../../utils/casParser');
      const text = await extractTextFromPDF(importFile, importPassword);
      const funds = parseCASText(text);
      if (funds.length === 0) {
        setImportMessage('No transactions found in the PDF. Please check the file and password.');
      } else {
        setParsedFunds(funds);
        setImportStep('preview');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to parse PDF';
      setImportMessage(msg.includes('password') ? 'Incorrect password. Please try again.' : `Error: ${msg}`);
    } finally {
      setImportLoading(false);
    }
  };

  const handleImport = async () => {
    setImportLoading(true);
    try {
      const res = await importFromCAS({ funds: parsedFunds });
      const r = res.data;
      setImportMessage(`Imported: ${r.funds_created} new funds, ${r.funds_updated} updated, ${r.transactions_added} transactions added.${r.errors?.length ? ' Errors: ' + r.errors.join('; ') : ''}`);
      setImportStep('upload');
      setParsedFunds([]);
      load();
    } catch {
      setImportMessage('Failed to import. Check backend is running.');
    } finally {
      setImportLoading(false);
    }
  };

  const backToUpload = () => { setImportStep('upload'); setParsedFunds([]); };

  const closeImport = () => {
    setShowImport(false);
    setImportStep('upload');
    setParsedFunds([]);
    setImportFile(null);
    setImportPassword('');
    setImportMessage('');
  };

  return {
    showImport, setShowImport,
    importFile, setImportFile,
    importPassword, setImportPassword,
    parsedFunds, importLoading, importStep, importMessage,
    handleParsePDF, handleImport, backToUpload, closeImport,
  };
}
