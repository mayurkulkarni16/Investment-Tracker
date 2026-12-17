import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStatementPlan, disbursedUpTo, parseLoanStatementLines, planToImportRequest } from '../src/utils/loanStatementParser.ts';

// Synthetic statement in the layout the PDF reader produces: one visual row per line, cells tab-separated.
const lines = [
  'Loan Account Number :\t123456789',
  'STATEMENT\tOF\tACCOUNT\tFOR\tTHE\tPERIOD\t01-APR-2025\tTO\t31-MAR-2026',
  'LOAN\tAMOUNT\t:\t6000000\tROI :\t08.00% CURRENT EMI :\t30824',
  'DISBURSEMENT\tUPTO DATE:\t4500000\tDISBURSEMENT FOR THE YEAR :\t4500000',
  'Acc\tDt\tDoc No\tPM\tDescription\tAmount\tEff\tDt',
  '20-SEP-2025\t11112222\tW\tPRE EMI\t7233\t20-SEP-2025',
  '06-NOV-2025\t22223333\tA\tE M I\t23155\t05-NOV-2025',
  '06-DEC-2025\t33334444\tA\tE M I\t23155\t05-DEC-2025',
  '06-DEC-2025\t33334444\tA\tPRE EMI\t4603\t05-DEC-2025',
  '08-DEC-2025\t44445555\tA\tEMI BOUNCE CHARGES\t(590)\t08-DEC-2025',
];

const tranche = (id, n, date, amount, pre) => ({ disbursement_id: id, tranche: n, date: `${date}T00:00:00Z`, amount, pre_emi_amount: pre, pre_emi_days: 0, days_in_month: 30, notes: '' });
// T1 was entered as the running total (45L) instead of the 30L tranche.
const loan = () => ({
  interest_rate: 7.5, initial_interest_rate: 8, emi_amount: 30824,
  disbursements: [tranche('t1', 1, '2025-09-20', 4500000, 10849), tranche('t2', 2, '2025-11-10', 1000000, 4603), tranche('t3', 3, '2026-01-31', 500000, 103)],
  pre_emis_paid: [{ disbursement_id: 't1', interest_rate: 8 }, { disbursement_id: 't2', interest_rate: 8 }],
  rate_change_history: [{ effective_date: '2026-01-01T00:00:00Z', old_rate: 8, new_rate: 7.5, new_emi: 30824 }],
  prepayments: [],
  emis_paid: [
    { emi_id: 'oct', month: '2025-10', emi_amount: 20000, paid_date: '2025-10-05T00:00:00Z' },
    { emi_id: 'nov', month: '2025-11', emi_amount: 34732, paid_date: '2025-11-05T00:00:00Z' },
  ],
});

test('reads the header and transaction rows from a tabbed statement', () => {
  const s = parseLoanStatementLines(lines);
  assert.deepEqual(
    [s.accountNumber, s.periodFrom, s.periodTo, s.sanctionedAmount, s.interestRate, s.currentEMI, s.disbursedToDate],
    ['123456789', '2025-04-01', '2026-03-31', 6000000, 8, 30824, 4500000],
  );
  assert.deepEqual(s.rows.map(r => [r.date, r.kind, r.amount, r.description, r.negative]), [
    ['2025-09-20', 'pre_emi', 7233, 'PRE EMI', false],
    ['2025-11-05', 'emi', 23155, 'E M I', false],
    ['2025-12-05', 'emi', 23155, 'E M I', false],
    ['2025-12-05', 'pre_emi', 4603, 'PRE EMI', false],
    ['2025-12-08', 'other', 590, 'EMI BOUNCE CHARGES', true],
  ]);
});

test('also reads space-separated rows with formatted amounts', () => {
  const s = parseLoanStatementLines(['06-NOV-2025 22223333 A E M I 23,155.00 05-NOV-2025', '07-NOV-2025 PART PAYMENT 1,00,000 07-NOV-2025']);
  assert.deepEqual(s.rows.map(r => [r.date, r.kind, r.amount, r.description]), [
    ['2025-11-05', 'emi', 23155, 'E M I'],
    ['2025-11-07', 'prepayment', 100000, 'PART PAYMENT'],
  ]);
});

test('plans updates, new EMIs, pre-EMI matches and an exact tranche fix', () => {
  const l = loan();
  const plan = buildStatementPlan(parseLoanStatementLines(lines), l);
  assert.deepEqual(plan.rows.map(r => [r.row.date, r.row.kind, r.status, r.include, r.disbursementId ?? r.month]), [
    ['2025-09-20', 'pre_emi', 'update', true, 't1'],
    ['2025-11-05', 'emi', 'update', true, '2025-11'],
    ['2025-12-05', 'emi', 'new', true, '2025-12'],
    ['2025-12-05', 'pre_emi', 'update', true, 't2'],
    ['2025-12-08', 'other', 'ignored', false, undefined],
  ]);
  // Only T1's pre-EMI disagrees, so disbursed-to-date minus the other tranches gives its exact amount.
  assert.deepEqual(plan.trancheFixes.map(f => [f.disbursementId, f.current, f.suggested, f.include]), [['t1', 4500000, 3000000, true]]);
  assert.equal(disbursedUpTo(l, '2026-03-31', plan.trancheFixes), 4500000);
  // October is in the statement period but not on the statement: offered for deletion, off by default.
  assert.deepEqual(plan.staleEMIs, [{ emiId: 'oct', month: '2025-10', amount: 20000, include: false }]);

  plan.staleEMIs[0].include = true;
  assert.deepEqual(planToImportRequest(plan), {
    emis: [{ month: '2025-11', paid_date: '2025-11-05', amount: 23155 }, { month: '2025-12', paid_date: '2025-12-05', amount: 23155 }],
    pre_emis: [{ disbursement_id: 't1', amount: 7233, paid_date: '2025-09-20' }, { disbursement_id: 't2', amount: 4603, paid_date: '2025-12-05' }],
    disbursements: [],
    disbursement_updates: [{ disbursement_id: 't1', amount: 3000000 }],
    prepayments: [],
    delete_emi_ids: ['oct'],
    delete_disbursement_ids: [],
  });
});

test('a statement that is already applied plans no changes', () => {
  const l = loan();
  l.disbursements[0] = { ...l.disbursements[0], amount: 3000000, pre_emi_amount: 7233 };
  l.disbursements[1] = { ...l.disbursements[1], pre_emi_paid_date: '2025-12-05T00:00:00Z' };
  l.emis_paid = [
    { emi_id: 'nov', month: '2025-11', emi_amount: 23155, paid_date: '2025-11-05T00:00:00Z' },
    { emi_id: 'dec', month: '2025-12', emi_amount: 23155, paid_date: '2025-12-05T00:00:00Z' },
  ];
  const plan = buildStatementPlan(parseLoanStatementLines(lines), l);
  assert.deepEqual(plan.rows.map(r => r.status), ['duplicate', 'duplicate', 'duplicate', 'duplicate', 'ignored']);
  assert.equal(plan.trancheFixes.length, 0);
  const req = planToImportRequest(plan);
  assert.equal(req.emis.length + req.pre_emis.length + req.disbursement_updates.length, 0);
});
