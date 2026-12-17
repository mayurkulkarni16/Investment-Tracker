package services

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"investment-tracker/models"
)

func TestFetchGoldMarketRate(t *testing.T) {
	asOf := time.Now().UTC().Truncate(time.Second)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/metal-rates":
			fmt.Fprintf(w, `{"success":true,"timestamp":%q,"rates":{"goldPrice24K":12700,"goldPrice24K995":12670,"goldPrice22K":11684,"goldPrice18K":9843,"goldPrice14K":7620,"goldPrice9K":5080}}`, asOf.Format(time.RFC3339))
		case "/missing-18k":
			fmt.Fprintf(w, `{"success":true,"timestamp":%q,"rates":{"goldPrice24K":12700,"goldPrice22K":11684}}`, asOf.Format(time.RFC3339))
		case "/unsuccessful":
			fmt.Fprintf(w, `{"success":false,"timestamp":%q,"rates":{"goldPrice24K":12700,"goldPrice22K":11684,"goldPrice18K":9843}}`, asOf.Format(time.RFC3339))
		default:
			w.WriteHeader(http.StatusBadGateway)
		}
	}))
	defer server.Close()

	rate, err := fetchPNGGoldRate(t.Context(), server.Client(), server.URL+"/metal-rates")
	if err != nil || !rate.AsOf.Equal(asOf) {
		t.Fatalf("unexpected rate %+v (err %v)", rate, err)
	}
	for purity, want := range map[float64]float64{24: 12700, 22: 11684, 18: 9843, 14: 7620, 9: 5080, 20: 10583.33} {
		if got := rate.priceForPurity(purity); got != want {
			t.Errorf("%gK: got %g, want %g INR/g", purity, got, want)
		}
	}
	for _, path := range []string{"/missing-18k", "/unsuccessful", "/bad-gateway"} {
		if _, err := fetchPNGGoldRate(t.Context(), server.Client(), server.URL+path); err == nil {
			t.Errorf("%s: expected a provider error", path)
		}
	}
}

func TestGoldRateRefreshesAfterMidnightIST(t *testing.T) {
	now := time.Date(2026, 12, 17, 18, 29, 0, 0, time.UTC)
	fetches := 0
	cache := goldRateCache{fetch: func(context.Context) (GoldMarketRate, error) {
		fetches++
		switch fetches {
		case 1:
			return GoldMarketRate{Rate24KPerGram: 9000, AsOf: now}, nil
		case 2:
			return GoldMarketRate{}, errors.New("provider unavailable")
		default:
			return GoldMarketRate{Rate24KPerGram: 9100, AsOf: now.Add(17 * time.Minute)}, nil
		}
	}}
	for _, tc := range []struct {
		minutes int
		fetches int
		price   float64
		stale   bool
	}{
		{0, 1, 9000, false},
		{1, 2, 9000, true},
		{2, 2, 9000, true},
		{17, 3, 9100, false},
		{30, 3, 9100, false},
	} {
		rate, err := cache.get(t.Context(), now.Add(time.Duration(tc.minutes)*time.Minute))
		if err != nil || rate.Rate24KPerGram != tc.price || rate.Stale != tc.stale || fetches != tc.fetches {
			t.Errorf("+%dm: got %+v after %d fetches (err %v)", tc.minutes, rate, fetches, err)
		}
	}
}

func TestGoldRateRetriesYesterdaysQuoteUntilTodaysIsPublished(t *testing.T) {
	now := time.Date(2026, 12, 21, 3, 30, 0, 0, time.UTC) // 09:00 IST
	fetches := 0
	cache := goldRateCache{fetch: func(context.Context) (GoldMarketRate, error) {
		fetches++
		asOf := now.Add(-23 * time.Hour) // yesterday's 10:00 IST quote, under 24h old
		if fetches > 1 {
			asOf = now
		}
		return GoldMarketRate{Rate24KPerGram: 9000, AsOf: asOf}, nil
	}}
	for _, delay := range []time.Duration{0, time.Minute, 16 * time.Minute} {
		rate, err := cache.get(t.Context(), now.Add(delay))
		if err != nil || rate.Stale != (delay < 16*time.Minute) {
			t.Errorf("after %v: got %+v (err %v)", delay, rate, err)
		}
	}
	if fetches != 2 {
		t.Errorf("got %d fetches, want 2", fetches)
	}
}

