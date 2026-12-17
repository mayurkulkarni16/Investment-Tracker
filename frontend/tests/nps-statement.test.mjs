import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNPSStatementLines } from '../src/utils/npsStatementParser.ts';

const lines = [
  'NPS TRANSACTION STATEMENT',
  'April 01, 2024 to March 31, 2025',
  'NPS Transaction Statement for',
  'Tier I Account',
  'PRAN\t123456789012\tRegistration Date\t07-Dec-2022',
  'Investment Details - Scheme Wise Summary',
  'NPS TRUST - A/C EXAMPLE PENSION FUND',
  '₹2,06,391.66\t4,398.0683\t46.9278',
  'SCHEME E - TIER I POP',
  'NPS TRUST - A/C EXAMPLE PENSION FUND SCHEME C - TIER I DIRECT\t25,232.39\t977.3443\t25.8173',
  'Contribution/Redemption Details during the selected period',
  '13-Sep-\tFor August, 2024\tExample Bank\t0.00\t4,474.60\t4,474.60',
  '2024',
  '17-Jan-2025\tBy Voluntary Contributions\teNPS - Online\t17,000.00\t500.00\t17,500.00',
  '20-Feb-2025\tRedemption\t0.00\t0.00\t(100.00)',
  'Transaction Details',
  'NPS TRUST - A/C EXAMPLE PENSION FUND SCHEME E - TIER I POP',
  '01-Apr-2024\tOpening balance\t2,387.3076',
  '06-Apr-2024\tBilling for Q4, 2023-2024\t(24.81)\t35.4604\t(0.6996)',
  'To Switch out to EXAMPLE PENSION FUND',
  '03-Oct-2024\tSCHEME C - TIER I\t(270.61)\t40.0900\t(6.7502)',
  'On account of Rebalancing of Assets',
  '31-Mar-2025\tClosing Balance\t4,398.0683',
  'NPS TRUST - A/C EXAMPLE PENSION FUND SCHEME C - TIER I POP',
  'Transaction Details',
  '31-Mar-2025\tClosing Balance\t977.3443',
];

test('parses split dates, signed transactions and scheme holdings from a Protean statement', () => {
  const parsed = parseNPSStatementLines(lines);
  assert.deepEqual([parsed.pran, parsed.account_type, parsed.period_from, parsed.period_to], ['123456789012', 'tier_1', '2024-04-01', '2025-03-31']);
  assert.deepEqual(parsed.contributions, [
    { date: '2024-09-13', type: 'employer', amount: 4474.60 },
    { date: '2025-01-17', type: 'self', amount: 17000 },
    { date: '2025-01-17', type: 'employer', amount: 500 },
  ]);
  assert.deepEqual(parsed.holdings, [
    { scheme: 'E', variant: 'standard', value: 206391.66, units: 4398.0683, nav: 46.9278 },
    { scheme: 'C', variant: 'direct', value: 25232.39, units: 977.3443, nav: 25.8173 },
  ]);
  assert.deepEqual(parsed.transactions.slice(0, 3), [
    { scheme: 'E', date: '2024-04-01', description: 'Opening balance', units: 2387.3076 },
    { scheme: 'E', date: '2024-04-06', description: 'Billing for Q4, 2023-2024', amount: -24.81, nav: 35.4604, units: -0.6996 },
    { scheme: 'E', date: '2024-10-03', description: 'To Switch out to EXAMPLE PENSION FUND SCHEME C - TIER I On account of Rebalancing of Assets', amount: -270.61, nav: 40.09, units: -6.7502 },
  ]);
  assert.equal(parsed.transactions.at(-1).scheme, 'C');
});

test('rejects truncated or inconsistent financial rows rather than importing a partial balance', () => {
  assert.throws(() => parseNPSStatementLines(lines.slice(0, -1)), /closing balances/);
  assert.throws(() => parseNPSStatementLines(lines.map(line => line.replace('17,500.00', '17,501.00'))), /does not match its total/);
  assert.throws(() => parseNPSStatementLines(lines.map(line => line.replace('17-Jan-2025', '31-Feb-2025'))), /invalid date/);
  assert.throws(() => parseNPSStatementLines(['Not an NPS statement']), /recognize/);
});
