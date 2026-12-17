package services

import (
	"testing"
	"time"

	"investment-tracker/models"
)

func hlEMI(month string, paid time.Time, override float64) models.EMIEntry {
	return models.EMIEntry{EMIID: "emi-" + month, Month: month, DueDate: paid, PaidDate: &paid, AmountOverride: override}
}

func hlTranche(id string, day time.Time, amount float64) models.DisbursementEntry {
	return models.DisbursementEntry{DisbursementID: id, Date: day, Amount: amount}
}

// constructionLoan: 30L disbursed 20 Sep 2025, first EMI 5 Nov 2025, 8% for 300 months, then
// 10L on 10 Nov, a cut to 7.5% from 1 Jan 2026 and 5L on 31 Jan 2026. Entries are stored out of
// order, the way back-dated entries arrive.
func constructionLoan() *models.HomeLoan {
	return &models.HomeLoan{
		InterestRate: 8, InitialInterestRate: 8, TenureMonths: 300, IsUnderConstruction: true,
		EMIStartDate: date(2025, time.November, 5), DisbursementDate: date(2025, time.September, 20),
		Disbursements: []models.DisbursementEntry{
			hlTranche("t3", date(2026, time.January, 31), 500000),
			hlTranche("t1", date(2025, time.September, 20), 3000000),
			hlTranche("t2", date(2025, time.November, 10), 1000000),
		},
		RateChangeHistory: []models.RateChangeEntry{{RateChangeID: "rc1", EffectiveDate: date(2026, time.January, 1), NewRate: 7.5}},
		EMIsPaid: []models.EMIEntry{
			hlEMI("2026-03", date(2026, time.March, 5), 0),
			hlEMI("2026-01", date(2026, time.January, 5), 0),
			hlEMI("2026-02", date(2026, time.February, 5), 0),
			hlEMI("2025-12", date(2025, time.December, 5), 0),
			hlEMI("2025-11", date(2025, time.November, 5), 0),
		},
	}
}

func TestReplayHomeLoanComputesEachEntryAtItsOwnDate(t *testing.T) {
	loan := constructionLoan()
	replayHomeLoan(loan, date(2026, time.March, 20))

	// Nov/Dec on T1 only; Jan recalculated after T2 joins (period Dec, 8%); Feb unchanged by the
	// rate cut; Mar recalculated after T3 joins at 7.5%, always over the full 300 months.
	want := []struct {
		month                    string
		emi, interest, principal float64
	}{
		{"2025-11", 23155, 20000, 3155},
		{"2025-12", 23155, 19978.97, 3176.03},
		{"2026-01", 30824, 26624.46, 4199.54},
		{"2026-02", 30824, 24934.18, 5889.82},
		{"2026-03", 33134, 28022.37, 5111.63},
	}
	if len(loan.EMIsPaid) != len(want) {
		t.Fatalf("got %d EMIs, want %d", len(loan.EMIsPaid), len(want))
	}
	for i, w := range want {
		e := loan.EMIsPaid[i]
		if e.Month != w.month || e.EMIAmount != w.emi || e.InterestPortion != w.interest || e.PrincipalPortion != w.principal {
			t.Errorf("EMI %d = %s %.2f (int %.2f, prin %.2f), want %s %.2f (int %.2f, prin %.2f)",
				i, e.Month, e.EMIAmount, e.InterestPortion, e.PrincipalPortion, w.month, w.emi, w.interest, w.principal)
		}
	}

	// T1 is disbursed two months before its first EMI, so its broken period is pre-EMI too.
	// T3's pre-EMI uses the 7.5% in force on 31 Jan, not the rate at the time it was entered.
	for i, w := range []struct {
		id     string
		amount float64
	}{{"t1", 7233}, {"t2", 4603}, {"t3", 103}} {
		d := loan.Disbursements[i]
		if d.DisbursementID != w.id || d.Tranche != i+1 || d.PreEMIAmount != w.amount {
			t.Errorf("tranche %d = %s T%d pre-EMI %.0f, want %s T%d pre-EMI %.0f", i, d.DisbursementID, d.Tranche, d.PreEMIAmount, w.id, i+1, w.amount)
		}
	}
	if got := loan.RateChangeHistory[0]; got.OldRate != 8 || got.NewEMI != 30824 {
		t.Errorf("rate change = old %.2f new EMI %.0f, want old 8 new EMI 30824 (EMI kept)", got.OldRate, got.NewEMI)
	}
	if loan.OutstandingPrincipal != 4478467.98 || loan.DisbursedAmount != 4500000 {
		t.Errorf("outstanding %.2f disbursed %.2f, want 4478467.98 and 4500000", loan.OutstandingPrincipal, loan.DisbursedAmount)
	}
	if loan.InterestRate != 7.5 || loan.TotalPreEMIPaid != 11939 {
		t.Errorf("rate %.2f total pre-EMI %.2f, want 7.5 and 11939", loan.InterestRate, loan.TotalPreEMIPaid)
	}
}

