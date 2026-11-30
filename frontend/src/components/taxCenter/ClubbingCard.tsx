import { useState } from 'react';
import { familyTaxApi } from '../../api/tax';
import type { FamilyTaxReport, TaxSettings } from '../../api/tax';
import { formatCurrency } from '../../utils/format';
import { apiErrorMessage } from '../../utils/errors';
import InfoTooltip from '../InfoTooltip';

export default function ClubbingCard({ report, readOnly, onChanged }: { report: FamilyTaxReport; readOnly: boolean; onChanged: () => void }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [s, setS] = useState<TaxSettings>(report.settings);
  // Follow the saved settings whenever the report reloads with different values.
  const [synced, setSynced] = useState<TaxSettings>(report.settings);
  if (synced.ignore_spouse_clubbing !== report.settings.ignore_spouse_clubbing
    || synced.ignore_minor_clubbing !== report.settings.ignore_minor_clubbing) {
    setSynced(report.settings);
    setS(report.settings);
  }
  const update = async (patch: Partial<TaxSettings>) => {
    const prev = s;
    const next = { ...s, ...patch };
    setS(next);
    setSaving(true);
    try {
      await familyTaxApi.saveSettings({ ignore_spouse_clubbing: next.ignore_spouse_clubbing, ignore_minor_clubbing: next.ignore_minor_clubbing });
      setError('');
      onChanged();
    } catch (err) {
      setS(prev);
      setError(apiErrorMessage(err, 'Failed to save setting'));
    } finally {
      setSaving(false);
    }
  };
  const off = s.ignore_spouse_clubbing || s.ignore_minor_clubbing;
  return (
    <div className="card mb-4" style={off ? { borderLeft: '4px solid var(--warning)' } : undefined}>
      <h3 className="text-lg fw-semibold mb-1">
        Clubbing of income{' '}
        <InfoTooltip tip="By law, income from money you give your spouse, and income of a minor child, is added to your income (Sec 64). Turn a switch off to see tax as if each person were taxed on what is held in their name." />
      </h3>
      <p className="text-muted text-sm mb-3">Choose whether income from investments in a spouse's or child's name is added back to the person who paid for them.</p>
      <label className="flex items-center gap-2 mb-2 text-md">
        <input type="checkbox" disabled={readOnly || saving} checked={!s.ignore_spouse_clubbing}
          onChange={e => update({ ignore_spouse_clubbing: !e.target.checked })} />
        Add income from money given to a spouse back to the giver
      </label>
      <label className="flex items-center gap-2 mb-2 text-md">
        <input type="checkbox" disabled={readOnly || saving} checked={!s.ignore_minor_clubbing}
          onChange={e => update({ ignore_minor_clubbing: !e.target.checked })} />
        Add a minor child's investment income to the parent's income
      </label>
      {off && (
        <div className="text-sm text-warning mt-2">
          {report.clubbing_ignored > 0
            ? <>{formatCurrency(report.clubbing_ignored)} of income is being taxed in a spouse's or child's hands. </>
            : <>Clubbing is off. </>}
          The tax department can add this back to the giver's income, so actual tax may be higher. It's genuinely separate only if the spouse invests
          their own money (own savings or income, or gifts from their own relatives) or money lent to them at a fair interest rate.
        </div>
      )}
      {error && <div className="text-danger text-sm mt-1">{error}</div>}
    </div>
  );
}
