package services

import (
	"fmt"
	"math"
	"sort"
	"time"

	"investment-tracker/models"
)

// Home loans are serviced the way HDFC-style monthly-rest statements show:
//   - An EMI due in month M pays interest for month M-1 on the tranches disbursed before M-1.
//   - Interest on a tranche from its disbursement day to month end is charged as pre-EMI, so the
//     tranche joins the EMI base from the following month (and the EMI the month after that).
//   - When new tranches join the EMI base, the EMI is recalculated over the full sanctioned
//     tenure and rounded up to the rupee. Rate changes and prepayments keep the EMI and move the
//     tenure instead.
//
// replayHomeLoan rebuilds every derived figure from the loan's dated entries, so back-dated
// EMIs, tranches, prepayments and rate changes are always computed against the state on their date.
func replayHomeLoan(loan *models.HomeLoan, now time.Time) {
	ensureHomeLoanIDs(loan)
	sortHomeLoanEntries(loan)

	if loan.InitialInterestRate == 0 {
		loan.InitialInterestRate = loan.InterestRate
		if len(loan.RateChangeHistory) > 0 && loan.RateChangeHistory[0].OldRate > 0 {
			loan.InitialInterestRate = loan.RateChangeHistory[0].OldRate
		}
	}
	prevRate := loan.InitialInterestRate
	for i := range loan.RateChangeHistory {
		loan.RateChangeHistory[i].OldRate = prevRate
		prevRate = loan.RateChangeHistory[i].NewRate
	}
	rates := rateTimeline{initial: loan.InitialInterestRate, changes: loan.RateChangeHistory}

	tranches := buildReplayTranches(loan)
	totalPreEMI := replayPreEMIs(loan, tranches, rates)

	joinedAt := func(period, upTo time.Time) float64 {
		sum := 0.0
		for _, t := range tranches {
			if !t.date.After(upTo) && (t.initialBase || t.date.Before(period)) {
				sum += t.amount
			}
		}
		return sum
	}
	disbursedBy := func(upTo time.Time) float64 {
		sum := 0.0
		for _, t := range tranches {
			if !t.date.After(upTo) {
				sum += t.amount
			}
		}
		return sum
	}

	const (
		evEMI = iota
		evPrepayment
		evRateChange
	)
	type event struct {
		date time.Time
		kind int
		idx  int
	}
	events := make([]event, 0, len(loan.EMIsPaid)+len(loan.Prepayments)+len(loan.RateChangeHistory))
	for i, e := range loan.EMIsPaid {
		events = append(events, event{emiDate(e), evEMI, i})
	}
	for i, p := range loan.Prepayments {
		events = append(events, event{p.Date, evPrepayment, i})
	}
	for i, r := range loan.RateChangeHistory {
		events = append(events, event{r.EffectiveDate, evRateChange, i})
	}
	sort.SliceStable(events, func(i, j int) bool {
		if events[i].date.Equal(events[j].date) {
			return events[i].kind < events[j].kind
		}
		return events[i].date.Before(events[j].date)
	})

	repaid, lastJoined, currentEMI := 0.0, 0.0, 0.0
	totalPrincipal, totalInterest, totalPaid, totalPrepay := 0.0, totalPreEMI, totalPreEMI, 0.0
	foreclosed := false

	// projectEMI is the EMI that would be charged on due, given everything replayed so far,
	// along with that EMI's interest base.
	projectEMI := func(due time.Time) (emi, base float64) {
		period := interestPeriodStart(due)
		joined := joinedAt(period, due)
		base = math.Max(0, joined-repaid)
		rate := rates.average(period, period.AddDate(0, 1, 0))
		emi = currentEMI
		if base > 0.5 && (emi == 0 || math.Abs(joined-lastJoined) > 0.005 || emi <= base*rate/1200) {
			emi = homeLoanEMI(base, rate, loan.TenureMonths)
		}
		return emi, base
	}

	for _, ev := range events {
		switch ev.kind {
		case evEMI:
			e := &loan.EMIsPaid[ev.idx]
			period := emiInterestPeriod(*e)
			rate := rates.average(period, period.AddDate(0, 1, 0))
			joined := joinedAt(period, ev.date)
			base := math.Max(0, joined-repaid)
			if currentEMI == 0 || math.Abs(joined-lastJoined) > 0.005 {
				currentEMI = homeLoanEMI(base, rate, loan.TenureMonths)
				lastJoined = joined
			}
			interest := round2(base * rate / 1200)
			if currentEMI > 0 && currentEMI <= interest {
				currentEMI = homeLoanEMI(base, rate, loan.TenureMonths)
			}
			amount := currentEMI
			if e.AmountOverride > 0 {
				amount = e.AmountOverride
				currentEMI = e.AmountOverride
			}
			principal := round2(amount - interest)
			if principal > base {
				principal = round2(base)
			}
			repaid += principal
			e.EMIAmount = amount
			e.InterestPortion = interest
			e.PrincipalPortion = principal
			e.OutstandingAfter = math.Max(0, round2(disbursedBy(ev.date)-repaid))
			e.Paid = true
			totalPrincipal += principal
			totalInterest += interest
			totalPaid += amount

		case evPrepayment:
			p := &loan.Prepayments[ev.idx]
			repaid += p.Amount
			totalPrepay += p.Amount
			totalPaid += p.Amount
			totalPrincipal += p.Amount
			if p.Type == models.PrepaymentForeclosure {
				foreclosed = true
			}
			p.NewTenure = 0
			if out := disbursedBy(p.Date) - repaid; out > 0 && currentEMI > 0 {
				p.NewTenure = calculateRemainingTenure(out, rates.at(p.Date), currentEMI)
			}

		case evRateChange:
			rc := &loan.RateChangeHistory[ev.idx]
			emi, base := projectEMI(scheduledEMIAfter(loan, rc.EffectiveDate))
			rc.NewEMI = emi
			rc.NewTenure = 0
			if base > 0 && emi > 0 {
				rc.NewTenure = calculateRemainingTenure(base, rc.NewRate, emi)
			}
		}
	}

	totalDisbursed := 0.0
	for _, t := range tranches {
		totalDisbursed += t.amount
	}
	outstanding := math.Max(0, round2(totalDisbursed-repaid))

	// The EMI shown is the one due next, which may already include tranches that joined
	// the EMI base after the last recorded EMI.
	nextDue := nextEMIDueDate(loan, now)
	emi, base := projectEMI(nextDue)
	currentRate := rates.at(now)

	remaining := 0
	switch {
	case foreclosed || outstanding <= 0.5:
	case outstanding-base > 0.5:
		// Tranches still outside the EMI base will reset the EMI over the full tenure.
		remaining = loan.TenureMonths
	case emi > 0:
		remaining = calculateRemainingTenure(base, currentRate, emi)
	}

	switch {
	case foreclosed:
		loan.Status = models.LoanForeclosed
	case outstanding <= 0.5 && (len(loan.EMIsPaid) > 0 || len(loan.Prepayments) > 0):
		loan.Status = models.LoanClosed
	default:
		loan.Status = models.LoanActive
	}

	loan.DisbursedAmount = round2(totalDisbursed)
	loan.OutstandingPrincipal = outstanding
	loan.InterestRate = currentRate
	loan.EMIAmount = emi
	loan.RemainingTenureMonths = remaining
	if remaining > 0 {
		loan.LoanEndDate = addMonthsClamped(nextDue, remaining-1)
	}
	loan.TotalPrincipalPaid = round2(totalPrincipal)
	loan.TotalInterestPaid = round2(totalInterest)
	loan.TotalAmountPaid = round2(totalPaid)
	loan.TotalPrepayments = round2(totalPrepay)
	loan.TotalPreEMIPaid = round2(totalPreEMI)
}

