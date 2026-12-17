package services

import (
	"bufio"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

// NPSNAVRow is one scheme's NAV from the NPS Trust daily report.
type NPSNAVRow struct {
	Date       string
	PFMName    string
	SchemeID   string
	SchemeName string
	NAV        float64
}

const npsNAVCacheTTL = time.Hour

// NPSNAVFetcher downloads the latest NAV of every NPS scheme from NPS Trust.
type NPSNAVFetcher struct {
	client *http.Client
	url    string

	mu        sync.Mutex
	rows      []NPSNAVRow
	fetchedAt time.Time
}

func NewNPSNAVFetcher() *NPSNAVFetcher {
	return &NPSNAVFetcher{
		client: &http.Client{Timeout: 20 * time.Second},
		url:    "https://npstrust.org.in/nav-report-excel",
	}
}

// LatestNAVs returns the latest published NAVs, cached briefly so refreshing
// many accounts costs one download.
func (f *NPSNAVFetcher) LatestNAVs() ([]NPSNAVRow, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.rows != nil && time.Since(f.fetchedAt) < npsNAVCacheTTL {
		return f.rows, nil
	}
	resp, err := f.client.Get(f.url)
	if err != nil {
		return nil, fmt.Errorf("failed to fetch NPS NAVs: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("NPS NAV report returned status %d", resp.StatusCode)
	}
	rows, err := parseNPSNAVReport(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return nil, err
	}
	f.rows, f.fetchedAt = rows, time.Now()
	return rows, nil
}

// parseNPSNAVReport reads the tab-separated report (served as .xls) whose
// header is: ID, DATE OF NAV, PFM NAME, SCHEME ID, SCHEME NAME, NAV VALUE.
func parseNPSNAVReport(r io.Reader) ([]NPSNAVRow, error) {
	scanner := bufio.NewScanner(r)
	scanner.Buffer(make([]byte, 64<<10), 1<<20)
	col := map[string]int{}
	var rows []NPSNAVRow
	for scanner.Scan() {
		cells := strings.Split(strings.TrimRight(scanner.Text(), "\r"), "\t")
		if len(col) == 0 {
			for i, c := range cells {
				col[strings.ToUpper(strings.TrimSpace(strings.TrimPrefix(c, "\ufeff")))] = i
			}
			for _, need := range []string{"DATE OF NAV", "PFM NAME", "SCHEME ID", "SCHEME NAME", "NAV VALUE"} {
				if _, ok := col[need]; !ok {
					return nil, fmt.Errorf("unexpected NPS NAV report format")
				}
			}
			continue
		}
		get := func(name string) string {
			if i := col[name]; i < len(cells) {
				return strings.TrimSpace(cells[i])
			}
			return ""
		}
		nav, err := strconv.ParseFloat(get("NAV VALUE"), 64)
		date := get("DATE OF NAV")
		if _, dateErr := time.Parse(time.DateOnly, date); err != nil || dateErr != nil || nav <= 0 || get("SCHEME ID") == "" {
			continue
		}
		rows = append(rows, NPSNAVRow{Date: date, PFMName: get("PFM NAME"), SchemeID: get("SCHEME ID"), SchemeName: get("SCHEME NAME"), NAV: nav})
	}
	if err := scanner.Err(); err != nil {
		return nil, fmt.Errorf("failed to read NPS NAV report: %w", err)
	}
	if len(rows) == 0 {
		return nil, fmt.Errorf("NPS NAV report had no NAVs")
	}
	return rows, nil
}

var (
	npsSchemePattern = regexp.MustCompile(`\bSCHEME\s+([ECGA])\s*-\s*TIER\s+(II|I)\b\s*(DIRECT|GS|POP)?\s*$`)
	pfmStopWords     = map[string]bool{"pension": true, "fund": true, "funds": true, "management": true, "manager": true, "company": true, "limited": true, "ltd": true, "pvt": true, "private": true, "the": true, "nps": true, "trust": true, "a/c": true, "of": true, "and": true}
	pfmTokenSplitter = regexp.MustCompile(`[^a-z0-9/]+`)
)

func pfmTokens(name string) []string {
	var tokens []string
	for _, t := range pfmTokenSplitter.Split(strings.ToLower(name), -1) {
		if t != "" && !pfmStopWords[t] {
			tokens = append(tokens, t)
		}
	}
	return tokens
}

// matchPFM returns the report PFM name sharing the most distinctive words with
// the account's fund manager (e.g. "ICICI Prudential" -> ICICI Pension Fund
// Management Limited); ties or no overlap are rejected.
func matchPFM(fundManager string, rows []NPSNAVRow) (string, error) {
	want := pfmTokens(fundManager)
	if len(want) == 0 {
		return "", invalidf("set the account's fund manager (e.g. HDFC, SBI, ICICI) to refresh NAV")
	}
	best, bestScore, tied := "", 0, false
	scored := map[string]bool{}
	for _, row := range rows {
		if scored[row.PFMName] {
			continue
		}
		scored[row.PFMName] = true
		have := map[string]bool{}
		for _, t := range pfmTokens(row.PFMName) {
			have[t] = true
		}
		score := 0
		for _, t := range want {
			if have[t] {
				score++
			}
		}
		switch {
		case score > bestScore:
			best, bestScore, tied = row.PFMName, score, false
		case score == bestScore && score > 0:
			tied = true
		}
	}
	if bestScore == 0 || tied {
		return "", invalidf("could not match fund manager %q to a single pension fund", fundManager)
	}
	return best, nil
}

// findSchemeNAV picks the NAV for a scheme code, tier ("I"/"II") and variant
// ("standard", "direct", "gs") among one PFM's rows.
func findSchemeNAV(rows []NPSNAVRow, pfm, scheme, tier, variant string) (NPSNAVRow, bool) {
	want := ""
	switch variant {
	case "direct":
		want = "DIRECT"
	case "gs":
		want = "GS"
	}
	var found []NPSNAVRow
	for _, row := range rows {
		if row.PFMName != pfm {
			continue
		}
		m := npsSchemePattern.FindStringSubmatch(strings.ToUpper(strings.Join(strings.Fields(row.SchemeName), " ")))
		// Some PFMs label the regular (non-direct) scheme "POP".
		if m != nil && m[1] == scheme && m[2] == tier && strings.TrimSuffix(m[3], "POP") == want {
			found = append(found, row)
		}
	}
	if len(found) != 1 {
		return NPSNAVRow{}, false
	}
	return found[0], true
}
