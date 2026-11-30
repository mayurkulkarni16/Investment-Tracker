package services

import (
	"context"
	"fmt"
	"math"
	"strconv"
	"time"

	"investment-tracker/models"
	"investment-tracker/repository"

	"github.com/google/uuid"
)

const (
	// The first sync of an existing SIP creates pending installments at most this far back.
	sipBackfillMonths = 12
	// An installment this close to a due date already covers it.
	sipInstallmentMatchWindow = 3 * 24 * time.Hour
	// A fund purchase this close to a due date, for about the SIP amount, is
	// treated as that installment (for example one imported from a CAS statement).
	sipFundTxnMatchWindow     = 5 * 24 * time.Hour
	sipFundTxnAmountTolerance = 0.01
)

type SIPService struct {
	repo   *repository.SIPRepo
	mfRepo *repository.MutualFundRepo
	navs   NAVHistorySource
	now    func() time.Time
}

func NewSIPService(repo *repository.SIPRepo, mfRepo *repository.MutualFundRepo) *SIPService {
	return &SIPService{repo: repo, mfRepo: mfRepo, now: time.Now}
}

// SetNAVSource enables automatic creation of pending installments.
func (s *SIPService) SetNAVSource(navs NAVHistorySource) { s.navs = navs }

func (s *SIPService) clock() time.Time {
	if s.now != nil {
		return s.now()
	}
	return time.Now()
}

func (s *SIPService) Create(ctx context.Context, userID string, req models.CreateSIPRequest) (*models.SIP, error) {
	startDate, err := parseDate(req.StartDate)
	if err != nil {
		return nil, err
	}

	var endDate *time.Time
	if req.EndDate != "" {
		ed, err := parseDate(req.EndDate)
		if err != nil {
			return nil, err
		}
		endDate = &ed
	}

	sip := &models.SIP{
		UserID:       userID,
		FundName:     req.FundName,
		FundID:       req.FundID,
		AMCCode:      req.AMCCode,
		SchemeCode:   req.SchemeCode,
		Amount:       req.Amount,
		Frequency:    req.Frequency,
		SIPDate:      req.SIPDate,
		StartDate:    startDate,
		EndDate:      endDate,
		Installments: []models.SIPInstallment{},
		Status:       "active",
		Notes:        req.Notes,
	}

	if err := s.repo.Create(ctx, sip); err != nil {
		return nil, err
	}
	s.computeDerived(sip)
	return sip, nil
}

func (s *SIPService) GetAll(ctx context.Context, userID string) ([]models.SIP, error) {
	sips, err := s.repo.GetAll(ctx, userID)
	if err != nil {
		return nil, err
	}
	for i := range sips {
		s.computeDerived(&sips[i])
	}
	return sips, nil
}

func (s *SIPService) GetByID(ctx context.Context, id string) (*models.SIP, error) {
	sip, err := s.load(ctx, id)
	if err != nil {
		return nil, err
	}
	s.computeDerived(sip)
	return sip, nil
}

func (s *SIPService) load(ctx context.Context, id string) (*models.SIP, error) {
	objID, err := parseObjectID(id)
	if err != nil {
		return nil, err
	}
	return s.repo.GetByID(ctx, objID)
}

func (s *SIPService) Update(ctx context.Context, id string, req models.UpdateSIPRequest) (*models.SIP, error) {
	sip, err := s.load(ctx, id)
	if err != nil {
		return nil, err
	}

	if req.Amount > 0 {
		sip.Amount = req.Amount
	}
	if req.SIPDate > 0 {
		sip.SIPDate = req.SIPDate
	}
	if req.EndDate != "" {
		ed, err := parseDate(req.EndDate)
		if err != nil {
			return nil, err
		}
		sip.EndDate = &ed
	}
	if req.Status != "" {
		sip.Status = req.Status
	}
	if req.Notes != "" {
		sip.Notes = req.Notes
	}

	if err := s.repo.Update(ctx, sip); err != nil {
		return nil, err
	}
	s.computeDerived(sip)
	return sip, nil
}

func (s *SIPService) Delete(ctx context.Context, id string) error {
	objID, err := parseObjectID(id)
	if err != nil {
		return err
	}
	return s.repo.Delete(ctx, objID)
}

// UpdateRaw saves a SIP document directly without recalculating derived fields.
func (s *SIPService) UpdateRaw(ctx context.Context, sip *models.SIP) error {
	return s.repo.Update(ctx, sip)
}