type replayTranche struct {
	date        time.Time
	amount      float64
	initialBase bool // part of the EMI base from the first EMI, with no pre-EMI
}

// buildReplayTranches lists the loan's principal disbursements. Loans that don't track
// tranches are treated as one disbursement of DisbursedAmount.
func buildReplayTranches(loan *models.HomeLoan) []replayTranche {
	if len(loan.Disbursements) == 0 {
		return []replayTranche{{date: loan.DisbursementDate, amount: loan.DisbursedAmount, initialBase: true}}
	}
	tranches := make([]replayTranche, len(loan.Disbursements))
	for i, d := range loan.Disbursements {
		loan.Disbursements[i].Tranche = i + 1
		tranches[i] = replayTranche{date: d.Date, amount: d.Amount}
	}
	// If the first EMI already covers the month of the first tranche, that EMI absorbs the
	// broken period. Otherwise (e.g. disbursed in Sep, first EMI in Nov) the partial month is pre-EMI.
	firstEMI := loan.EMIStartDate
	if firstEMI.IsZero() && len(loan.EMIsPaid) > 0 {
		firstEMI = emiDate(loan.EMIsPaid[0])
	}
	if firstEMI.IsZero() || !tranches[0].date.Before(interestPeriodStart(firstEMI)) {
		tranches[0].initialBase = true
	}
	return tranches
}