func TestReplayHomeLoanNextEMIIncludesTranchesOnlyAfterTheirFirstMonth(t *testing.T) {
	loan := constructionLoan()
	loan.Disbursements = append(loan.Disbursements, hlTranche("t4", date(2026, time.March, 10), 500000))

	// April's EMI pays March interest, which T4 covers through pre-EMI.
	replayHomeLoan(loan, date(2026, time.March, 20))
	if loan.EMIAmount != 33134 || loan.RemainingTenureMonths != 300 {
		t.Errorf("before T4 joins: EMI %.0f remaining %d, want 33134 and 300", loan.EMIAmount, loan.RemainingTenureMonths)
	}

	// May's EMI includes T4 even if April's EMI hasn't been recorded.
	replayHomeLoan(loan, date(2026, time.April, 20))
	if loan.EMIAmount != 36791 {
		t.Errorf("after T4 joins: EMI %.0f, want 36791", loan.EMIAmount)
	}
}

func TestReplayHomeLoanEMIOverrideCarriesForward(t *testing.T) {
	loan := &models.HomeLoan{
		InterestRate: 9, TenureMonths: 240, DisbursedAmount: 2000000,
		EMIStartDate: date(2026, time.February, 5), DisbursementDate: date(2026, time.January, 10),
		EMIsPaid: []models.EMIEntry{
			hlEMI("2026-02", date(2026, time.February, 5), 0),
			hlEMI("2026-03", date(2026, time.March, 5), 18000),
			hlEMI("2026-04", date(2026, time.April, 5), 0),
		},
	}
	replayHomeLoan(loan, date(2026, time.April, 20))

	got := []float64{loan.EMIsPaid[0].EMIAmount, loan.EMIsPaid[1].EMIAmount, loan.EMIsPaid[2].EMIAmount, loan.EMIAmount}
	if got[0] != 17995 || got[1] != 18000 || got[2] != 18000 || got[3] != 18000 {
		t.Errorf("EMIs %v, want [17995 18000 18000 18000]", got)
	}
	if loan.OutstandingPrincipal != 1990937.41 || len(loan.PreEMIsPaid) != 0 {
		t.Errorf("outstanding %.2f pre-EMIs %d, want 1990937.41 and none", loan.OutstandingPrincipal, len(loan.PreEMIsPaid))
	}
}

func TestReplayHomeLoanFirstTrancheInFirstEMIPeriodHasNoPreEMI(t *testing.T) {
	loan := &models.HomeLoan{
		InterestRate: 8, TenureMonths: 240, IsUnderConstruction: true,
		EMIStartDate:  date(2025, time.November, 5),
		Disbursements: []models.DisbursementEntry{hlTranche("t1", date(2025, time.October, 10), 2500000)},
		EMIsPaid:      []models.EMIEntry{hlEMI("2025-11", date(2025, time.November, 5), 0)},
	}
	replayHomeLoan(loan, date(2025, time.November, 20))

	if loan.Disbursements[0].PreEMIAmount != 0 || len(loan.PreEMIsPaid) != 0 {
		t.Errorf("pre-EMI %.2f (%d entries), want none", loan.Disbursements[0].PreEMIAmount, len(loan.PreEMIsPaid))
	}
	if e := loan.EMIsPaid[0]; e.EMIAmount != 20912 || e.InterestPortion != 16666.67 {
		t.Errorf("first EMI %.0f interest %.2f, want 20912 and 16666.67", e.EMIAmount, e.InterestPortion)
	}
}

