package services

import (
	"context"
	"errors"
	"testing"
	"time"

	"investment-tracker/models"
	"investment-tracker/repository"
)

type fakeNAVs map[string][]NAVPoint

func (f fakeNAVs) NAVOnOrAfter(scheme string, day time.Time) (NAVPoint, bool, error) {
	points, ok := f[scheme]
	if !ok {
		return NAVPoint{}, false, errors.New("unknown scheme")
	}
	p, found := navOnOrAfter(points, day)
	return p, found, nil
}

func installmentOn(t *testing.T, sip *models.SIP, d time.Time) *models.SIPInstallment {
	t.Helper()
	for i := range sip.Installments {
		if sip.Installments[i].Date.Equal(d) {
			return &sip.Installments[i]
		}
	}
	t.Fatalf("no installment on %s in %+v", d.Format("2006-01-02"), sip.Installments)
	return nil
}

func TestSIPAutoRecordingIntegration(t *testing.T) {
	db, ctx := authTestDB(t)
	const owner = "sip-owner"
	ctx = repository.WithOwner(ctx, owner)
	funds := repository.NewMutualFundRepo(db)
	sips := repository.NewSIPRepo(db)
	now := time.Date(2026, time.March, 20, 10, 0, 0, 0, istZone)
	svc := NewSIPService(sips, funds)
	svc.now = func() time.Time { return now }
	svc.SetNAVSource(fakeNAVs{"120503": {
		{Date: date(2025, time.November, 10), NAV: 100},
		{Date: date(2025, time.December, 10), NAV: 102},
		{Date: date(2026, time.January, 12), NAV: 104}, // 10 Jan 2026 is a Saturday
		{Date: date(2026, time.February, 10), NAV: 106},
		{Date: date(2026, time.March, 10), NAV: 108},
		{Date: date(2026, time.April, 10), NAV: 110},
	}})

	// The December installment is already in the fund (e.g. from a CAS import).
	fund := &models.MutualFund{UserID: owner, FundName: "Axis ELSS", SchemeCode: "120503", IsELSS: true,
		Transactions: []models.MFTransaction{{TransactionID: "cas-dec", Date: date(2025, time.December, 11), Type: models.TransactionSIP, Amount: 4999.75, NAVAtPurchase: 102, Units: 49.017}}}
	recalculateFund(fund)
	if err := funds.Create(ctx, fund); err != nil {
		t.Fatal(err)
	}
	sip, err := svc.Create(ctx, owner, models.CreateSIPRequest{FundName: "Axis ELSS", FundID: fund.ID.Hex(), Amount: 5000, Frequency: "monthly", SIPDate: 10, StartDate: "2025-11-10"})
	if err != nil {
		t.Fatal(err)
	}
	// SIPs without a scheme code or linked fund are left alone.
	if _, err := svc.Create(ctx, owner, models.CreateSIPRequest{FundName: "Unlinked", Amount: 1000, Frequency: "monthly", SIPDate: 5, StartDate: "2025-11-05"}); err != nil {
		t.Fatal(err)
	}

	res, err := svc.SyncDue(ctx, owner)
	if err != nil || res.Created != 4 || len(res.Errors) != 0 {
		t.Fatalf("first sync = %+v, %v; want 4 created (Nov, Jan, Feb, Mar)", res, err)
	}
	if res, _ := svc.SyncDue(ctx, owner); res.Created != 0 {
		t.Fatalf("second sync created %d, want 0", res.Created)
	}

	sip, _ = svc.GetByID(ctx, sip.ID.Hex())
	if sip.PendingInstallments != 4 || sip.TotalInvested != 0 || sip.TotalInstallments != 0 {
		t.Fatalf("after sync: pending=%d invested=%v total=%d; pending must not count", sip.PendingInstallments, sip.TotalInvested, sip.TotalInstallments)
	}
	if jan := installmentOn(t, sip, date(2026, time.January, 10)); jan.NAV != 104 || !jan.Auto || jan.Units != roundUnits(5000.0/104) {
		t.Fatalf("January installment = %+v, want next business day's NAV 104", jan)
	}
	if mf, _ := funds.GetByID(ctx, fund.ID); len(mf.Transactions) != 1 {
		t.Fatalf("sync changed the fund: %d transactions", len(mf.Transactions))
	}

	// Confirm January with an edited NAV.
	jan := installmentOn(t, sip, date(2026, time.January, 10))
	sip, err = svc.ResolveInstallment(ctx, sip.ID.Hex(), jan.InstallmentID, models.ResolveSIPInstallmentRequest{Action: "confirm", NAV: 105})
	if err != nil {
		t.Fatal(err)
	}
	jan = installmentOn(t, sip, date(2026, time.January, 10))
	if jan.Status != models.SIPInstallmentSuccess || jan.TransactionID == "" || jan.Units != roundUnits(5000.0/105) {
		t.Fatalf("confirmed installment = %+v", jan)
	}
	if sip.CompletedInstallments != 1 || sip.TotalInvested != 5000 {
		t.Fatalf("after confirm: completed=%d invested=%v", sip.CompletedInstallments, sip.TotalInvested)
	}
	mf, _ := funds.GetByID(ctx, fund.ID)
	if len(mf.Transactions) != 2 || mf.Transactions[1].TransactionID != jan.TransactionID || mf.Transactions[1].LockInEnd == nil {
		t.Fatalf("fund transactions after confirm = %+v", mf.Transactions)
	}

	// Confirming again is rejected.
	if _, err := svc.ResolveInstallment(ctx, sip.ID.Hex(), jan.InstallmentID, models.ResolveSIPInstallmentRequest{Action: "confirm"}); !IsInvalidInput(err) {
		t.Fatalf("re-confirm err = %v, want invalid input", err)
	}

	// Skip February, then undo both.
	feb := installmentOn(t, sip, date(2026, time.February, 10))
	if sip, err = svc.ResolveInstallment(ctx, sip.ID.Hex(), feb.InstallmentID, models.ResolveSIPInstallmentRequest{Action: "skip"}); err != nil {
		t.Fatal(err)
	}
	if sip.MissedInstallments != 1 || sip.TotalInstallments != 2 {
		t.Fatalf("after skip: missed=%d total=%d", sip.MissedInstallments, sip.TotalInstallments)
	}
	for _, id := range []string{jan.InstallmentID, feb.InstallmentID} {
		if sip, err = svc.ResolveInstallment(ctx, sip.ID.Hex(), id, models.ResolveSIPInstallmentRequest{Action: "revert"}); err != nil {
			t.Fatal(err)
		}
	}
	if sip.PendingInstallments != 4 || sip.CompletedInstallments != 0 || sip.MissedInstallments != 0 || sip.TotalInstallments != 0 || sip.TotalInvested != 0 {
		t.Fatalf("after revert: %+v", sip)
	}
	if mf, _ := funds.GetByID(ctx, fund.ID); len(mf.Transactions) != 1 {
		t.Fatalf("revert left %d fund transactions, want 1", len(mf.Transactions))
	}

	// Confirm all, then a manual entry near a new pending date resolves it.
	if sip, err = svc.ConfirmAllPending(ctx, sip.ID.Hex()); err != nil {
		t.Fatal(err)
	}
	if sip.CompletedInstallments != 4 || sip.TotalInvested != 20000 || sip.PendingInstallments != 0 {
		t.Fatalf("after confirm all: %+v", sip)
	}
	if mf, _ := funds.GetByID(ctx, fund.ID); len(mf.Transactions) != 5 {
		t.Fatalf("fund has %d transactions after confirm all, want 5", len(mf.Transactions))
	}

	now = time.Date(2026, time.April, 12, 9, 0, 0, 0, istZone)
	if res, _ := svc.SyncDue(ctx, owner); res.Created != 1 {
		t.Fatalf("April sync created %d, want 1", res.Created)
	}
	before := len(installmentsOf(t, svc, ctx, sip.ID.Hex()))
	sip, err = svc.RecordInstallment(ctx, sip.ID.Hex(), models.RecordSIPInstallmentRequest{Date: "2026-04-11", Amount: 5000, NAV: 110, Status: models.SIPInstallmentSuccess})
	if err != nil {
		t.Fatal(err)
	}
	if len(sip.Installments) != before || sip.PendingInstallments != 0 || sip.CompletedInstallments != 5 {
		t.Fatalf("manual entry should resolve the pending installment: %d installments (was %d), %+v", len(sip.Installments), before, sip)
	}

	// Manually entered installments can't be reverted to pending.
	manual, err := svc.RecordInstallment(ctx, sip.ID.Hex(), models.RecordSIPInstallmentRequest{Date: "2026-05-10", Amount: 5000, NAV: 111, Status: models.SIPInstallmentSuccess})
	if err != nil {
		t.Fatal(err)
	}
	last := manual.Installments[len(manual.Installments)-1]
	if _, err := svc.ResolveInstallment(ctx, sip.ID.Hex(), last.InstallmentID, models.ResolveSIPInstallmentRequest{Action: "revert"}); !IsInvalidInput(err) {
		t.Fatalf("revert of a manual installment: err = %v, want invalid input", err)
	}
}

