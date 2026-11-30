import { useEffect, useMemo, useState } from 'react';
import { getTaxSummary, getCapitalGains, familyTaxApi, fyOptions } from '../api/tax';
import type { FamilyTaxReport, TaxMeta } from '../api/tax';
import type { TaxSummary, CapitalGainsSummary } from '../types';
import { useAuth } from '../context/AuthContext';
import { apiErrorMessage } from '../utils/errors';
import { Tabs, PageSkeleton } from '../components/ui';
import FamilyTab from '../components/taxCenter/FamilyTab';
import AdvisorTab from '../components/taxCenter/AdvisorTab';
import DeductionsTab from '../components/taxCenter/DeductionsTab';
import CapitalGainsTab from '../components/taxCenter/CapitalGainsTab';

type Tab = 'family' | 'advisor' | 'deductions' | 'gains';

export default function TaxCenterPage() {
  const { viewAsUserId, isViewOnly } = useAuth();
  const [meta, setMeta] = useState<TaxMeta | null>(null);
  const [fy, setFy] = useState('');
  const [memberId, setMemberId] = useState('');
  const [report, setReport] = useState<FamilyTaxReport | null>(null);
  const [summary, setSummary] = useState<TaxSummary | null>(null);
  const [cg, setCG] = useState<CapitalGainsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('family');
  const [reloadTick, setReloadTick] = useState(0);
  const [metaDone, setMetaDone] = useState(false);

  useEffect(() => {
    familyTaxApi.meta()
      .then(r => { setMeta(r.data); setFy(f => f || r.data.current_fy); })
      .catch(() => {})
      .finally(() => setMetaDone(true));
  }, []);

  useEffect(() => {
    if (!metaDone) return;
    let cancelled = false;
    Promise.all([
      familyTaxApi.report(fy || undefined).then(r => { if (!cancelled) setReport(r.data); }),
      getTaxSummary(fy || undefined, memberId).then(r => { if (!cancelled) setSummary(r.data); }),
      getCapitalGains(fy || undefined, memberId).then(r => { if (!cancelled) setCG(r.data); }),
    ])
      .then(() => { if (!cancelled) setError(''); })
      .catch(err => { if (!cancelled) setError(apiErrorMessage(err, 'Failed to load tax data')); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [viewAsUserId, fy, memberId, metaDone, reloadTick]);

  const fys = useMemo(() => fyOptions(meta?.supported_fys || report?.supported_fys, fy || report?.fy), [meta, report, fy]);
  const members = report?.members || [];

  if (loading && !report) return <PageSkeleton label="Loading" />;

  return (
    <div>
      <div className="page-header">
        <h1>Tax Center</h1>
        <div className="flex items-center gap-2">
          {(tab === 'deductions' || tab === 'gains') && members.length > 0 && (
            <select value={memberId} onChange={e => setMemberId(e.target.value)} aria-label="Family member">
              <option value="">Whole household</option>
              {members.map(m => <option key={m.profile_id} value={m.profile_id}>{m.name}</option>)}
            </select>
          )}
          <select value={fy || report?.fy || ''} onChange={e => setFy(e.target.value)} aria-label="Financial year">
            {fys.map(f => <option key={f} value={f}>FY {f}</option>)}
          </select>
        </div>
      </div>
      {error && <div className="card mb-4 text-danger">{error}</div>}

      <Tabs
        ariaLabel="Tax views"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'family', label: 'Family & regimes' },
          { value: 'advisor', label: 'Where to invest' },
          { value: 'deductions', label: 'Tax deductions' },
          { value: 'gains', label: 'Capital gains' },
        ]}
      />

      {tab === 'family' && report && <FamilyTab report={report} readOnly={isViewOnly} onSettingsChanged={() => setReloadTick(t => t + 1)} />}
      {tab === 'advisor' && report && (
        <AdvisorTab report={report} meta={meta} fy={fy || report.fy} readOnly={isViewOnly} onSettingsChanged={() => setReloadTick(t => t + 1)} />
      )}

      {tab === 'deductions' && summary && <DeductionsTab summary={summary} memberId={memberId} members={members} />}

      {tab === 'gains' && cg && <CapitalGainsTab cg={cg} />}
    </div>
  );
}
