package services

import (
	"context"
	"math"
	"strings"
	"time"

	"investment-tracker/models"
	"investment-tracker/repository"

	"github.com/google/uuid"
)

type HomeLoanService struct {
	repo *repository.HomeLoanRepo
	now  func() time.Time
}

func NewHomeLoanService(repo *repository.HomeLoanRepo) *HomeLoanService {
	return &HomeLoanService{repo: repo, now: time.Now}
}

func (s *HomeLoanService) Create(ctx context.Context, userID string, req models.CreateHomeLoanRequest) (*models.HomeLoan, error) {
	emiStart, err := parseDate(req.EMIStartDate)
	if err != nil {
		return nil, err
	}
	disbDate, err := parseDate(req.DisbursementDate)
	if err != nil {
		return nil, err
	}

	// Under-construction loans track each tranche; the first one is the initial disbursement.
	initialDisbursements := []models.DisbursementEntry{}
	if req.IsUnderConstruction {
		initialDisbursements = append(initialDisbursements, models.DisbursementEntry{
			DisbursementID: uuid.New().String(),
			Date:           disbDate,
			Amount:         req.DisbursedAmount,
			Notes:          "Initial disbursement",
		})
	}

	loan := &models.HomeLoan{
		UserID:              userID,
		BankName:            req.BankName,
		LoanAccountNumber:   req.LoanAccountNumber,
		PropertyAddress:     req.PropertyAddress,
		LoanPurpose:         req.LoanPurpose,
		SanctionedAmount:    req.SanctionedAmount,
		DisbursedAmount:     req.DisbursedAmount,
		InterestRate:        req.InterestRate,
		InitialInterestRate: req.InterestRate,
		RateType:            req.RateType,
		TenureMonths:        req.TenureMonths,
		EMIStartDate:        emiStart,
		DisbursementDate:    disbDate,
		CoBorrower:          req.CoBorrower,
		IsUnderConstruction: req.IsUnderConstruction,
		FullEMIStarted:      true,
		Disbursements:       initialDisbursements,
		PreEMIsPaid:         []models.PreEMIEntry{},
		RateChangeHistory:   []models.RateChangeEntry{},
		EMIsPaid:            []models.EMIEntry{},
		Prepayments:         []models.Prepayment{},
		LoanEndDate:         emiStart.AddDate(0, req.TenureMonths, 0),
		Notes:               req.Notes,
	}
	replayHomeLoan(loan, s.now())

	if err := s.repo.Create(ctx, loan); err != nil {
		return nil, err
	}
	s.computeDerived(loan)
	return loan, nil
}

func (s *HomeLoanService) GetAll(ctx context.Context, userID string) ([]models.HomeLoan, error) {
	loans, err := s.repo.GetAll(ctx, userID)
	if err != nil {
		return nil, err
	}
	for i := range loans {
		s.computeDerived(&loans[i])
	}
	return loans, nil
}

func (s *HomeLoanService) GetByID(ctx context.Context, id string) (*models.HomeLoan, error) {
	objID, err := parseObjectID(id)
	if err != nil {
		return nil, err
	}
	loan, err := s.repo.GetByID(ctx, objID)
	if err != nil {
		return nil, err
	}
	s.computeDerived(loan)
	return loan, nil
}

func (s *HomeLoanService) Update(ctx context.Context, id string, req models.UpdateHomeLoanRequest) (*models.HomeLoan, error) {
	objID, err := parseObjectID(id)
	if err != nil {
		return nil, err
	}
	loan, err := s.repo.GetByID(ctx, objID)
	if err != nil {
		return nil, err
	}

	if req.BankName != "" {
		loan.BankName = req.BankName
	}
	if req.LoanAccountNumber != "" {
		loan.LoanAccountNumber = req.LoanAccountNumber
	}
	if req.PropertyAddress != "" {
		loan.PropertyAddress = req.PropertyAddress
	}
	if req.LoanPurpose != "" {
		loan.LoanPurpose = req.LoanPurpose
	}
	if req.CoBorrower != "" {
		loan.CoBorrower = req.CoBorrower
	}
	if req.Notes != "" {
		loan.Notes = req.Notes
	}

	if err := s.repo.Update(ctx, loan); err != nil {
		return nil, err
	}
	s.computeDerived(loan)
	return loan, nil
}