// RecordInstallment records an installment entered by hand. If a pending
// installment exists for about the same date, it is resolved instead of
// adding a second one.
func (s *SIPService) RecordInstallment(ctx context.Context, id string, req models.RecordSIPInstallmentRequest) (*models.SIP, error) {
	sip, err := s.load(ctx, id)
	if err != nil {
		return nil, err
	}

	date, err := parseDate(req.Date)
	if err != nil {
		return nil, err
	}

	idx := pendingInstallmentNear(sip, date)
	if idx < 0 {
		sip.Installments = append(sip.Installments, models.SIPInstallment{
			InstallmentID: uuid.New().String(),
			Status:        models.SIPInstallmentPending,
		})
		idx = len(sip.Installments) - 1
	}
	inst := &sip.Installments[idx]
	inst.Date, inst.Amount, inst.NAV, inst.Units = date, req.Amount, req.NAV, req.Units
	// Auto-calculate units from amount/NAV if not provided
	if inst.Units == 0 && inst.NAV > 0 {
		inst.Units = inst.Amount / inst.NAV
	}
	if err := s.settle(ctx, sip, inst, req.Status); err != nil {
		return nil, err
	}

	if err := s.repo.Update(ctx, sip); err != nil {
		return nil, err
	}
	s.computeDerived(sip)
	return sip, nil
}

// ResolveInstallment confirms or skips a pending installment, or returns an
// automatically created one to pending (undoing its fund transaction).
func (s *SIPService) ResolveInstallment(ctx context.Context, sipID, installmentID string, req models.ResolveSIPInstallmentRequest) (*models.SIP, error) {
	sip, err := s.load(ctx, sipID)
	if err != nil {
		return nil, err
	}
	idx := -1
	for i := range sip.Installments {
		if sip.Installments[i].InstallmentID == installmentID {
			idx = i
			break
		}
	}
	if idx < 0 {
		return nil, notFoundf("installment not found")
	}
	inst := &sip.Installments[idx]

	switch req.Action {
	case "confirm", "skip":
		if inst.Status != models.SIPInstallmentPending {
			return nil, invalidf("only pending installments can be confirmed or skipped")
		}
		status := models.SIPInstallmentSkipped
		if req.Action == "confirm" {
			status = models.SIPInstallmentSuccess
			if err := applyInstallmentEdits(inst, req); err != nil {
				return nil, err
			}
		}
		if err := s.settle(ctx, sip, inst, status); err != nil {
			return nil, err
		}
	case "revert":
		if !inst.Auto {
			return nil, invalidf("only automatically created installments can be returned to pending")
		}
		if inst.Status == models.SIPInstallmentPending {
			return nil, invalidf("installment is already pending")
		}
		if err := s.unsettle(ctx, sip, inst); err != nil {
			return nil, err
		}
	default:
		return nil, invalidf("unknown action %q", req.Action)
	}

	if err := s.repo.Update(ctx, sip); err != nil {
		return nil, err
	}
	s.computeDerived(sip)
	return sip, nil
}

// ConfirmAllPending confirms every pending installment of a SIP as recorded.
func (s *SIPService) ConfirmAllPending(ctx context.Context, sipID string) (*models.SIP, error) {
	sip, err := s.load(ctx, sipID)
	if err != nil {
		return nil, err
	}
	for i := range sip.Installments {
		if sip.Installments[i].Status != models.SIPInstallmentPending {
			continue
		}
		if err := s.settle(ctx, sip, &sip.Installments[i], models.SIPInstallmentSuccess); err != nil {
			return nil, err
		}
	}
	if err := s.repo.Update(ctx, sip); err != nil {
		return nil, err
	}
	s.computeDerived(sip)
	return sip, nil
}

func applyInstallmentEdits(inst *models.SIPInstallment, req models.ResolveSIPInstallmentRequest) error {
	if req.Date != "" {
		d, err := parseDate(req.Date)
		if err != nil {
			return invalidf("invalid date %q", req.Date)
		}
		inst.Date = d
	}
	if req.Amount > 0 {
		inst.Amount = req.Amount
	}
	if req.NAV > 0 {
		inst.NAV = req.NAV
	}
	switch {
	case req.Units > 0:
		inst.Units = req.Units
	case (req.Amount > 0 || req.NAV > 0) && inst.NAV > 0:
		inst.Units = roundUnits(inst.Amount / inst.NAV)
	}
	return nil
}

// settle moves an unresolved installment to status, updating the SIP's counts
// and, for a successful one, adding it to the linked fund.
func (s *SIPService) settle(ctx context.Context, sip *models.SIP, inst *models.SIPInstallment, status string) error {
	switch status {
	case models.SIPInstallmentSuccess:
		txnID, existing, err := s.addFundTransaction(ctx, sip, inst)
		if err != nil {
			return err
		}
		inst.TransactionID, inst.ExistingTransaction = txnID, existing
		sip.CompletedInstallments++
		sip.TotalInvested += inst.Amount
	case models.SIPInstallmentFailed, models.SIPInstallmentSkipped:
		sip.MissedInstallments++
	default:
		return invalidf("unknown installment status %q", status)
	}
	inst.Status = status
	sip.TotalInstallments++
	return nil
}