func installmentsOf(t *testing.T, svc *SIPService, ctx context.Context, id string) []models.SIPInstallment {
	t.Helper()
	sip, err := svc.GetByID(ctx, id)
	if err != nil {
		t.Fatal(err)
	}
	return sip.Installments
}

func TestSIPInstallmentsLinkExistingFundPurchasesIntegration(t *testing.T) {
	db, ctx := authTestDB(t)
	const owner = "sip-link-owner"
	ctx = repository.WithOwner(ctx, owner)
	funds := repository.NewMutualFundRepo(db)
	svc := NewSIPService(repository.NewSIPRepo(db), funds)
	now := time.Date(2026, time.March, 20, 10, 0, 0, 0, istZone)
	svc.now = func() time.Time { return now }
	svc.SetNAVSource(fakeNAVs{"120503": {{Date: date(2026, time.March, 10), NAV: 108}}})

	// The fund was imported from a CAS statement first.
	fund := &models.MutualFund{UserID: owner, FundName: "Axis ELSS", SchemeCode: "120503", Transactions: []models.MFTransaction{
		{TransactionID: "cas-jan", Date: date(2026, time.January, 10), Type: models.TransactionSIP, Amount: 4999.75, NAVAtPurchase: 104, Units: 48.074},
		{TransactionID: "cas-feb", Date: date(2026, time.February, 10), Type: models.TransactionSIP, Amount: 4999.75, NAVAtPurchase: 106, Units: 47.167},
	}}
	recalculateFund(fund)
	if err := funds.Create(ctx, fund); err != nil {
		t.Fatal(err)
	}
	fundTxns := func() []models.MFTransaction {
		mf, err := funds.GetByID(ctx, fund.ID)
		if err != nil {
			t.Fatal(err)
		}
		return mf.Transactions
	}
	sip, err := svc.Create(ctx, owner, models.CreateSIPRequest{FundName: "Axis ELSS", FundID: fund.ID.Hex(), Amount: 5000, Frequency: "monthly", SIPDate: 10, StartDate: "2026-01-10"})
	if err != nil {
		t.Fatal(err)
	}

	// Importing the same statement's SIPs records installments that are already in the fund.
	for _, d := range []string{"2026-01-10", "2026-02-10"} {
		if sip, err = svc.RecordInstallment(ctx, sip.ID.Hex(), models.RecordSIPInstallmentRequest{Date: d, Amount: 4999.75, NAV: 104, Status: models.SIPInstallmentSuccess}); err != nil {
			t.Fatal(err)
		}
	}
	if n := len(fundTxns()); n != 2 {
		t.Fatalf("fund has %d transactions after importing SIP installments, want 2 (no duplicates)", n)
	}
	jan, feb := installmentOn(t, sip, date(2026, time.January, 10)), installmentOn(t, sip, date(2026, time.February, 10))
	if jan.TransactionID != "cas-jan" || !jan.ExistingTransaction || feb.TransactionID != "cas-feb" || !feb.ExistingTransaction {
		t.Fatalf("installments not linked to the imported purchases: %+v / %+v", jan, feb)
	}
	if sip.CompletedInstallments != 2 || sip.TotalInvested != 9999.5 {
		t.Fatalf("SIP totals = %d / %v", sip.CompletedInstallments, sip.TotalInvested)
	}

	// A second purchase on a day whose purchase is already linked is a real, separate purchase.
	if sip, err = svc.RecordInstallment(ctx, sip.ID.Hex(), models.RecordSIPInstallmentRequest{Date: "2026-01-10", Amount: 4999.75, NAV: 104, Status: models.SIPInstallmentSuccess}); err != nil {
		t.Fatal(err)
	}
	if n := len(fundTxns()); n != 3 {
		t.Fatalf("fund has %d transactions, want 3", n)
	}

	// A pending installment confirmed after the month's statement was imported
	// links to the allotment a day later, and undo leaves that purchase alone.
	if res, _ := svc.SyncDue(ctx, owner); res.Created != 1 {
		t.Fatalf("sync created %d, want 1 (March)", res.Created)
	}
	mf, _ := funds.GetByID(ctx, fund.ID)
	mf.Transactions = append(mf.Transactions, models.MFTransaction{TransactionID: "cas-mar", Date: date(2026, time.March, 11), Type: models.TransactionSIP, Amount: 4999.75, NAVAtPurchase: 108, Units: 46.294})
	recalculateFund(mf)
	if err := funds.Update(ctx, mf); err != nil {
		t.Fatal(err)
	}
	sip, _ = svc.GetByID(ctx, sip.ID.Hex())
	mar := installmentOn(t, sip, date(2026, time.March, 10))
	if sip, err = svc.ResolveInstallment(ctx, sip.ID.Hex(), mar.InstallmentID, models.ResolveSIPInstallmentRequest{Action: "confirm"}); err != nil {
		t.Fatal(err)
	}
	if mar = installmentOn(t, sip, date(2026, time.March, 10)); mar.TransactionID != "cas-mar" || !mar.ExistingTransaction {
		t.Fatalf("confirmed March installment = %+v, want linked to cas-mar", mar)
	}
	if n := len(fundTxns()); n != 4 {
		t.Fatalf("fund has %d transactions after confirm, want 4", n)
	}
	if _, err = svc.ResolveInstallment(ctx, sip.ID.Hex(), mar.InstallmentID, models.ResolveSIPInstallmentRequest{Action: "revert"}); err != nil {
		t.Fatal(err)
	}
	if n := len(fundTxns()); n != 4 {
		t.Fatalf("undo removed an imported purchase: %d transactions, want 4", n)
	}
}