func (s *HomeLoanService) Delete(ctx context.Context, id string) error {
	objID, err := parseObjectID(id)
	if err != nil {
		return err
	}
	return s.repo.Delete(ctx, objID)
}

// mutate loads a loan, applies a change to its dated entries, then replays the whole
// history so every figure reflects the state on each entry's own date.
func (s *HomeLoanService) mutate(ctx context.Context, id string, apply func(*models.HomeLoan) error) (*models.HomeLoan, error) {
	objID, err := parseObjectID(id)
	if err != nil {
		return nil, err
	}
	loan, err := s.repo.GetByID(ctx, objID)
	if err != nil {
		return nil, err
	}
	ensureHomeLoanIDs(loan)
	if err := apply(loan); err != nil {
		return nil, err
	}
	replayHomeLoan(loan, s.now())
	if err := s.repo.Update(ctx, loan); err != nil {
		return nil, err
	}
	s.computeDerived(loan)
	return loan, nil
}

// RecordEMIPayment records a paid EMI for a month (back-dated entries are fine).
func (s *HomeLoanService) RecordEMIPayment(ctx context.Context, id string, req models.HomeLoanEMIRequest) (*models.HomeLoan, error) {
	entry, err := newHomeLoanEMIEntry(req)
	if err != nil {
		return nil, err
	}
	return s.mutate(ctx, id, func(loan *models.HomeLoan) error {
		loan.EMIsPaid = append(loan.EMIsPaid, entry)
		return nil
	})
}

func (s *HomeLoanService) UpdateEMI(ctx context.Context, id, emiID string, req models.HomeLoanEMIRequest) (*models.HomeLoan, error) {
	entry, err := newHomeLoanEMIEntry(req)
	if err != nil {
		return nil, err
	}
	return s.mutate(ctx, id, func(loan *models.HomeLoan) error {
		for i := range loan.EMIsPaid {
			if loan.EMIsPaid[i].EMIID == emiID {
				entry.EMIID = emiID
				loan.EMIsPaid[i] = entry
				return nil
			}
		}
		return notFoundf("EMI %q", emiID)
	})
}

func (s *HomeLoanService) DeleteEMI(ctx context.Context, id, emiID string) (*models.HomeLoan, error) {
	return s.mutate(ctx, id, func(loan *models.HomeLoan) error {
		for i := range loan.EMIsPaid {
			if loan.EMIsPaid[i].EMIID == emiID {
				loan.EMIsPaid = append(loan.EMIsPaid[:i], loan.EMIsPaid[i+1:]...)
				return nil
			}
		}
		return notFoundf("EMI %q", emiID)
	})
}

// AddPrepayment adds a lump-sum prepayment; the EMI stays the same and the tenure shrinks.
func (s *HomeLoanService) AddPrepayment(ctx context.Context, id string, req models.AddPrepaymentRequest) (*models.HomeLoan, error) {
	prepay, err := newPrepayment(req)
	if err != nil {
		return nil, err
	}
	return s.mutate(ctx, id, func(loan *models.HomeLoan) error {
		loan.Prepayments = append(loan.Prepayments, prepay)
		return nil
	})
}

func (s *HomeLoanService) UpdatePrepayment(ctx context.Context, id, prepaymentID string, req models.AddPrepaymentRequest) (*models.HomeLoan, error) {
	prepay, err := newPrepayment(req)
	if err != nil {
		return nil, err
	}
	return s.mutate(ctx, id, func(loan *models.HomeLoan) error {
		for i := range loan.Prepayments {
			if loan.Prepayments[i].PrepaymentID == prepaymentID {
				prepay.PrepaymentID = prepaymentID
				loan.Prepayments[i] = prepay
				return nil
			}
		}
		return notFoundf("prepayment %q", prepaymentID)
	})
}

func (s *HomeLoanService) DeletePrepayment(ctx context.Context, id, prepaymentID string) (*models.HomeLoan, error) {
	return s.mutate(ctx, id, func(loan *models.HomeLoan) error {
		for i := range loan.Prepayments {
			if loan.Prepayments[i].PrepaymentID == prepaymentID {
				loan.Prepayments = append(loan.Prepayments[:i], loan.Prepayments[i+1:]...)
				return nil
			}
		}
		return notFoundf("prepayment %q", prepaymentID)
	})
}