// replayPreEMIs recomputes each tranche's pro-rata pre-EMI and regenerates PreEMIsPaid.
func replayPreEMIs(loan *models.HomeLoan, tranches []replayTranche, rates rateTimeline) float64 {
	loan.PreEMIsPaid = []models.PreEMIEntry{}
	total, cumulative := 0.0, 0.0
	for i := range loan.Disbursements {
		d := &loan.Disbursements[i]
		cumulative += d.Amount
		dim := daysInMonth(d.Date)
		days := dim - d.Date.Day() + 1
		start := time.Date(d.Date.Year(), d.Date.Month(), d.Date.Day(), 0, 0, 0, 0, time.UTC)
		rate := rates.average(start, monthStart(d.Date).AddDate(0, 1, 0))
		amount := 0.0
		if !tranches[i].initialBase {
			amount = math.Round(d.Amount * rate / 100 / 365 * float64(days))
		}
		if d.PreEMIOverride > 0 {
			amount = d.PreEMIOverride
		}
		d.DaysInMonth = dim
		d.PreEMIAmount = amount
		d.PreEMIDays = 0
		if amount <= 0 {
			continue
		}
		d.PreEMIDays = days
		paid := d.Date
		if d.PreEMIPaidDate != nil {
			paid = *d.PreEMIPaidDate
		}
		loan.PreEMIsPaid = append(loan.PreEMIsPaid, models.PreEMIEntry{
			PreEMIID:        "pre-" + d.DisbursementID,
			DisbursementID:  d.DisbursementID,
			Month:           d.Date.Format("2006-01"),
			DisbursedAtTime: cumulative,
			TrancheAmount:   d.Amount,
			InterestRate:    round2(rate),
			InterestAmount:  amount,
			DaysCharged:     days,
			DaysInMonth:     dim,
			Paid:            true,
			PaidDate:        &paid,
		})
		total += amount
	}
	return total
}

type rateTimeline struct {
	initial float64
	changes []models.RateChangeEntry // sorted by EffectiveDate
}

func (rt rateTimeline) at(t time.Time) float64 {
	r := rt.initial
	for _, c := range rt.changes {
		if c.EffectiveDate.After(t) {
			break
		}
		r = c.NewRate
	}
	return r
}

// average returns the day-weighted annual rate over [from, to).
func (rt rateTimeline) average(from, to time.Time) float64 {
	totalDays := to.Sub(from).Hours() / 24
	if totalDays <= 0 {
		return rt.at(from)
	}
	weighted, cur := 0.0, from
	for _, c := range rt.changes {
		if !c.EffectiveDate.After(cur) {
			continue
		}
		if !c.EffectiveDate.Before(to) {
			break
		}
		weighted += rt.at(cur) * c.EffectiveDate.Sub(cur).Hours() / 24
		cur = c.EffectiveDate
	}
	weighted += rt.at(cur) * to.Sub(cur).Hours() / 24
	return weighted / totalDays
}

// homeLoanEMI is the standard reducing-balance EMI, rounded up to the rupee as banks bill it.
func homeLoanEMI(principal, annualRate float64, months int) float64 {
	if principal <= 0 || months <= 0 {
		return 0
	}
	r := annualRate / 100 / 12
	if r == 0 {
		return math.Ceil(principal / float64(months))
	}
	f := math.Pow(1+r, float64(months))
	return math.Ceil(principal*r*f/(f-1) - 1e-6)
}

