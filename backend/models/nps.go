package models

import (
	"time"

	"go.mongodb.org/mongo-driver/bson/primitive"
)

type NPSAccountType string

const (
	NPSTierI  NPSAccountType = "tier_1"
	NPSTierII NPSAccountType = "tier_2"
)

type NPSFundChoice string

const (
	NPSEquity         NPSFundChoice = "E"
	NPSCorporateBond  NPSFundChoice = "C"
	NPSGovtSecurities NPSFundChoice = "G"
	NPSAlternate      NPSFundChoice = "A"
)

type NPSContribution struct {
	ContributionID string    `json:"contribution_id" bson:"contribution_id"`
	Date           time.Time `json:"date" bson:"date"`
	Amount         float64   `json:"amount" bson:"amount"`
	Type           string    `json:"type" bson:"type"` // self, employer
	FY             string    `json:"fy" bson:"fy"`     // 2025-26
}

type NPSAccount struct {
	ID                primitive.ObjectID `json:"id" bson:"_id,omitempty"`
	UserID            string             `json:"user_id" bson:"user_id"`
	AccountHolderName string             `json:"account_holder_name" bson:"account_holder_name"`
	PRAN              string             `json:"pran" bson:"pran"` // Permanent Retirement Account Number
	AccountType       NPSAccountType     `json:"account_type" bson:"account_type"`
	FundManager       string             `json:"fund_manager" bson:"fund_manager"` // SBI, LIC, UTI, HDFC, ICICI, Kotak, Birla
	DateOfJoining     time.Time          `json:"date_of_joining" bson:"date_of_joining"`

	// Asset allocation percentages
	EquityPct        float64 `json:"equity_pct" bson:"equity_pct"`
	CorporateBondPct float64 `json:"corporate_bond_pct" bson:"corporate_bond_pct"`
	GovtSecPct       float64 `json:"govt_sec_pct" bson:"govt_sec_pct"`
	AlternatePct     float64 `json:"alternate_pct" bson:"alternate_pct"`

	Contributions []NPSContribution `json:"contributions" bson:"contributions"`
	Statements    []NPSStatement    `json:"statements,omitempty" bson:"statements,omitempty"`
	NAVValuation  *NPSNAVValuation  `json:"nav_valuation,omitempty" bson:"nav_valuation,omitempty"`

	TotalSelfContribution     float64 `json:"total_self_contribution" bson:"total_self_contribution"`
	TotalEmployerContribution float64 `json:"total_employer_contribution" bson:"total_employer_contribution"`
	TotalContribution         float64 `json:"total_contribution" bson:"total_contribution"`
	CurrentValue              float64 `json:"current_value" bson:"current_value"`
	XIRR                      float64 `json:"xirr" bson:"-"`

	// Tax benefits (computed, not stored)
	Section80CCD1  float64 `json:"section_80ccd1" bson:"-"`  // within 80C 1.5L
	Section80CCD1B float64 `json:"section_80ccd1b" bson:"-"` // additional 50K
	Section80CCD2  float64 `json:"section_80ccd2" bson:"-"`  // employer (no limit)

	Status    string    `json:"status" bson:"status"` // active, closed, withdrawn
	Notes     string    `json:"notes" bson:"notes"`
	CreatedAt time.Time `json:"created_at" bson:"created_at"`
	UpdatedAt time.Time `json:"updated_at" bson:"updated_at"`
}

type CreateNPSAccountRequest struct {
	AccountHolderName string         `json:"account_holder_name" binding:"required"`
	PRAN              string         `json:"pran" binding:"required"`
	AccountType       NPSAccountType `json:"account_type" binding:"required"`
	FundManager       string         `json:"fund_manager" binding:"required"`
	DateOfJoining     string         `json:"date_of_joining" binding:"required"`
	EquityPct         float64        `json:"equity_pct"`
	CorporateBondPct  float64        `json:"corporate_bond_pct"`
	GovtSecPct        float64        `json:"govt_sec_pct"`
	AlternatePct      float64        `json:"alternate_pct"`
	CurrentValue      float64        `json:"current_value"`
	Notes             string         `json:"notes"`
}

type UpdateNPSAccountRequest struct {
	AccountHolderName string  `json:"account_holder_name"`
	FundManager       string  `json:"fund_manager"`
	EquityPct         float64 `json:"equity_pct"`
	CorporateBondPct  float64 `json:"corporate_bond_pct"`
	GovtSecPct        float64 `json:"govt_sec_pct"`
	AlternatePct      float64 `json:"alternate_pct"`
	CurrentValue      float64 `json:"current_value"`
	Notes             string  `json:"notes"`
}

type AddNPSContributionRequest struct {
	Date   string  `json:"date" binding:"required"`
	Amount float64 `json:"amount" binding:"required"`
	Type   string  `json:"type" binding:"required"` // self, employer
}

type NPSStatement struct {
	PeriodFrom   string                    `json:"period_from" bson:"period_from"`
	PeriodTo     string                    `json:"period_to" bson:"period_to"`
	Holdings     []NPSStatementHolding     `json:"holdings" bson:"holdings"`
	Transactions []NPSStatementTransaction `json:"transactions" bson:"transactions"`
}

type NPSStatementHolding struct {
	Scheme NPSFundChoice `json:"scheme" bson:"scheme"`
	// Variant is the NAV class under the multiple-NAV framework: "standard", "direct" or "gs".
	Variant string  `json:"variant,omitempty" bson:"variant,omitempty"`
	Value   float64 `json:"value" bson:"value"`
	Units   float64 `json:"units" bson:"units"`
	NAV     float64 `json:"nav" bson:"nav"`
}

// NPSNAVValuation records how CurrentValue was last derived from published NAVs.
type NPSNAVValuation struct {
	NAVDate            string               `json:"nav_date" bson:"nav_date"`
	UnitsAsOf          string               `json:"units_as_of" bson:"units_as_of"`
	HoldingsValue      float64              `json:"holdings_value" bson:"holdings_value"`
	ContributionsAfter float64              `json:"contributions_after" bson:"contributions_after"`
	Schemes            []NPSSchemeValuation `json:"schemes" bson:"schemes"`
	UpdatedAt          time.Time            `json:"updated_at" bson:"updated_at"`
}

type NPSSchemeValuation struct {
	Scheme     NPSFundChoice `json:"scheme" bson:"scheme"`
	SchemeID   string        `json:"scheme_id" bson:"scheme_id"`
	SchemeName string        `json:"scheme_name" bson:"scheme_name"`
	Units      float64       `json:"units" bson:"units"`
	NAV        float64       `json:"nav" bson:"nav"`
	Value      float64       `json:"value" bson:"value"`
}

type NPSNAVRefreshResult struct {
	AccountID string `json:"account_id"`
	Status    string `json:"status"` // updated, skipped, failed
	Message   string `json:"message,omitempty"`
}

type NPSStatementTransaction struct {
	Scheme      NPSFundChoice `json:"scheme" bson:"scheme"`
	Date        string        `json:"date" bson:"date"`
	Description string        `json:"description" bson:"description"`
	Amount      *float64      `json:"amount,omitempty" bson:"amount,omitempty"`
	NAV         *float64      `json:"nav,omitempty" bson:"nav,omitempty"`
	Units       float64       `json:"units" bson:"units"`
}

type ImportNPSStatementRequest struct {
	NPSStatement
	PRAN          string                      `json:"pran"`
	AccountType   NPSAccountType              `json:"account_type"`
	Contributions []AddNPSContributionRequest `json:"contributions"`
}