// ChangeRate records a floating-rate change from its effective date.
func (s *HomeLoanService) ChangeRate(ctx context.Context, id string, req models.ChangeRateRequest) (*models.HomeLoan, error) {
	entry, err := newRateChange(req)
	if err != nil {
		return nil, err
	}
	return s.mutate(ctx, id, func(loan *models.HomeLoan) error {
		loan.RateChangeHistory = append(loan.RateChangeHistory, entry)
		return nil
	})
}

func (s *HomeLoanService) UpdateRateChange(ctx context.Context, id, rateChangeID string, req models.ChangeRateRequest) (*models.HomeLoan, error) {
	entry, err := newRateChange(req)
	if err != nil {
		return nil, err
	}
	return s.mutate(ctx, id, func(loan *models.HomeLoan) error {
		for i := range loan.RateChangeHistory {
			if loan.RateChangeHistory[i].RateChangeID == rateChangeID {
				entry.RateChangeID = rateChangeID
				loan.RateChangeHistory[i] = entry
				return nil
			}
		}
		return notFoundf("rate change %q", rateChangeID)
	})
}

func (s *HomeLoanService) DeleteRateChange(ctx context.Context, id, rateChangeID string) (*models.HomeLoan, error) {
	return s.mutate(ctx, id, func(loan *models.HomeLoan) error {
		for i := range loan.RateChangeHistory {
			if loan.RateChangeHistory[i].RateChangeID == rateChangeID {
				loan.RateChangeHistory = append(loan.RateChangeHistory[:i], loan.RateChangeHistory[i+1:]...)
				return nil
			}
		}
		return notFoundf("rate change %q", rateChangeID)
	})
}

// GetAmortizationSchedule generates the remaining amortization schedule
func (s *HomeLoanService) GetAmortizationSchedule(ctx context.Context, id string) ([]models.AmortizationEntry, error) {
	objID, err := parseObjectID(id)
	if err != nil {
		return nil, err
	}
	loan, err := s.repo.GetByID(ctx, objID)
	if err != nil {
		return nil, err
	}

	return generateAmortization(loan.OutstandingPrincipal, loan.InterestRate, loan.EMIAmount, loan.RemainingTenureMonths), nil
}

// computeDerived calculates FY tax benefits (not stored)
func (s *HomeLoanService) computeDerived(loan *models.HomeLoan) {
	ensureHomeLoanIDs(loan)
	fyStart := getCurrentFYStart(s.now())

	interestThisFY := 0.0
	principalThisFY := 0.0

	for _, emi := range loan.EMIsPaid {
		if emi.PaidDate != nil && !emi.PaidDate.Before(fyStart) {
			interestThisFY += emi.InterestPortion
			principalThisFY += emi.PrincipalPortion
		}
	}

	preEMIThisFY := 0.0
	for _, pe := range loan.PreEMIsPaid {
		if pe.PaidDate != nil && !pe.PaidDate.Before(fyStart) {
			preEMIThisFY += pe.InterestAmount
		}
	}

	loan.InterestPaidThisFY = math.Round((interestThisFY+preEMIThisFY)*100) / 100
	loan.PrincipalPaidThisFY = math.Round(principalThisFY*100) / 100
	loan.PreEMIPaidThisFY = math.Round(preEMIThisFY*100) / 100
}

// AddDisbursement adds a tranche; its pro-rata pre-EMI and the new EMI come from the replay.
func (s *HomeLoanService) AddDisbursement(ctx context.Context, id string, req models.AddDisbursementRequest) (*models.HomeLoan, error) {
	entry, err := newDisbursement(req)
	if err != nil {
		return nil, err
	}
	return s.mutate(ctx, id, func(loan *models.HomeLoan) error {
		seedFirstTranche(loan)
		loan.Disbursements = append(loan.Disbursements, entry)
		return nil
	})
}

func (s *HomeLoanService) UpdateDisbursement(ctx context.Context, id, disbursementID string, req models.AddDisbursementRequest) (*models.HomeLoan, error) {
	entry, err := newDisbursement(req)
	if err != nil {
		return nil, err
	}
	return s.mutate(ctx, id, func(loan *models.HomeLoan) error {
		for i := range loan.Disbursements {
			if d := &loan.Disbursements[i]; d.DisbursementID == disbursementID {
				d.Date, d.Amount, d.Notes, d.PreEMIOverride = entry.Date, entry.Amount, entry.Notes, entry.PreEMIOverride
				return nil
			}
		}
		return notFoundf("disbursement %q", disbursementID)
	})
}

