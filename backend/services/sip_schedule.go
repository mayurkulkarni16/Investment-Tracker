package services

import (
	"time"

	"investment-tracker/models"
)

var istZone = time.FixedZone("IST", 5*3600+30*60)

// istToday is today's calendar date in India, at UTC midnight like stored dates.
func istToday(now time.Time) time.Time {
	return altCalendarDate(now.In(istZone))
}

// clampedDay returns day of the given month, or the month's last day when it
// is shorter (the 31st becomes 30 April or 28/29 February).
func clampedDay(year int, month time.Month, day int) time.Time {
	first := time.Date(year, month, 1, 0, 0, 0, 0, time.UTC)
	if last := first.AddDate(0, 1, -1).Day(); day > last {
		day = last
	}
	return time.Date(first.Year(), first.Month(), day, 0, 0, 0, 0, time.UTC)
}

// sipDueDates lists the scheduled installment dates of sip that fall within
// [from, to], as calendar dates at UTC midnight. Monthly and quarterly SIPs
// fall on sip_date (clamped to short months), starting with the first such
// date on or after the start date; weekly SIPs repeat on the start date's
// weekday. Nothing is scheduled after the end date.
func sipDueDates(sip *models.SIP, from, to time.Time) []time.Time {
	start := altCalendarDate(sip.StartDate)
	from, to = altCalendarDate(from), altCalendarDate(to)
	if from.Before(start) {
		from = start
	}
	if sip.EndDate != nil {
		if end := altCalendarDate(*sip.EndDate); end.Before(to) {
			to = end
		}
	}
	if to.Before(from) {
		return nil
	}

	var out []time.Time
	if sip.Frequency == "weekly" {
		d := start.AddDate(0, 0, 7*int(from.Sub(start).Hours()/24/7))
		for ; !d.After(to); d = d.AddDate(0, 0, 7) {
			if !d.Before(from) {
				out = append(out, d)
			}
		}
		return out
	}

	step := 1
	if sip.Frequency == "quarterly" {
		step = 3
	}
	day := sip.SIPDate
	if day < 1 || day > 31 {
		day = start.Day()
	}
	first := clampedDay(start.Year(), start.Month(), day)
	if first.Before(start) {
		first = clampedDay(start.Year(), start.Month()+1, day)
	}
	for k := 0; ; k++ {
		d := clampedDay(first.Year(), first.Month()+time.Month(k*step), day)
		if d.After(to) {
			break
		}
		if !d.Before(from) {
			out = append(out, d)
		}
	}
	return out
}