func TestValueGoldHoldingUsesMarketOnlyForAutomaticGramHoldings(t *testing.T) {
	now := time.Now()
	rate := GoldMarketRate{Rate24KPerGram: 12700, RatesByPurity: map[int]float64{24: 12700, 22: 11684, 18: 9843}, AsOf: now}
	for _, tc := range []struct {
		name, form, pricing string
		manual              bool
		stored, want        float64
		market              GoldMarketRate
	}{
		{"automatic physical", "physical", "current", false, 7000, 11684, rate},
		{"market outage with saved price", "physical", "unavailable", false, 7000, 7000, GoldMarketRate{}},
		{"market outage without saved price", "physical", "unavailable", false, 0, 0, GoldMarketRate{}},
		{"manual override", "physical", "", true, 7000, 7000, rate},
		{"ETF uses unit price", "etf", "", false, 90, 90, rate},
	} {
		t.Run(tc.name, func(t *testing.T) {
			g := models.GoldHolding{Form: tc.form, Purity: 22, Quantity: 10, PurchasePrice: 75000, CurrentPrice: tc.stored, ManualPrice: tc.manual}
			valueGoldHolding(&g, tc.market, now)
			wantValue := tc.want * g.Quantity
			if tc.want == 0 {
				wantValue = 75000
			}
			if g.CurrentPrice != tc.want || g.CurrentValue != wantValue || g.MarketPricing != tc.pricing ||
				g.StoredPrice != tc.stored || g.PurchasePrice != 75000 {
				t.Fatalf("unexpected valuation %+v", g)
			}
			if tc.pricing == "current" && (g.PriceUpdatedAt == nil || !g.PriceUpdatedAt.Equal(now)) {
				t.Fatalf("missing quote timestamp: %v", g.PriceUpdatedAt)
			}
		})
	}
}

const ibjaFixture = `<a href="/uploads/Pdf_6466_20261217073520130.pdf">Previous 30 Days</a>
<span id="lblGold999_AM">1,25,550</span><span id="lblGold999_PM">125600</span>
<span id="lblGold995_AM">125050</span>
<span id="lblGold916_AM">115000</span><span id="lblGold916_PM">0</span>
<span id="lblGold750_AM">94160</span><span id="lblGold585_AM">73440</span>`

func TestFetchIBJAGoldRate(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" {
			fmt.Fprint(w, ibjaFixture)
			return
		}
		fmt.Fprint(w, `<span id="lblGold999_AM">125550</span>`)
	}))
	defer server.Close()

	now := time.Date(2026, 12, 17, 12, 0, 0, 0, istZone)
	rate, err := fetchIBJAGoldRate(t.Context(), server.Client(), server.URL+"/", now)
	if err != nil || rate.Source != GoldSourceIBJA || !rate.AsOf.Equal(time.Date(2026, 12, 17, 7, 35, 20, 0, istZone)) {
		t.Fatalf("unexpected rate %+v (err %v)", rate, err)
	}
	for purity, want := range map[float64]float64{24: 12560, 22: 11500, 18: 9416, 14: 7344} {
		if got := rate.priceForPurity(purity); got != want {
			t.Errorf("%gK: got %g, want %g INR/g", purity, got, want)
		}
	}
	if _, err := fetchIBJAGoldRate(t.Context(), server.Client(), server.URL+"/partial", now); err == nil {
		t.Error("expected an error for a page without a date and full rates")
	}
}

func TestFetchGoldRateFallsBackToIBJA(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/ibja" {
			fmt.Fprint(w, ibjaFixture)
			return
		}
		w.WriteHeader(http.StatusForbidden)
	}))
	defer server.Close()

	rate, err := fetchGoldRate(t.Context(), server.Client(), server.URL+"/png", server.URL+"/ibja")
	if err != nil || rate.Source != GoldSourceIBJA || rate.Rate24KPerGram != 12560 {
		t.Fatalf("expected IBJA fallback, got %+v (err %v)", rate, err)
	}
	if _, err := fetchGoldRate(t.Context(), server.Client(), server.URL+"/png", server.URL+"/down"); err == nil {
		t.Error("expected an error when both providers fail")
	}
}
