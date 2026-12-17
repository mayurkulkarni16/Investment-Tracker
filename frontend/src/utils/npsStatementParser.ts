import type { ImportNPSStatementRequest, NPSSchemeVariant, NPSStatement } from '../types/nps';

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const shortDate = /^(\d{1,2})\s*-\s*([a-z]{3})\s*-\s*(\d{4})\b\s*/i;
const number = String.raw`(?:\(\s*[\d,]+(?:\.\d+)?\s*\)|[+-]?[\d,]+(?:\.\d+)?)`;
const threeNumbers = String.raw`(?:^|\s)(${number})\s+(${number})\s+(${number})`;
const lastThree = new RegExp(`${threeNumbers}$`);
const beforeScheme = new RegExp(`${threeNumbers}\\s+SCHEME\\b`, 'i');
const lastOne = new RegExp(String.raw`(?:^|\s)(${number})$`);
const schemePattern = /\bSCHEME\s+([ECGA])\s*[-–]?\s*TIER\b/i;

function isoDate(day: string, month: string, year: string) {
  const iso = `${year}-${String(months.indexOf(month.slice(0, 3).toLowerCase()) + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== iso) {
    throw new Error('The NPS statement contains an invalid date.');
  }
  return iso;
}

function amount(text: string) {
  return Number(text.replace(/[,\s)]/g, '').replace('(', '-'));
}

export function parseNPSStatementLines(input: string[]): ImportNPSStatementRequest {
  const lines = input.map(line => line.replace(/₹/g, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const text = lines.join(' ');
  const pran = text.match(/\bPRAN\s*:?\s*(\d{12})\b/i)?.[1];
  const tier = text.match(/\bNPS Transaction Statement for\s+Tier\s+(II|I|2|1)\s+Account\b/i)?.[1].toUpperCase();
  const period = text.match(/\b([a-z]+)\s+(\d{1,2}),?\s+(\d{4})\s+to\s+([a-z]+)\s+(\d{1,2}),?\s+(\d{4})\b/i);
  if (!pran || !tier || !period || !/Investment Details\s*[-–]\s*Scheme Wise Summary/i.test(text)) {
    throw new Error('Could not recognize a text-based Protean NPS transaction statement.');
  }
  const period_from = isoDate(period[2], period[1], period[3]);
  const period_to = isoDate(period[5], period[4], period[6]);
  if (period_from > period_to) throw new Error('The statement period is invalid.');

  const holdings: NPSStatement['holdings'] = [];
  const transactions: NPSStatement['transactions'] = [];
  const contributions: ImportNPSStatementRequest['contributions'] = [];
  let section = '';
  let scheme = '';
  let pendingHolding = '';
  let descriptionLead = '';
  let wrappedSwitch: NPSStatement['transactions'][number] | undefined;
  let sawContributions = false;
  let sawTransactions = false;

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (/Investment Details\s*[-–]\s*Scheme Wise Summary/i.test(line)) {
      section = 'holdings';
      continue;
    }
    if (/Contribution\s*\/\s*Redemption Details/i.test(line)) {
      section = 'contributions';
      sawContributions = true;
      continue;
    }
    if (/^Transaction Details\b/i.test(line)) {
      section = 'transactions';
      sawTransactions = true;
      wrappedSwitch = undefined;
      continue;
    }
    if (/^Changes made during|^In case of debit of units|^Click here/i.test(line)) {
      if (section === 'holdings') section = '';
      continue;
    }

    if (section === 'holdings') {
      if (/^(?:NPS TRUST\b|SCHEME [ECGA]\b)/i.test(line) || pendingHolding) {
        pendingHolding = `${pendingHolding} ${line}`.trim();
        const code = pendingHolding.match(schemePattern);
        // A wrapped scheme label can be printed after the three numeric cells.
        const numbers = pendingHolding.match(lastThree) ?? pendingHolding.match(beforeScheme);
        if (code && numbers) {
          const variant = (pendingHolding.match(/\bTIER\s+(?:II|I)\s+(DIRECT|GS)\b/i)?.[1] ?? 'standard').toLowerCase() as NPSSchemeVariant;
          holdings.push({ scheme: code[1].toUpperCase(), variant, value: amount(numbers[1]), units: amount(numbers[2]), nav: amount(numbers[3]) });
          pendingHolding = '';
        }
      }
      continue;
    }

    if (section === 'transactions' && /^(?:NPS TRUST\b|SCHEME [ECGA]\b)/i.test(line)) {
      const code = (line.match(schemePattern) ?? `${line} ${lines[i + 1] ?? ''}`.match(schemePattern));
      if (code) scheme = code[1].toUpperCase();
      descriptionLead = '';
      wrappedSwitch = undefined;
      continue;
    }
    if (section !== 'contributions' && section !== 'transactions') continue;

    const split = !shortDate.test(line) && line.match(/^(\d{1,2}\s*-\s*[a-z]{3}\s*-)\s*(.*)$/i);
    const year = lines[i + 1]?.match(/^(\d{4})(?:\s+|$)(.*)$/);
    if (split && year) {
      line = `${split[1]}${year[1]} ${split[2]} ${year[2]}`.replace(/\s+/g, ' ').trim();
      i++;
    }
    const dated = line.match(shortDate);
    if (!dated) {
      if (section === 'transactions' && /^(?:To|By)\s+Switch\b/i.test(line)) {
        descriptionLead = line;
        wrappedSwitch = undefined;
      } else if (wrappedSwitch && /^(?:on account|rebalancing|requirement\b|regulatory\b)/i.test(line)) {
        wrappedSwitch.description += ` ${line}`;
      }
      continue;
    }
    wrappedSwitch = undefined;
    const date = isoDate(dated[1], dated[2], dated[3]);
    if (date < period_from || date > period_to) throw new Error('A row falls outside the statement period.');
    const body = line.slice(dated[0].length);
    const numbers = body.match(lastThree);

    if (section === 'contributions') {
      if (!numbers) {
        if (/\b(?:redemption|withdrawal)\b/i.test(body)) continue;
        throw new Error('Could not read all contribution rows in this statement.');
      }
      const [self, employer, total] = numbers.slice(1).map(amount);
      if (total < 0 || /\b(?:redemption|withdrawal)\b/i.test(body)) continue;
      if (self < 0 || employer < 0 || Math.abs(self + employer - total) > 0.011) {
        throw new Error('A contribution row does not match its total.');
      }
      if (self > 0) contributions.push({ date, amount: self, type: 'self' });
      if (employer > 0) contributions.push({ date, amount: employer, type: 'employer' });
    } else {
      if (!scheme) throw new Error('Could not identify the scheme for a transaction.');
      if (numbers) {
        const description = `${descriptionLead} ${body.slice(0, numbers.index)}`.trim();
        const transaction = { scheme, date, description, amount: amount(numbers[1]), nav: amount(numbers[2]), units: amount(numbers[3]) };
        transactions.push(transaction);
        if (/^(?:To|By)\s+Switch\b/i.test(description)) wrappedSwitch = transaction;
      } else {
        const units = body.match(lastOne);
        if (!units || !/\b(?:opening|closing)\s+balance\b/i.test(body)) {
          throw new Error('Could not read all scheme transaction rows in this statement.');
        }
        transactions.push({ scheme, date, description: body.slice(0, units.index).trim(), units: amount(units[1]) });
      }
      descriptionLead = '';
    }
  }

  if (!holdings.length || !sawContributions || !sawTransactions || !transactions.length
      || new Set(holdings.map(h => h.scheme)).size !== holdings.length
      || holdings.some(h => !transactions.some(t => t.scheme === h.scheme && t.date === period_to && /^closing\s+balance$/i.test(t.description) && Math.abs(t.units - h.units) < 0.0001))) {
    throw new Error('Could not reconcile the scheme holdings with the closing balances. Use the complete statement PDF.');
  }
  if (!contributions.length && transactions.some(t => /\b(?:by contribution|voluntary contributions)\b/i.test(t.description))) {
    throw new Error('Could not find the contribution totals for this statement.');
  }
  return { pran, account_type: tier === 'I' || tier === '1' ? 'tier_1' : 'tier_2', period_from, period_to, holdings, contributions, transactions };
}
