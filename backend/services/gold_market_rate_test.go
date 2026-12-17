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
		case "/spot":
			fmt.Fprintf(w, `{"symbol":"XAU","currency":"USD","price":3110.34768,"updatedAt":%q}`, asOf.Format(time.RFC3339))
		case "/fx":
			fmt.Fprint(w, `{"base":"USD","rates":{"INR":90}}`)
		case "/missing-inr":
			fmt.Fprint(w, `{"base":"USD","rates":{}}`)
		default:
			w.WriteHeader(http.StatusBadGateway)
		}
	}))
	defer server.Close()

	rate, err := fetchGoldMarketRate(t.Context(), server.Client(), server.URL+"/spot", server.URL+"/fx")
	if err != nil || rate.priceForPurity(24) != 9000 || rate.priceForPurity(22) != 8250 ||
		rate.priceForPurity(18) != 6750 || !rate.AsOf.Equal(asOf) {
		t.Fatalf("unexpected rate %+v (err %v)", rate, err)
	}
	for _, path := range []string{"/missing-inr", "/bad-gateway"} {
		if _, err := fetchGoldMarketRate(t.Context(), server.Client(), server.URL+"/spot", server.URL+path); err == nil {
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

func TestGoldRateRetriesAnOldProviderQuoteOnTheSameDay(t *testing.T) {
	now := time.Date(2026, 12, 21, 5, 0, 0, 0, time.UTC)
	fetches := 0
	cache := goldRateCache{fetch: func(context.Context) (GoldMarketRate, error) {
		fetches++
		asOf := now.Add(-48 * time.Hour)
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
	rate := GoldMarketRate{Rate24KPerGram: 9000, AsOf: now}
	for _, tc := range []struct {
		name, form, pricing string
		manual              bool
		stored, want        float64
		market              GoldMarketRate
	}{
		{"automatic physical", "physical", "current", false, 7000, 8250, rate},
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
