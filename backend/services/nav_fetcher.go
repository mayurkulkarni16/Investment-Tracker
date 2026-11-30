package services

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"sort"
	"strconv"
	"sync"
	"time"
)

type NAVResponse struct {
	Meta map[string]interface{}   `json:"meta"`
	Data []map[string]interface{} `json:"data"`
}

// NAVPoint is one published NAV for a scheme, dated at UTC midnight.
type NAVPoint struct {
	Date time.Time
	NAV  float64
}

// NAVHistorySource looks up the NAV that applies to a transaction date.
type NAVHistorySource interface {
	// NAVOnOrAfter returns the NAV published on date, or the next one after it
	// (allotment on the next business day). ok is false when none is available yet.
	NAVOnOrAfter(schemeCode string, date time.Time) (point NAVPoint, ok bool, err error)
}

const (
	navHistoryTTL = 6 * time.Hour
	// A NAV more than this long after the due date belongs to some other event
	// (fund launch, data gap), not the next business day's allotment.
	maxNAVGap = 10 * 24 * time.Hour
)

type navHistoryEntry struct {
	points    []NAVPoint
	fetchedAt time.Time
}

type NAVFetcher struct {
	client  *http.Client
	baseURL string

	mu      sync.Mutex
	history map[string]navHistoryEntry
}

func NewNAVFetcher() *NAVFetcher {
	return &NAVFetcher{
		client:  &http.Client{Timeout: 10 * time.Second},
		baseURL: "https://api.mfapi.in",
		history: map[string]navHistoryEntry{},
	}
}

func (f *NAVFetcher) FetchLatestNAV(schemeCode string) (float64, error) {
	url := fmt.Sprintf("%s/mf/%s/latest", f.baseURL, schemeCode)

	resp, err := f.client.Get(url)
	if err != nil {
		return 0, fmt.Errorf("failed to fetch NAV: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return 0, fmt.Errorf("NAV API returned status %d", resp.StatusCode)
	}

	var navResp NAVResponse
	if err := json.NewDecoder(resp.Body).Decode(&navResp); err != nil {
		return 0, fmt.Errorf("failed to decode NAV response: %w", err)
	}

	if len(navResp.Data) == 0 {
		return 0, fmt.Errorf("no NAV data found for scheme %s", schemeCode)
	}

	navStr, ok := navResp.Data[0]["nav"].(string)
	if !ok {
		return 0, fmt.Errorf("unexpected NAV format")
	}

	nav, err := strconv.ParseFloat(navStr, 64)
	if err != nil {
		return 0, fmt.Errorf("failed to parse NAV value: %w", err)
	}

	return nav, nil
}

// FetchNAVHistory returns every published NAV for a scheme in date order.
// Results are cached so many SIPs in the same fund cost one request.
func (f *NAVFetcher) FetchNAVHistory(schemeCode string) ([]NAVPoint, error) {
	f.mu.Lock()
	if e, ok := f.history[schemeCode]; ok && time.Since(e.fetchedAt) < navHistoryTTL {
		f.mu.Unlock()
		return e.points, nil
	}
	f.mu.Unlock()

	resp, err := f.client.Get(fmt.Sprintf("%s/mf/%s", f.baseURL, schemeCode))
	if err != nil {
		return nil, fmt.Errorf("failed to fetch NAV history: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("NAV API returned status %d", resp.StatusCode)
	}
	var body struct {
		Data []struct {
			Date string `json:"date"`
			NAV  string `json:"nav"`
		} `json:"data"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 16<<20)).Decode(&body); err != nil {
		return nil, fmt.Errorf("failed to decode NAV history: %w", err)
	}
	points := make([]NAVPoint, 0, len(body.Data))
	for _, d := range body.Data {
		date, err := time.Parse("02-01-2006", d.Date)
		if err != nil {
			continue
		}
		nav, err := strconv.ParseFloat(d.NAV, 64)
		if err != nil || nav <= 0 {
			continue
		}
		points = append(points, NAVPoint{Date: date, NAV: nav})
	}
	if len(points) == 0 {
		return nil, fmt.Errorf("no NAV history found for scheme %s", schemeCode)
	}
	sort.Slice(points, func(i, j int) bool { return points[i].Date.Before(points[j].Date) })

	f.mu.Lock()
	f.history[schemeCode] = navHistoryEntry{points: points, fetchedAt: time.Now()}
	f.mu.Unlock()
	return points, nil
}

func (f *NAVFetcher) NAVOnOrAfter(schemeCode string, date time.Time) (NAVPoint, bool, error) {
	points, err := f.FetchNAVHistory(schemeCode)
	if err != nil {
		return NAVPoint{}, false, err
	}
	p, ok := navOnOrAfter(points, date)
	return p, ok, nil
}

// navOnOrAfter finds the first NAV dated on or after date in points (sorted
// ascending), provided it is close enough to be that date's allotment NAV.
func navOnOrAfter(points []NAVPoint, date time.Time) (NAVPoint, bool) {
	day := altCalendarDate(date)
	i := sort.Search(len(points), func(i int) bool { return !points[i].Date.Before(day) })
	if i == len(points) || points[i].Date.Sub(day) > maxNAVGap {
		return NAVPoint{}, false
	}
	return points[i], true
}
