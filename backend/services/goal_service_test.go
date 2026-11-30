package services

import (
	"math"
	"testing"
	"time"

	"investment-tracker/models"
)

func TestPlanGoalRequiredContributionReachesTarget(t *testing.T) {
	base := goalInputs{target: 1000000, rate: 12, months: 120}
	p := planGoal(base)
	if p.onTrack || math.Abs(p.shortfall-1000000) > 1 {
		t.Fatalf("no savings: onTrack=%v shortfall=%.0f, want false / 10L", p.onTrack, p.shortfall)
	}
	if p.monthlyNeeded < 4000 || p.monthlyNeeded > 4600 {
		t.Errorf("monthly needed for 10L in 10y at 12%% = %.0f, want ~4,300", p.monthlyNeeded)
	}

	withSIP := base
	withSIP.monthly = p.monthlyNeeded
	q := planGoal(withSIP)
	if !q.onTrack || q.shortfall > 1 || q.additionalNeeded > 0.01 {
		t.Errorf("investing the required amount: onTrack=%v shortfall=%.2f additional=%.2f", q.onTrack, q.shortfall, q.additionalNeeded)
	}
	if q.reachMonth < 118 || q.reachMonth > 120 {
		t.Errorf("target reached at month %d, want ~120", q.reachMonth)
	}
}

func TestPlanGoalCountsGrowthOfCurrentValue(t *testing.T) {
	// 5L growing at 12% doubles in ~6.1 years, so a 10L goal in 8 years needs nothing more.
	p := planGoal(goalInputs{target: 1000000, rate: 12, current: 500000, months: 96})
	if !p.onTrack || p.monthlyNeeded != 0 || p.shortfall != 0 {
		t.Errorf("onTrack=%v needed=%.0f shortfall=%.0f, want true/0/0", p.onTrack, p.monthlyNeeded, p.shortfall)
	}
	if p.reachMonth < 70 || p.reachMonth > 76 {
		t.Errorf("reach month = %d, want ~73", p.reachMonth)
	}
	if p.progressPct != 50 {
		t.Errorf("progress = %.2f%%, want 50%%", p.progressPct)
	}
}

func TestPlanGoalInflation(t *testing.T) {
	p := planGoal(goalInputs{target: 1000000, inflation: 6, rate: 10, current: 1000000, months: 120})
	if math.Abs(p.inflatedTarget-1790848) > 100 {
		t.Errorf("inflated target = %.0f, want ~17.9L", p.inflatedTarget)
	}
	if p.progressPct > 56 || p.progressPct < 55 {
		t.Errorf("progress vs inflated target = %.2f%%, want ~55.8%%", p.progressPct)
	}
	// 10L at 10% for 10 years = ~25.9L > 17.9L
	if !p.onTrack {
		t.Error("expected on track")
	}
}

func TestPlanGoalReinvestsScheduledFlows(t *testing.T) {
	flows := make([]float64, 13)
	residual := make([]float64, 13)
	flows[1] = 1000
	for m := range residual {
		residual[m] = 5000
	}
	in := goalInputs{rate: 12, months: 12, flows: flows, residual: residual}
	r := math.Pow(1.12, 1.0/12) - 1
	want := 1000*math.Pow(1+r, 11) + 5000
	in.target = want

	p := planGoal(in)
	if math.Abs(p.projectedValue-want) > 0.01 {
		t.Errorf("projected = %.2f, want %.2f (flow grown 11 months + residual)", p.projectedValue, want)
	}
	if p.currentValue != 5000 {
		t.Errorf("current value = %v, want today's residual 5000", p.currentValue)
	}
	if !p.onTrack || p.monthlyNeeded > 0.01 {
		t.Errorf("onTrack=%v needed=%.2f, want true/0", p.onTrack, p.monthlyNeeded)
	}
}

func scheduledValue(h goalHolding, m int) float64 {
	return scheduledGoalPath(h.flows, h.residual, 0)(m)
}

