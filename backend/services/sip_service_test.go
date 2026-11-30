package services

import (
	"math"
	"testing"
	"time"

	"investment-tracker/models"
)

func dates(ds []time.Time) []string {
	out := make([]string, len(ds))
	for i, d := range ds {
		out[i] = d.Format("2006-01-02")
	}
	return out
}

func TestSIPDueDates(t *testing.T) {
	end := date(2026, time.March, 15)
	cases := []struct {
		name     string
		sip      models.SIP
		from, to time.Time
		want     []string
	}{
		{
			name: "month-end day is clamped to short months",
			sip:  models.SIP{Frequency: "monthly", SIPDate: 31, StartDate: date(2026, time.January, 15)},
			from: date(2026, time.January, 1), to: date(2026, time.April, 30),
			want: []string{"2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"},
		},
		{
			name: "first installment is the first SIP day on or after the start date",
			sip:  models.SIP{Frequency: "monthly", SIPDate: 10, StartDate: date(2026, time.January, 20)},
			from: date(2025, time.December, 1), to: date(2026, time.March, 9),
			want: []string{"2026-02-10"},
		},
		{
			name: "quarterly",
			sip:  models.SIP{Frequency: "quarterly", SIPDate: 5, StartDate: date(2026, time.January, 5)},
			from: date(2026, time.January, 1), to: date(2026, time.August, 1),
			want: []string{"2026-01-05", "2026-04-05", "2026-07-05"},
		},
		{
			name: "weekly repeats on the start date's weekday",
			sip:  models.SIP{Frequency: "weekly", SIPDate: 10, StartDate: date(2026, time.January, 7)},
			from: date(2026, time.January, 20), to: date(2026, time.February, 5),
			want: []string{"2026-01-21", "2026-01-28", "2026-02-04"},
		},
		{
			name: "nothing after the end date",
			sip:  models.SIP{Frequency: "monthly", SIPDate: 10, StartDate: date(2026, time.January, 1), EndDate: &end},
			from: date(2026, time.January, 1), to: date(2026, time.June, 30),
			want: []string{"2026-01-10", "2026-02-10", "2026-03-10"},
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := dates(sipDueDates(&tc.sip, tc.from, tc.to))
			if len(got) != len(tc.want) {
				t.Fatalf("got %v, want %v", got, tc.want)
			}
			for i := range got {
				if got[i] != tc.want[i] {
					t.Fatalf("got %v, want %v", got, tc.want)
				}
			}
		})
	}
}

func TestNAVOnOrAfter(t *testing.T) {
	points := []NAVPoint{
		{Date: date(2026, time.January, 9), NAV: 100},
		{Date: date(2026, time.January, 12), NAV: 101}, // after a weekend
		{Date: date(2026, time.February, 2), NAV: 110}, // after a long data gap
	}
	cases := []struct {
		day     time.Time
		wantNAV float64
		wantOK  bool
	}{
		{date(2026, time.January, 9), 100, true},
		{date(2026, time.January, 10), 101, true},
		{date(2026, time.January, 20), 0, false}, // next NAV is too far away to be this date's allotment
		{date(2026, time.February, 3), 0, false}, // not published yet
	}
	for _, tc := range cases {
		p, ok := navOnOrAfter(points, tc.day)
		if ok != tc.wantOK || p.NAV != tc.wantNAV {
			t.Errorf("navOnOrAfter(%s) = %v, %v; want %v, %v", tc.day.Format("2006-01-02"), p.NAV, ok, tc.wantNAV, tc.wantOK)
		}
	}
}

func TestRecalculateFundValuesAtLastTransactionNAVUntilMarketNAV(t *testing.T) {
	mf := &models.MutualFund{Transactions: []models.MFTransaction{
		{Date: date(2025, time.June, 10), Type: models.TransactionPurchase, Amount: 50000, NAVAtPurchase: 100, Units: 500},
		{Date: date(2025, time.July, 10), Type: models.TransactionSIP, Amount: 5500, NAVAtPurchase: 110, Units: 50},
	}}
	recalculateFund(mf)
	if !mf.NAVPending || math.Abs(mf.CurrentValue-550*110) > 1e-6 {
		t.Fatalf("without a market NAV: pending=%v value=%v, want pending at %v", mf.NAVPending, mf.CurrentValue, 550*110)
	}
	if math.Abs(mf.GainLoss-(550*110-55500)) > 1e-6 {
		t.Errorf("gain = %v", mf.GainLoss)
	}

	mf.CurrentNAV = 120
	recalculateFund(mf)
	if mf.NAVPending || math.Abs(mf.CurrentValue-550*120) > 1e-6 {
		t.Fatalf("with a market NAV: pending=%v value=%v, want %v", mf.NAVPending, mf.CurrentValue, 550*120)
	}
}

func TestComputeDerivedExcludesPendingFromTotals(t *testing.T) {
	s := &SIPService{now: func() time.Time { return date(2026, time.March, 20) }}
	sip := &models.SIP{
		Frequency: "monthly", SIPDate: 10, StartDate: date(2026, time.January, 10), Status: "active",
		CompletedInstallments: 1, TotalInstallments: 1, TotalInvested: 5000,
		Installments: []models.SIPInstallment{
			{Date: date(2026, time.January, 10), Amount: 5000, Status: models.SIPInstallmentSuccess},
			{Date: date(2026, time.February, 10), Amount: 5000, Status: models.SIPInstallmentPending},
			{Date: date(2026, time.March, 10), Amount: 5000, Status: models.SIPInstallmentPending},
		},
	}
	s.computeDerived(sip)
	if sip.PendingInstallments != 2 || sip.PendingAmount != 10000 {
		t.Errorf("pending = %d / %v, want 2 / 10000", sip.PendingInstallments, sip.PendingAmount)
	}
	if sip.NextSIPDate == nil || !sip.NextSIPDate.Equal(date(2026, time.April, 10)) {
		t.Errorf("next SIP date = %v, want 2026-04-10", sip.NextSIPDate)
	}
}
