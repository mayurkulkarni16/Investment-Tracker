package services

import (
	"strings"
	"testing"
	"time"

	"investment-tracker/models"
)

const npsNAVReportFixture = "ID\tDATE OF NAV\tPFM NAME\tSCHEME ID\tSCHEME NAME\tNAV VALUE\r\n" +
	"1\t2026-12-16\tSBI Pension Funds Pvt. Ltd.\tSM001003\tSBI PENSION FUND SCHEME E - TIER I\t58.9921\r\n" +
	"159\t2026-12-16\tHDFC Pension Fund Management Limited\tSM008001\tHDFC PENSION MANAGEMENT COMPANY LIMITED SCHEME E - TIER I\t56.4547\r\n" +
	"160\t2026-12-16\tHDFC Pension Fund Management Limited\tSM008002\tHDFC PENSION MANAGEMENT COMPANY LIMITED SCHEME C - TIER I\t30.9119\r\n" +
	"161\t2026-12-16\tHDFC Pension Fund Management Limited\tSM008003\tHDFC PENSION MANAGEMENT COMPANY LIMITED SCHEME G - TIER I\t29.0272\r\n" +
	"162\t2026-12-16\tHDFC Pension Fund Management Limited\tSM008004\tHDFC PENSION MANAGEMENT COMPANY LIMITED SCHEME E - TIER II\t49.3452\r\n" +
	"167\t2026-12-16\tHDFC Pension Fund Management Limited\tSM008011\tHDFC NPS SURAKSHIT INCOME FUND - POP\t10.0368\r\n" +
	"180\t2026-12-16\tHDFC Pension Fund Management Limited\tSM008018\tHDFC PENSION MANAGEMENT COMPANY LIMITED SCHEME E - TIER I DIRECT\t56.583\r\n" +
	"181\t2026-12-16\tHDFC Pension Fund Management Limited\tSM008015\tHDFC PENSION MANAGEMENT COMPANY LIMITED SCHEME E - TIER I GS\t56.5936\r\n" +
	"200\t2026-12-16\tICICI Pension Fund Management Limited\tSM007001\tICICI PRUDENTIAL PENSION FUND SCHEME E - TIER I\t60.1\r\n" +
	"210\t2026-12-16\tDSP PENSION FUND MANAGERS PRIVATE LIMITED\tSM014001\tNPS TRUST A/C DSP PENSION FUND MANAGERS PRIVATE LIMITED SCHEME E - TIER I POP\t13.5\r\n" +
	"201\tbad\tBroken\tSM0\tX\tnot-a-number\r\n"

func npsNAVFixtureRows(t *testing.T) []NPSNAVRow {
	t.Helper()
	rows, err := parseNPSNAVReport(strings.NewReader(npsNAVReportFixture))
	if err != nil {
		t.Fatal(err)
	}
	return rows
}

func TestParseNPSNAVReport(t *testing.T) {
	rows := npsNAVFixtureRows(t)
	if len(rows) != 10 {
		t.Fatalf("got %d rows, want 10 (malformed row skipped)", len(rows))
	}
	if r := rows[1]; r.Date != "2026-12-16" || r.SchemeID != "SM008001" || r.NAV != 56.4547 {
		t.Fatalf("unexpected row %+v", r)
	}
	if _, err := parseNPSNAVReport(strings.NewReader("<html>maintenance</html>")); err == nil {
		t.Fatal("expected error for unexpected format")
	}
}

func TestMatchPFM(t *testing.T) {
	rows := npsNAVFixtureRows(t)
	for manager, want := range map[string]string{
		"HDFC":              "HDFC Pension Fund Management Limited",
		"HDFC Pension Fund": "HDFC Pension Fund Management Limited",
		"sbi":               "SBI Pension Funds Pvt. Ltd.",
		"ICICI Prudential":  "ICICI Pension Fund Management Limited",
	} {
		got, err := matchPFM(manager, rows)
		if err != nil || got != want {
			t.Errorf("matchPFM(%q) = %q, %v; want %q", manager, got, err, want)
		}
	}
	for _, manager := range []string{"", "Pension Fund", "Kotak"} {
		if got, err := matchPFM(manager, rows); err == nil {
			t.Errorf("matchPFM(%q) = %q, want error", manager, got)
		}
	}
}