// unsettle reverses settle, returning the installment to pending.
func (s *SIPService) unsettle(ctx context.Context, sip *models.SIP, inst *models.SIPInstallment) error {
	switch inst.Status {
	case models.SIPInstallmentSuccess:
		if inst.TransactionID != "" && !inst.ExistingTransaction {
			if err := s.removeFundTransaction(ctx, sip, inst.TransactionID); err != nil {
				return err
			}
		}
		sip.CompletedInstallments = max(0, sip.CompletedInstallments-1)
		sip.TotalInvested = math.Max(0, sip.TotalInvested-inst.Amount)
	case models.SIPInstallmentFailed, models.SIPInstallmentSkipped:
		sip.MissedInstallments = max(0, sip.MissedInstallments-1)
	}
	sip.TotalInstallments = max(0, sip.TotalInstallments-1)
	inst.Status = models.SIPInstallmentPending
	inst.TransactionID, inst.ExistingTransaction = "", false
	return nil
}

// linkedFund returns the SIP's fund, or nil if it has none or it was deleted.
func (s *SIPService) linkedFund(ctx context.Context, sip *models.SIP) (*models.MutualFund, error) {
	if sip.FundID == "" {
		return nil, nil
	}
	objID, err := parseObjectID(sip.FundID)
	if err != nil {
		return nil, nil
	}
	mf, err := s.mfRepo.GetByID(ctx, objID)
	if IsNotFound(err) {
		return nil, nil
	}
	return mf, err
}

// addFundTransaction records a successful installment in the linked fund and
// returns the transaction's ID. If the fund already holds that purchase (for
// example from a CAS import), it is linked instead of added again, and
// existing is true.
func (s *SIPService) addFundTransaction(ctx context.Context, sip *models.SIP, inst *models.SIPInstallment) (txnID string, existing bool, err error) {
	mf, err := s.linkedFund(ctx, sip)
	if err != nil || mf == nil {
		return "", false, err
	}
	// Automatic installments are dated on the SIP date, while statements show
	// the allotment date a few days later; manual entries must match the day.
	window := time.Duration(0)
	if inst.Auto {
		window = sipFundTxnMatchWindow
	}
	if id := matchingFundTransaction(mf, sip, inst, window); id != "" {
		return id, true, nil
	}
	txn := models.MFTransaction{
		TransactionID: uuid.New().String(),
		Date:          inst.Date,
		Type:          models.TransactionSIP,
		Amount:        inst.Amount,
		NAVAtPurchase: inst.NAV,
		Units:         inst.Units,
	}
	if mf.IsELSS {
		lockIn := inst.Date.AddDate(3, 0, 0)
		txn.LockInEnd = &lockIn
	}
	mf.Transactions = append(mf.Transactions, txn)
	recalculateFund(mf)
	if err := s.mfRepo.Update(ctx, mf); err != nil {
		return "", false, err
	}
	return txn.TransactionID, false, nil
}

// matchingFundTransaction finds the fund purchase that inst records: within
// window of its date, for about the same amount, and not already linked to
// another installment of the SIP. It returns "" if there is none.
func matchingFundTransaction(mf *models.MutualFund, sip *models.SIP, inst *models.SIPInstallment, window time.Duration) string {
	linked := map[string]bool{}
	for _, other := range sip.Installments {
		if other.InstallmentID != inst.InstallmentID && other.TransactionID != "" {
			linked[other.TransactionID] = true
		}
	}
	day := altCalendarDate(inst.Date)
	best, bestGap := "", window+1
	for _, t := range mf.Transactions {
		if t.TransactionID == "" || linked[t.TransactionID] ||
			(t.Type != models.TransactionPurchase && t.Type != models.TransactionSIP) {
			continue
		}
		gap := absDuration(altCalendarDate(t.Date).Sub(day))
		if gap <= window && gap < bestGap && math.Abs(t.Amount-inst.Amount) <= inst.Amount*sipFundTxnAmountTolerance {
			best, bestGap = t.TransactionID, gap
		}
	}
	return best
}

func (s *SIPService) removeFundTransaction(ctx context.Context, sip *models.SIP, txnID string) error {
	mf, err := s.linkedFund(ctx, sip)
	if err != nil || mf == nil {
		return err
	}
	kept := mf.Transactions[:0]
	for _, t := range mf.Transactions {
		if t.TransactionID != txnID {
			kept = append(kept, t)
		}
	}
	if len(kept) == len(mf.Transactions) {
		return nil
	}
	mf.Transactions = kept
	recalculateFund(mf)
	return s.mfRepo.Update(ctx, mf)
}