func (s *HomeLoanService) DeleteDisbursement(ctx context.Context, id, disbursementID string) (*models.HomeLoan, error) {
	return s.mutate(ctx, id, func(loan *models.HomeLoan) error {
		if err := removeDisbursement(loan, disbursementID); err != nil {
			return err
		}
		if len(loan.Disbursements) == 0 {
			return invalidf("a loan needs at least one disbursement; delete the loan instead")
		}
		return nil
	})
}

// MarkConstructionComplete transitions from under-construction to regular loan
func (s *HomeLoanService) MarkConstructionComplete(ctx context.Context, id string, req models.MarkConstructionCompleteRequest) (*models.HomeLoan, error) {
	objID, err := parseObjectID(id)
	if err != nil {
		return nil, err
	}
	loan, err := s.repo.GetByID(ctx, objID)
	if err != nil {
		return nil, err
	}

	loan.IsUnderConstruction = false

	if err := s.repo.Update(ctx, loan); err != nil {
		return nil, err
	}
	s.computeDerived(loan)
	return loan, nil
}

// Recalculate replays all transactions chronologically. Every change already does this;
// it remains for loans saved before replay-on-change existed.
func (s *HomeLoanService) Recalculate(ctx context.Context, id string) (*models.HomeLoan, error) {
	return s.mutate(ctx, id, func(*models.HomeLoan) error { return nil })
}

// ImportStatement merges rows parsed from a bank statement into the loan, skipping
// entries that are already recorded, then replays once.
func (s *HomeLoanService) ImportStatement(ctx context.Context, id string, req models.ImportStatementRequest) (*models.HomeLoan, models.ImportStatementSummary, error) {
	var summary models.ImportStatementSummary
	loan, err := s.mutate(ctx, id, func(loan *models.HomeLoan) error {
		var err error
		summary, err = applyStatementImport(loan, req)
		return err
	})
	if err != nil {
		return nil, models.ImportStatementSummary{}, err
	}
	return loan, summary, nil
}

func applyStatementImport(loan *models.HomeLoan, req models.ImportStatementRequest) (models.ImportStatementSummary, error) {
	var summary models.ImportStatementSummary
	hadTranches := len(loan.Disbursements) > 0

	for _, emiID := range req.DeleteEMIIDs {
		for i := range loan.EMIsPaid {
			if loan.EMIsPaid[i].EMIID == emiID {
				loan.EMIsPaid = append(loan.EMIsPaid[:i], loan.EMIsPaid[i+1:]...)
				summary.Deleted++
				break
			}
		}
	}
	for _, disbID := range req.DeleteDisbursementIDs {
		if err := removeDisbursement(loan, disbID); err != nil {
			return summary, err
		}
		summary.Deleted++
	}

	for _, u := range req.DisbursementUpdates {
		d := findDisbursement(loan, u.DisbursementID)
		if d == nil {
			return summary, notFoundf("disbursement %q", u.DisbursementID)
		}
		if u.Amount <= 0 {
			return summary, invalidf("disbursement amount must be positive")
		}
		if math.Abs(d.Amount-u.Amount) >= 0.01 {
			d.Amount = u.Amount
			summary.DisbursementsUpdated++
		}
	}

	for _, r := range req.Disbursements {
		entry, err := newDisbursement(r)
		if err != nil {
			return summary, err
		}
		if hasDisbursement(loan, entry) {
			summary.DisbursementsSkipped++
			continue
		}
		seedFirstTranche(loan)
		loan.Disbursements = append(loan.Disbursements, entry)
		summary.DisbursementsAdded++
	}
	if hadTranches && len(loan.Disbursements) == 0 {
		return summary, invalidf("a loan needs at least one disbursement")
	}

	for _, p := range req.PreEMIs {
		d := findDisbursement(loan, p.DisbursementID)
		if d == nil {
			return summary, notFoundf("disbursement %q", p.DisbursementID)
		}
		if p.Amount <= 0 {
			return summary, invalidf("pre-EMI amount must be positive")
		}
		changed := math.Abs(d.PreEMIOverride-p.Amount) >= 0.01
		d.PreEMIOverride = p.Amount
		if strings.TrimSpace(p.PaidDate) != "" {
			paid, err := parseDate(p.PaidDate)
			if err != nil {
				return summary, err
			}
			changed = changed || d.PreEMIPaidDate == nil || !sameDay(*d.PreEMIPaidDate, paid)
			d.PreEMIPaidDate = &paid
		}
		if changed {
			summary.PreEMIsApplied++
		}
	}

	for _, r := range req.EMIs {
		entry, err := newHomeLoanEMIEntry(r)
		if err != nil {
			return summary, err
		}
		existing := findEMIByMonth(loan, entry.Month)
		if existing == nil {
			loan.EMIsPaid = append(loan.EMIsPaid, entry)
			summary.EMIsAdded++
			continue
		}
		samePaidDate := existing.PaidDate != nil && sameDay(*existing.PaidDate, *entry.PaidDate)
		sameAmount := entry.AmountOverride == 0 || math.Abs(existing.EMIAmount-entry.AmountOverride) < 0.5
		if samePaidDate && sameAmount {
			summary.EMIsSkipped++
		} else {
			summary.EMIsUpdated++
		}
		if entry.AmountOverride > 0 {
			existing.AmountOverride = entry.AmountOverride
		}
		existing.PaidDate, existing.DueDate = entry.PaidDate, entry.DueDate
	}

	for _, r := range req.Prepayments {
		prepay, err := newPrepayment(r)
		if err != nil {
			return summary, err
		}
		if hasPrepayment(loan, prepay) {
			summary.PrepaymentsSkipped++
			continue
		}
		loan.Prepayments = append(loan.Prepayments, prepay)
		summary.PrepaymentsAdded++
	}
	return summary, nil
}

