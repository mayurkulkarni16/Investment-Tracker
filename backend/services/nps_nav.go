package services

import (
	"context"
	"errors"
	"time"

	"investment-tracker/models"
)

type npsNAVSource interface {
	LatestNAVs() ([]NPSNAVRow, error)
}

var errNoNPSStatement = errors.New("import a statement first; NAV refresh needs the units it lists")

// RefreshNAV revalues one account from the latest published NAVs.
func (s *NPSService) RefreshNAV(ctx context.Context, id string) (*models.NPSAccount, error) {
	objID, err := parseObjectID(id)
	if err != nil {
		return nil, err
	}
	account, err := s.repo.GetByID(ctx, objID)
	if err != nil {
		return nil, err
	}
	if err := s.refreshAccountNAV(ctx, account, time.Now()); err != nil {
		if errors.Is(err, errNoNPSStatement) {
			return nil, invalidf("%s", err.Error())
		}
		return nil, err
	}
	s.computeDerived(account)
	account.XIRR = ComputeNPSXIRR(account)
	return account, nil
}

// RefreshAllNAVs revalues userID's accounts, or every user's when userID is empty.
func (s *NPSService) RefreshAllNAVs(ctx context.Context, userID string) ([]models.NPSNAVRefreshResult, error) {
	return s.refreshNAVs(ctx, userID, 0)
}

// RefreshStaleNAVs revalues only accounts not valued within maxAge.
func (s *NPSService) RefreshStaleNAVs(ctx context.Context, maxAge time.Duration) ([]models.NPSNAVRefreshResult, error) {
	return s.refreshNAVs(ctx, "", maxAge)
}

func (s *NPSService) refreshNAVs(ctx context.Context, userID string, maxAge time.Duration) ([]models.NPSNAVRefreshResult, error) {
	accounts, err := s.repo.GetAll(ctx, userID)
	if err != nil {
		return nil, err
	}
	results := make([]models.NPSNAVRefreshResult, 0, len(accounts))
	now := time.Now()
	for i := range accounts {
		a := &accounts[i]
		result := models.NPSNAVRefreshResult{AccountID: a.ID.Hex(), Status: "updated"}
		if maxAge > 0 && a.NAVValuation != nil && now.Sub(a.NAVValuation.UpdatedAt) < maxAge {
			continue
		}
		if err := s.refreshAccountNAV(ctx, a, now); errors.Is(err, errNoNPSStatement) {
			result.Status, result.Message = "skipped", err.Error()
		} else if err != nil {
			result.Status, result.Message = "failed", err.Error()
		}
		results = append(results, result)
	}
	return results, nil
}

func (s *NPSService) refreshAccountNAV(ctx context.Context, account *models.NPSAccount, now time.Time) error {
	if len(account.Statements) == 0 {
		return errNoNPSStatement
	}
	if s.navSource == nil {
		return errors.New("NPS NAV source is not configured")
	}
	rows, err := s.navSource.LatestNAVs()
	if err != nil {
		return err
	}
	valuation, err := valueNPSAccount(account, rows, now)
	if err != nil {
		return err
	}
	account.NAVValuation = valuation
	account.CurrentValue = round2(valuation.HoldingsValue + valuation.ContributionsAfter)
	return s.repo.Update(ctx, account)
}

// valueNPSAccount prices the units in the latest imported statement at the
// latest NAVs and adds contributions recorded after that statement at cost,
// since their units are not known until a newer statement is imported.
func valueNPSAccount(account *models.NPSAccount, rows []NPSNAVRow, now time.Time) (*models.NPSNAVValuation, error) {
	if len(account.Statements) == 0 {
		return nil, errNoNPSStatement
	}
	statement := account.Statements[0]
	for _, st := range account.Statements[1:] {
		if st.PeriodTo > statement.PeriodTo {
			statement = st
		}
	}
	tier := map[models.NPSAccountType]string{models.NPSTierI: "I", models.NPSTierII: "II"}[account.AccountType]
	if tier == "" {
		return nil, invalidf("unknown NPS account tier")
	}
	pfm, err := matchPFM(account.FundManager, rows)
	if err != nil {
		return nil, err
	}

	valuation := &models.NPSNAVValuation{UnitsAsOf: statement.PeriodTo, UpdatedAt: now}
	for _, h := range statement.Holdings {
		if h.Units <= 0 {
			continue
		}
		variant := h.Variant
		if variant == "" {
			variant = "standard"
		}
		row, ok := findSchemeNAV(rows, pfm, string(h.Scheme), tier, variant)
		if !ok {
			return nil, invalidf("no published NAV found for %s scheme %s - Tier %s (%s)", pfm, h.Scheme, tier, variant)
		}
		value := round2(h.Units * row.NAV)
		valuation.Schemes = append(valuation.Schemes, models.NPSSchemeValuation{
			Scheme: h.Scheme, SchemeID: row.SchemeID, SchemeName: row.SchemeName, Units: h.Units, NAV: row.NAV, Value: value,
		})
		valuation.HoldingsValue += value
		if valuation.NAVDate == "" || row.Date < valuation.NAVDate {
			valuation.NAVDate = row.Date
		}
	}
	if len(valuation.Schemes) == 0 {
		return nil, invalidf("the latest statement has no units to value")
	}
	for _, c := range account.Contributions {
		if c.Date.Format(time.DateOnly) > statement.PeriodTo {
			valuation.ContributionsAfter += c.Amount
		}
	}
	valuation.HoldingsValue = round2(valuation.HoldingsValue)
	valuation.ContributionsAfter = round2(valuation.ContributionsAfter)
	return valuation, nil
}