// SyncDue creates pending installments, priced at the NAV for each due date,
// for the due dates of userID's active SIPs that have no installment yet.
func (s *SIPService) SyncDue(ctx context.Context, userID string) (*models.SyncSIPsResponse, error) {
	res := &models.SyncSIPsResponse{}
	if s.navs == nil {
		return res, nil
	}
	sips, err := s.repo.GetAll(ctx, userID)
	if err != nil {
		return nil, err
	}
	today := istToday(s.clock())
	for i := range sips {
		n, err := s.syncSIP(ctx, &sips[i], today)
		res.Created += n
		if err != nil {
			res.Errors = append(res.Errors, fmt.Sprintf("%s: %v", sips[i].FundName, err))
		}
	}
	return res, nil
}

func (s *SIPService) syncSIP(ctx context.Context, sip *models.SIP, today time.Time) (int, error) {
	if sip.Status != "active" {
		return 0, nil
	}
	fund, err := s.linkedFund(ctx, sip)
	if err != nil {
		return 0, err
	}
	scheme := ""
	if fund != nil {
		scheme = fund.SchemeCode
	}
	if scheme == "" && sip.SchemeCode > 0 {
		scheme = strconv.Itoa(sip.SchemeCode)
	}
	if scheme == "" {
		return 0, nil
	}

	from := sip.StartDate
	for _, inst := range sip.Installments {
		if next := altCalendarDate(inst.Date).AddDate(0, 0, 1); next.After(from) {
			from = next
		}
	}
	if earliest := today.AddDate(0, -sipBackfillMonths, 0); from.Before(earliest) {
		from = earliest
	}

	created := 0
	var fetchErr error
	for _, due := range sipDueDates(sip, from, today) {
		if installmentNear(sip, due) || fundPurchaseNear(fund, due, sip.Amount) {
			continue
		}
		p, ok, err := s.navs.NAVOnOrAfter(scheme, due)
		if err != nil {
			fetchErr = err
			break
		}
		if !ok {
			continue
		}
		sip.Installments = append(sip.Installments, models.SIPInstallment{
			InstallmentID: uuid.New().String(),
			Date:          due,
			Amount:        sip.Amount,
			NAV:           p.NAV,
			Units:         roundUnits(sip.Amount / p.NAV),
			Status:        models.SIPInstallmentPending,
			Auto:          true,
		})
		created++
	}
	if created > 0 {
		if err := s.repo.Update(ctx, sip); err != nil {
			return 0, err
		}
	}
	return created, fetchErr
}

func installmentNear(sip *models.SIP, date time.Time) bool {
	for _, inst := range sip.Installments {
		if absDuration(altCalendarDate(inst.Date).Sub(date)) <= sipInstallmentMatchWindow {
			return true
		}
	}
	return false
}

func pendingInstallmentNear(sip *models.SIP, date time.Time) int {
	day := altCalendarDate(date)
	for i, inst := range sip.Installments {
		if inst.Status == models.SIPInstallmentPending && absDuration(altCalendarDate(inst.Date).Sub(day)) <= sipInstallmentMatchWindow {
			return i
		}
	}
	return -1
}

func fundPurchaseNear(mf *models.MutualFund, date time.Time, amount float64) bool {
	if mf == nil || amount <= 0 {
		return false
	}
	for _, t := range mf.Transactions {
		if t.Type != models.TransactionPurchase && t.Type != models.TransactionSIP {
			continue
		}
		if absDuration(altCalendarDate(t.Date).Sub(date)) <= sipFundTxnMatchWindow &&
			math.Abs(t.Amount-amount) <= amount*sipFundTxnAmountTolerance {
			return true
		}
	}
	return false
}

func absDuration(d time.Duration) time.Duration {
	if d < 0 {
		return -d
	}
	return d
}

func roundUnits(u float64) float64 {
	return math.Round(u*10000) / 10000
}

func (s *SIPService) computeDerived(sip *models.SIP) {
	now := s.clock()
	monthsSinceStart := int(now.Sub(sip.StartDate).Hours() / 24 / 30)
	if monthsSinceStart < 0 {
		monthsSinceStart = 0
	}
	sip.MonthsActive = monthsSinceStart

	today := istToday(now)
	sip.NextSIPDate = nil
	if next := sipDueDates(sip, today, today.AddDate(0, 4, 0)); len(next) > 0 {
		sip.NextSIPDate = &next[0]
	}

	sip.PendingInstallments, sip.PendingAmount = 0, 0
	for _, inst := range sip.Installments {
		if inst.Status == models.SIPInstallmentPending {
			sip.PendingInstallments++
			sip.PendingAmount += inst.Amount
		}
	}
}