func newHomeLoanEMIEntry(req models.HomeLoanEMIRequest) (models.EMIEntry, error) {
	month := strings.TrimSpace(req.Month)
	if _, err := time.Parse("2006-01", month); err != nil {
		return models.EMIEntry{}, invalidf("month must look like 2026-04, got %q", req.Month)
	}
	paidDate, err := parseDate(req.PaidDate)
	if err != nil {
		return models.EMIEntry{}, err
	}
	if req.Amount < 0 {
		return models.EMIEntry{}, invalidf("EMI amount cannot be negative")
	}
	return models.EMIEntry{
		EMIID:          uuid.New().String(),
		Month:          month,
		DueDate:        paidDate,
		AmountOverride: round2(req.Amount),
		Paid:           true,
		PaidDate:       &paidDate,
	}, nil
}

func newPrepayment(req models.AddPrepaymentRequest) (models.Prepayment, error) {
	date, err := parseDate(req.Date)
	if err != nil {
		return models.Prepayment{}, err
	}
	if req.Amount <= 0 {
		return models.Prepayment{}, invalidf("prepayment amount must be positive")
	}
	if req.Type != models.PrepaymentPartPayment && req.Type != models.PrepaymentForeclosure {
		return models.Prepayment{}, invalidf("unknown prepayment type %q", req.Type)
	}
	return models.Prepayment{
		PrepaymentID: uuid.New().String(),
		Date:         date,
		Amount:       req.Amount,
		Type:         req.Type,
		Notes:        req.Notes,
	}, nil
}

func newRateChange(req models.ChangeRateRequest) (models.RateChangeEntry, error) {
	date, err := parseDate(req.EffectiveDate)
	if err != nil {
		return models.RateChangeEntry{}, err
	}
	if req.NewRate <= 0 || req.NewRate > 50 {
		return models.RateChangeEntry{}, invalidf("interest rate must be between 0 and 50%%")
	}
	return models.RateChangeEntry{RateChangeID: uuid.New().String(), EffectiveDate: date, NewRate: req.NewRate}, nil
}