func emiDate(e models.EMIEntry) time.Time {
	if e.PaidDate != nil {
		return *e.PaidDate
	}
	return e.DueDate
}

// emiInterestPeriod is the first day of the month whose interest the EMI pays (the month
// before the EMI month).
func emiInterestPeriod(e models.EMIEntry) time.Time {
	if m, err := time.Parse("2006-01", e.Month); err == nil {
		return m.AddDate(0, -1, 0)
	}
	return interestPeriodStart(emiDate(e))
}

func interestPeriodStart(d time.Time) time.Time {
	return monthStart(d).AddDate(0, -1, 0)
}

func monthStart(t time.Time) time.Time {
	return time.Date(t.Year(), t.Month(), 1, 0, 0, 0, 0, time.UTC)
}

func daysInMonth(t time.Time) int {
	return time.Date(t.Year(), t.Month()+1, 0, 0, 0, 0, 0, time.UTC).Day()
}

// nextEMIDueDate is the first scheduled EMI date after both now and the last recorded EMI.
func nextEMIDueDate(loan *models.HomeLoan, now time.Time) time.Time {
	after := now.UTC()
	if n := len(loan.EMIsPaid); n > 0 {
		if last := emiDate(loan.EMIsPaid[n-1]); last.After(after) {
			after = last
		}
	}
	return scheduledEMIAfter(loan, after)
}

// scheduledEMIAfter is the first EMI date on the loan's schedule that falls after t.
func scheduledEMIAfter(loan *models.HomeLoan, after time.Time) time.Time {
	start := loan.EMIStartDate
	if start.IsZero() {
		return addMonthsClamped(after, 1)
	}
	if start.After(after) {
		return start
	}
	months := (after.Year()-start.Year())*12 + int(after.Month()-start.Month())
	next := addMonthsClamped(start, months)
	if !next.After(after) {
		next = addMonthsClamped(start, months+1)
	}
	return next
}

func sortHomeLoanEntries(loan *models.HomeLoan) {
	sort.SliceStable(loan.RateChangeHistory, func(i, j int) bool {
		return loan.RateChangeHistory[i].EffectiveDate.Before(loan.RateChangeHistory[j].EffectiveDate)
	})
	sort.SliceStable(loan.Disbursements, func(i, j int) bool {
		return loan.Disbursements[i].Date.Before(loan.Disbursements[j].Date)
	})
	sort.SliceStable(loan.Prepayments, func(i, j int) bool {
		return loan.Prepayments[i].Date.Before(loan.Prepayments[j].Date)
	})
	// Keep EMIs in month order: dashboard and notifications read the last entry as the latest.
	sort.SliceStable(loan.EMIsPaid, func(i, j int) bool {
		a, b := loan.EMIsPaid[i], loan.EMIsPaid[j]
		if a.Month != b.Month {
			return a.Month < b.Month
		}
		return emiDate(a).Before(emiDate(b))
	})
}

// ensureHomeLoanIDs gives legacy entries stable IDs so they can be edited or deleted. The IDs
// depend only on stored content and order, so they match across reads until the loan is saved.
func ensureHomeLoanIDs(loan *models.HomeLoan) {
	for i := range loan.EMIsPaid {
		if e := &loan.EMIsPaid[i]; e.EMIID == "" {
			e.EMIID = fmt.Sprintf("emi-%s-%d", e.Month, i)
		}
	}
	for i := range loan.Disbursements {
		if d := &loan.Disbursements[i]; d.DisbursementID == "" {
			d.DisbursementID = fmt.Sprintf("disb-%s-%d", d.Date.Format("20060102"), i)
		}
	}
	for i := range loan.Prepayments {
		if p := &loan.Prepayments[i]; p.PrepaymentID == "" {
			p.PrepaymentID = fmt.Sprintf("pp-%s-%d", p.Date.Format("20060102"), i)
		}
	}
	for i := range loan.RateChangeHistory {
		if r := &loan.RateChangeHistory[i]; r.RateChangeID == "" {
			r.RateChangeID = fmt.Sprintf("rc-%s-%d", r.EffectiveDate.Format("20060102"), i)
		}
	}
}