func TestAlternateGoalHoldingDoesNotDoubleCountPrincipal(t *testing.T) {
	// 48 payouts of 7000 (5 Feb 2026 .. 5 Jan 2030) and a 12,600 buyback.
	v := newRental(t, ridojiRequest())

	after := newGoalSchedule(testNow, date(2031, time.January, 10), 60)
	h := alternateGoalHolding(v, testNow, after)
	if !h.unweighted || h.residual[0] != v.CurrentValue || h.value != v.CurrentValue {
		t.Fatalf("holding today = %v / %v, want unweighted at book value %v", h.value, h.residual[0], v.CurrentValue)
	}
	if got := scheduledValue(h, 60); math.Abs(got-(48*7000+12600)) > 0.01 {
		t.Errorf("cash by a goal after the agreement = %.2f, want 348600 (payouts + buyback only)", got)
	}
	if h.residual[60] != 0 {
		t.Errorf("residual after buyback = %v, want 0", h.residual[60])
	}

	mid := newGoalSchedule(testNow, date(2027, time.January, 10), 12)
	h = alternateGoalHolding(v, testNow, mid)
	book := altInvestmentBookValue(v, date(2027, time.January, 10))
	if got := scheduledValue(h, 12); math.Abs(got-(12*7000+book)) > 0.01 {
		t.Errorf("value at a mid-agreement goal = %.2f, want 12 payouts + book value %.2f", got, 12*7000+book)
	}
}

func TestAlternateGoalHoldingLivestockLosesPrincipal(t *testing.T) {
	req := girCowRequest()
	req.ValuationMethod = models.AltValuationStraightLine
	req.UsefulLifeMonths = 24
	now := date(2026, time.November, 9)
	v := newOpenEnded(t, req, now)

	g := newGoalSchedule(now, date(2029, time.November, 9), 36)
	h := alternateGoalHolding(v, now, g)
	if h.residual[0] != 200000 || h.residual[24] != 0 || h.residual[36] != 0 {
		t.Errorf("residual today/24m/36m = %v / %v / %v, want 200000 / 0 / 0", h.residual[0], h.residual[24], h.residual[36])
	}
	payouts := 0.0
	for _, f := range h.flows[:37] {
		payouts += f
	}
	if got := scheduledValue(h, 36); math.Abs(got-payouts) > 0.01 || payouts < 35*20000 {
		t.Errorf("value at goal = %.2f, want only the payouts %.2f", got, payouts)
	}
}

func TestBondGoalHolding(t *testing.T) {
	now := time.Now()
	at := func(m int) time.Time { return addMonthsClamped(now, m) }
	bond := func(maturity int) *models.CorporateBond {
		b := &models.CorporateBond{InvestmentAmount: 100000, FaceValue: 100000, CouponRate: 12}
		for m := 1; m <= maturity; m++ {
			b.InterestPayouts = append(b.InterestPayouts, models.InterestPayout{ScheduledDate: at(m), Amount: 1000, Status: models.PayoutPending})
		}
		b.PrincipalRepayments = []models.PrincipalRepayment{{ScheduledDate: at(maturity), Amount: 100000, Status: models.PayoutPending}}
		return b
	}
	g := newGoalSchedule(now, at(6), 6)

	h := bondGoalHolding(bond(3), now, g)
	if h.value != 100000 || h.rate != 12 || h.unweighted {
		t.Errorf("holding = %+v, want weighted 100000 at 12%%", h)
	}
	if got := scheduledValue(h, 6); math.Abs(got-103000) > 0.01 || h.residual[6] != 0 {
		t.Errorf("bond maturing before the goal = %.2f (residual %v), want 103000 cash", got, h.residual[6])
	}

	h = bondGoalHolding(bond(24), now, g)
	if got := scheduledValue(h, 6); math.Abs(got-106000) > 0.01 || h.residual[6] != 100000 {
		t.Errorf("bond maturing after the goal = %.2f (residual %v), want 6 coupons + 100000 face", got, h.residual[6])
	}
}