func newDisbursement(req models.AddDisbursementRequest) (models.DisbursementEntry, error) {
	date, err := parseDate(req.Date)
	if err != nil {
		return models.DisbursementEntry{}, err
	}
	if req.Amount <= 0 {
		return models.DisbursementEntry{}, invalidf("disbursement amount must be positive")
	}
	if req.PreEMIAmount < 0 {
		return models.DisbursementEntry{}, invalidf("pre-EMI amount cannot be negative")
	}
	return models.DisbursementEntry{
		DisbursementID: uuid.New().String(),
		Date:           date,
		Amount:         req.Amount,
		PreEMIOverride: round2(req.PreEMIAmount),
		Notes:          req.Notes,
	}, nil
}

// seedFirstTranche turns a loan that doesn't track tranches into one that does, so adding a
// tranche keeps the original disbursement in the replay.
func seedFirstTranche(loan *models.HomeLoan) {
	if len(loan.Disbursements) > 0 || loan.DisbursedAmount <= 0 {
		return
	}
	loan.Disbursements = []models.DisbursementEntry{{
		DisbursementID: uuid.New().String(),
		Date:           loan.DisbursementDate,
		Amount:         loan.DisbursedAmount,
		Notes:          "Initial disbursement",
	}}
}

func findDisbursement(loan *models.HomeLoan, id string) *models.DisbursementEntry {
	for i := range loan.Disbursements {
		if loan.Disbursements[i].DisbursementID == id {
			return &loan.Disbursements[i]
		}
	}
	return nil
}

func removeDisbursement(loan *models.HomeLoan, id string) error {
	for i := range loan.Disbursements {
		if loan.Disbursements[i].DisbursementID == id {
			loan.Disbursements = append(loan.Disbursements[:i], loan.Disbursements[i+1:]...)
			return nil
		}
	}
	return notFoundf("disbursement %q", id)
}

func hasDisbursement(loan *models.HomeLoan, d models.DisbursementEntry) bool {
	for _, existing := range loan.Disbursements {
		if sameDay(existing.Date, d.Date) && math.Abs(existing.Amount-d.Amount) < 1 {
			return true
		}
	}
	return false
}

func hasPrepayment(loan *models.HomeLoan, p models.Prepayment) bool {
	for _, existing := range loan.Prepayments {
		if sameDay(existing.Date, p.Date) && math.Abs(existing.Amount-p.Amount) < 1 {
			return true
		}
	}
	return false
}

func findEMIByMonth(loan *models.HomeLoan, month string) *models.EMIEntry {
	for i := range loan.EMIsPaid {
		if loan.EMIsPaid[i].Month == month {
			return &loan.EMIsPaid[i]
		}
	}
	return nil
}

func sameDay(a, b time.Time) bool {
	return a.Format("2006-01-02") == b.Format("2006-01-02")
}

// calculateEMI computes EMI using standard formula: P * r * (1+r)^n / ((1+r)^n - 1)
func calculateEMI(principal float64, annualRate float64, tenureMonths int) float64 {
	r := annualRate / 100 / 12
	n := float64(tenureMonths)

	if r == 0 {
		return math.Round(principal / n)
	}

	emi := principal * r * math.Pow(1+r, n) / (math.Pow(1+r, n) - 1)
	return math.Round(emi)
}

func calculateRemainingTenure(outstanding float64, annualRate float64, emi float64) int {
	r := annualRate / 100 / 12
	if r == 0 {
		return int(math.Ceil(outstanding / emi))
	}
	// n = log(EMI / (EMI - P*r)) / log(1+r)
	monthlyInterest := outstanding * r
	if emi <= monthlyInterest {
		return 999 // EMI too low to cover interest
	}
	n := math.Log(emi/(emi-outstanding*r)) / math.Log(1+r)
	return int(math.Ceil(n))
}

func generateAmortization(principal float64, annualRate float64, emi float64, months int) []models.AmortizationEntry {
	r := annualRate / 100 / 12
	balance := principal
	schedule := make([]models.AmortizationEntry, 0, months)

	for m := 1; m <= months && balance > 0; m++ {
		interest := math.Round(balance*r*100) / 100
		principalPart := math.Round((emi-interest)*100) / 100
		if principalPart > balance {
			principalPart = balance
		}
		balance = math.Round((balance-principalPart)*100) / 100
		if balance < 0 {
			balance = 0
		}

		schedule = append(schedule, models.AmortizationEntry{
			Month:            m,
			EMI:              emi,
			PrincipalPortion: principalPart,
			InterestPortion:  interest,
			OutstandingAfter: balance,
		})
	}
	return schedule
}
