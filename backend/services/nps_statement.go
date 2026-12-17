package services

import (
	"context"
	"math"
	"slices"
	"strings"
	"time"

	"investment-tracker/models"

	"github.com/google/uuid"
)

func (s *NPSService) ImportStatement(ctx context.Context, id string, req models.ImportNPSStatementRequest) (*models.NPSAccount, error) {
	account, err := s.GetByID(ctx, id)
	if err != nil {
		return nil, err
	}
	if err := applyNPSStatement(account, req); err != nil {
		return nil, err
	}
	if err := s.repo.Update(ctx, account); err != nil {
		return nil, err
	}
	s.computeDerived(account)
	account.XIRR = ComputeNPSXIRR(account)
	return account, nil
}

func applyNPSStatement(account *models.NPSAccount, req models.ImportNPSStatementRequest) error {
	if req.PRAN == "" || strings.TrimSpace(account.PRAN) != req.PRAN || account.AccountType != req.AccountType {
		return invalidf("the PDF's PRAN and tier must match the selected NPS account")
	}
	from, fromErr := time.Parse(time.DateOnly, req.PeriodFrom)
	to, toErr := time.Parse(time.DateOnly, req.PeriodTo)
	if fromErr != nil || toErr != nil || to.Before(from) {
		return invalidf("invalid NPS statement period")
	}
	inPeriod := func(date string) (time.Time, bool) {
		day, err := time.Parse(time.DateOnly, date)
		return day, err == nil && !day.Before(from) && !day.After(to)
	}
	if len(req.Holdings) == 0 || len(req.Transactions) == 0 {
		return invalidf("the statement must contain scheme holdings and transactions")
	}
	validNumber := func(n float64) bool { return math.Abs(n) <= 1e12 }
	holdings := make(map[models.NPSFundChoice]float64)
	for _, row := range req.Holdings {
		switch row.Scheme {
		case models.NPSEquity, models.NPSCorporateBond, models.NPSGovtSecurities, models.NPSAlternate:
		default:
			return invalidf("unsupported NPS scheme")
		}
		switch row.Variant {
		case "", "standard", "direct", "gs":
		default:
			return invalidf("unsupported NPS scheme variant")
		}
		if _, exists := holdings[row.Scheme]; exists {
			return invalidf("multiple holdings for the same scheme are not supported")
		}
		if !validNumber(row.Value) || !validNumber(row.Units) || !validNumber(row.NAV) || row.Value < 0 || row.Units < 0 || row.NAV < 0 {
			return invalidf("invalid NPS scheme holding")
		}
		holdings[row.Scheme] = row.Units
	}
	closed := make(map[models.NPSFundChoice]bool)
	for _, row := range req.Transactions {
		_, validDate := inPeriod(row.Date)
		description := strings.ToLower(strings.Join(strings.Fields(row.Description), " "))
		units, hasHolding := holdings[row.Scheme]
		switch row.Scheme {
		case models.NPSEquity, models.NPSCorporateBond, models.NPSGovtSecurities, models.NPSAlternate:
		default:
			return invalidf("unsupported NPS transaction scheme")
		}
		if !validDate || description == "" || !validNumber(row.Units) {
			return invalidf("invalid NPS scheme transaction")
		}
		if description == "opening balance" || description == "closing balance" {
			if row.Amount != nil || row.NAV != nil || row.Units < 0 {
				return invalidf("invalid NPS unit balance")
			}
			if hasHolding && description == "closing balance" && row.Date == req.PeriodTo && math.Abs(row.Units-units) < 0.0001 {
				closed[row.Scheme] = true
			}
		} else if row.Amount == nil || row.NAV == nil || !validNumber(*row.Amount) || !validNumber(*row.NAV) || *row.NAV < 0 {
			return invalidf("invalid NPS scheme transaction amount or NAV")
		}
	}
	if len(closed) != len(holdings) {
		return invalidf("scheme holdings do not match the statement's closing balances")
	}

	type contributionKey struct {
		date, kind string
		cents      int64
	}
	key := func(date, kind string, amount float64) contributionKey {
		return contributionKey{date, kind, int64(math.Round(amount * 100))}
	}
	existing := make(map[contributionKey]int)
	for _, c := range account.Contributions {
		existing[key(c.Date.Format(time.DateOnly), c.Type, c.Amount)]++
	}
	var additions []models.NPSContribution
	for _, c := range req.Contributions {
		date, validDate := inPeriod(c.Date)
		if !validDate || !validNumber(c.Amount) || c.Amount < 0.01 || (c.Type != "self" && c.Type != "employer") {
			return invalidf("invalid NPS contribution in statement")
		}
		k := key(c.Date, c.Type, c.Amount)
		if existing[k] > 0 {
			existing[k]--
			continue
		}
		additions = append(additions, models.NPSContribution{
			ContributionID: uuid.NewString(), Date: date, Amount: c.Amount, Type: c.Type, FY: getFY(date),
		})
	}

	for _, statement := range account.Statements {
		if statement.PeriodFrom == req.PeriodFrom && statement.PeriodTo == req.PeriodTo {
			return invalidf("a statement for this period has already been imported")
		}
	}
	account.Statements = append(account.Statements, req.NPSStatement)
	slices.SortStableFunc(account.Statements, func(a, b models.NPSStatement) int {
		return strings.Compare(b.PeriodTo, a.PeriodTo)
	})
	for _, c := range additions {
		account.Contributions = append(account.Contributions, c)
		account.TotalContribution += c.Amount
		if c.Type == "employer" {
			account.TotalEmployerContribution += c.Amount
		} else {
			account.TotalSelfContribution += c.Amount
		}
	}
	return nil
}