func TestFindSchemeNAV(t *testing.T) {
	rows := npsNAVFixtureRows(t)
	pfm := "HDFC Pension Fund Management Limited"
	for _, tc := range []struct{ scheme, tier, variant, want string }{
		{"E", "I", "standard", "SM008001"},
		{"E", "I", "direct", "SM008018"},
		{"E", "I", "gs", "SM008015"},
		{"E", "II", "standard", "SM008004"},
		{"G", "I", "standard", "SM008003"},
	} {
		row, ok := findSchemeNAV(rows, pfm, tc.scheme, tc.tier, tc.variant)
		if !ok || row.SchemeID != tc.want {
			t.Errorf("findSchemeNAV(%s, %s, %s) = %s, %v; want %s", tc.scheme, tc.tier, tc.variant, row.SchemeID, ok, tc.want)
		}
	}
	if _, ok := findSchemeNAV(rows, pfm, "A", "I", "standard"); ok {
		t.Error("expected no NAV for a scheme the report lacks")
	}
	if row, ok := findSchemeNAV(rows, "DSP PENSION FUND MANAGERS PRIVATE LIMITED", "E", "I", "standard"); !ok || row.SchemeID != "SM014001" {
		t.Errorf("POP-labelled regular scheme not matched: %+v, %v", row, ok)
	}
}

func TestValueNPSAccount(t *testing.T) {
	rows := npsNAVFixtureRows(t)
	account := &models.NPSAccount{
		AccountType: models.NPSTierI,
		FundManager: "HDFC",
		Statements: []models.NPSStatement{
			{PeriodTo: "2023-03-31", Holdings: []models.NPSStatementHolding{{Scheme: "E", Units: 1}}},
			{PeriodTo: "2024-03-31", Holdings: []models.NPSStatementHolding{
				{Scheme: "E", Units: 100},
				{Scheme: "C", Units: 10, Variant: "standard"},
				{Scheme: "A", Units: 0},
			}},
		},
		Contributions: []models.NPSContribution{
			{Date: time.Date(2024, 3, 31, 0, 0, 0, 0, time.UTC), Amount: 999},
			{Date: time.Date(2024, 4, 15, 0, 0, 0, 0, time.UTC), Amount: 5000},
		},
	}
	v, err := valueNPSAccount(account, rows, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	// 100 x 56.4547 + 10 x 30.9119; only the contribution after 31-Mar-2024 is added.
	if v.UnitsAsOf != "2024-03-31" || v.NAVDate != "2026-12-16" || v.HoldingsValue != 5954.59 || v.ContributionsAfter != 5000 || len(v.Schemes) != 2 {
		t.Fatalf("unexpected valuation %+v", v)
	}

	account.Statements[1].Holdings[0].Variant = "direct"
	if v, err = valueNPSAccount(account, rows, time.Now()); err != nil || v.Schemes[0].SchemeID != "SM008018" {
		t.Fatalf("direct variant not priced: %+v, %v", v, err)
	}

	account.Statements[1].Holdings = append(account.Statements[1].Holdings, models.NPSStatementHolding{Scheme: "A", Units: 5})
	if _, err := valueNPSAccount(account, rows, time.Now()); err == nil {
		t.Fatal("expected failure when a held scheme has no NAV")
	}
	if _, err := valueNPSAccount(&models.NPSAccount{AccountType: models.NPSTierI, FundManager: "HDFC"}, rows, time.Now()); err != errNoNPSStatement {
		t.Fatalf("got %v, want errNoNPSStatement", err)
	}
}