func TestReplayHomeLoanStatusFollowsForeclosure(t *testing.T) {
	loan := constructionLoan()
	loan.Prepayments = []models.Prepayment{{PrepaymentID: "p1", Date: date(2026, time.March, 10), Amount: 4478467.98, Type: models.PrepaymentForeclosure}}
	replayHomeLoan(loan, date(2026, time.March, 20))
	if loan.Status != models.LoanForeclosed || loan.OutstandingPrincipal != 0 || loan.RemainingTenureMonths != 0 {
		t.Fatalf("status %s outstanding %.2f remaining %d, want foreclosed, 0, 0", loan.Status, loan.OutstandingPrincipal, loan.RemainingTenureMonths)
	}

	loan.Prepayments = nil
	replayHomeLoan(loan, date(2026, time.March, 20))
	if loan.Status != models.LoanActive || loan.OutstandingPrincipal != 4478467.98 {
		t.Errorf("after deleting the foreclosure: status %s outstanding %.2f, want active and 4478467.98", loan.Status, loan.OutstandingPrincipal)
	}
}

func TestApplyStatementImportMergesAndSkipsDuplicates(t *testing.T) {
	loan := constructionLoan()
	loan.Disbursements[1].Amount = 4500000 // T1 entered as the running total instead of the tranche
	loan.EMIsPaid = []models.EMIEntry{hlEMI("2025-11", date(2025, time.November, 5), 0)}
	replayHomeLoan(loan, date(2026, time.March, 20))

	req := models.ImportStatementRequest{
		DisbursementUpdates: []models.ImportDisbursementUpdate{{DisbursementID: "t1", Amount: 3000000}},
		PreEMIs:             []models.ImportPreEMIRow{{DisbursementID: "t1", Amount: 7233, PaidDate: "2025-09-20"}},
		EMIs: []models.HomeLoanEMIRequest{
			{Month: "2025-11", PaidDate: "2025-11-05", Amount: 23155},
			{Month: "2025-12", PaidDate: "2025-12-05", Amount: 23155},
		},
	}
	summary, err := applyStatementImport(loan, req)
	if err != nil {
		t.Fatal(err)
	}
	want := models.ImportStatementSummary{DisbursementsUpdated: 1, PreEMIsApplied: 1, EMIsUpdated: 1, EMIsAdded: 1}
	if summary != want {
		t.Errorf("first import summary %+v, want %+v", summary, want)
	}
	replayHomeLoan(loan, date(2026, time.March, 20))
	if len(loan.EMIsPaid) != 2 || loan.EMIsPaid[0].EMIAmount != 23155 || loan.EMIsPaid[0].InterestPortion != 20000 {
		t.Fatalf("EMIs after import %+v, want Nov at 23155 with 20000 interest on the corrected T1", loan.EMIsPaid)
	}
	if p := loan.Disbursements[0]; p.PreEMIAmount != 7233 || p.PreEMIPaidDate == nil {
		t.Errorf("T1 pre-EMI %.0f paid %v, want 7233 with a paid date", p.PreEMIAmount, p.PreEMIPaidDate)
	}

	summary, err = applyStatementImport(loan, req)
	if err != nil {
		t.Fatal(err)
	}
	want = models.ImportStatementSummary{EMIsSkipped: 2}
	if summary != want || len(loan.EMIsPaid) != 2 {
		t.Errorf("re-import summary %+v with %d EMIs, want %+v and 2 EMIs", summary, len(loan.EMIsPaid), want)
	}
}
