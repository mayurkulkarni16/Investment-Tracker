package services

import (
	"strings"
	"testing"
	"time"

	"investment-tracker/models"
)

func npsStatementFixture() (*models.NPSAccount, models.ImportNPSStatementRequest) {
	const from, to = "2024-04-01", "2025-03-31"
	account := &models.NPSAccount{PRAN: "123456789012", AccountType: models.NPSTierI, CurrentValue: 2000}
	req := models.ImportNPSStatementRequest{
		PRAN: account.PRAN, AccountType: account.AccountType,
		NPSStatement: models.NPSStatement{
			PeriodFrom: from, PeriodTo: to,
			Holdings:     []models.NPSStatementHolding{{Scheme: models.NPSEquity, Value: 1100, Units: 100, NAV: 11}},
			Transactions: []models.NPSStatementTransaction{{Scheme: models.NPSEquity, Date: to, Description: "Closing Balance", Units: 100}},
		},
		Contributions: []models.AddNPSContributionRequest{
			{Date: "2024-07-12", Amount: 200, Type: "self"},
			{Date: "2024-07-12", Amount: 200, Type: "self"},
			{Date: "2024-07-12", Amount: 100, Type: "employer"},
		},
	}
	return account, req
}

func TestApplyNPSStatementPreservesValueAndMergesContributions(t *testing.T) {
	account, req := npsStatementFixture()
	day, _ := time.Parse(time.DateOnly, req.Contributions[0].Date)
	account.Contributions = []models.NPSContribution{{ContributionID: "manual", Date: day, Amount: 200, Type: "self", FY: "2024-25"}}
	account.TotalContribution, account.TotalSelfContribution = 200, 200

	if err := applyNPSStatement(account, req); err != nil {
		t.Fatal(err)
	}
	if account.CurrentValue != 2000 || account.TotalContribution != 500 || account.TotalSelfContribution != 400 || account.TotalEmployerContribution != 100 {
		t.Fatalf("unexpected value or contribution totals: %+v", account)
	}
	if len(account.Contributions) != 3 || account.Contributions[0].ContributionID != "manual" || account.Contributions[2].FY != "2024-25" {
		t.Fatalf("unexpected contributions: %+v", account.Contributions)
	}
	if len(account.Statements) != 1 || account.Statements[0].Holdings[0].Value != 1100 {
		t.Fatalf("statement not saved: %+v", account.Statements)
	}
	if err := applyNPSStatement(account, req); err == nil || !strings.Contains(err.Error(), "already been imported") {
		t.Fatalf("expected duplicate period rejection, got %v", err)
	}

	req.PeriodFrom = "2024-06-01"
	if err := applyNPSStatement(account, req); err != nil {
		t.Fatal(err)
	}
	if len(account.Statements) != 2 || len(account.Contributions) != 3 || account.TotalContribution != 500 {
		t.Fatalf("overlapping statement duplicated contributions: %+v", account)
	}
}

func TestApplyNPSStatementRejectsWrongAccountAndMismatchedBalance(t *testing.T) {
	account, req := npsStatementFixture()
	req.AccountType = models.NPSTierII
	if err := applyNPSStatement(account, req); err == nil || !strings.Contains(err.Error(), "PRAN and tier") {
		t.Fatalf("expected wrong tier rejection, got %v", err)
	}
	req.AccountType = models.NPSTierI
	req.Transactions[0].Units = 200
	if err := applyNPSStatement(account, req); err == nil || !strings.Contains(err.Error(), "closing balances") {
		t.Fatalf("expected closing balance mismatch, got %v", err)
	}
	if len(account.Statements) != 0 || len(account.Contributions) != 0 {
		t.Fatal("invalid import changed the account")
	}
}
