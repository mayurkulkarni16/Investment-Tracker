package services

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"sync"
	"time"
)

const (
	gramsPerTroyOunce = 31.1034768
	goldQuoteMaxAge   = 24 * time.Hour
	goldQuoteRetry    = 15 * time.Minute
)

type GoldMarketRate struct {
	Rate24KPerGram float64   `json:"rate_24k_per_gram"`
	AsOf           time.Time `json:"as_of"`
	Stale          bool      `json:"stale"`
}

func (r GoldMarketRate) priceForPurity(purity float64) float64 {
	if purity == 0 {
		purity = 24
	}
	return round2(r.Rate24KPerGram * purity / 24)
}

type goldRateCache struct {
	mu       sync.Mutex
	fetch    func(context.Context) (GoldMarketRate, error)
	rate     GoldMarketRate
	fetchDay string
	retryAt  time.Time
	lastErr  error
}

func (c *goldRateCache) get(ctx context.Context, now time.Time) (GoldMarketRate, error) {
	c.mu.Lock()
	defer c.mu.Unlock()

	day := now.In(istZone).Format(time.DateOnly)
	if (c.fetchDay < day || now.Sub(c.rate.AsOf) > goldQuoteMaxAge) && !now.Before(c.retryAt) {
		// All requests share the result, even if the request that starts the fetch disconnects.
		fetchCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		rate, err := c.fetch(fetchCtx)
		cancel()
		c.lastErr = err
		if err != nil {
			log.Printf("Gold market rate refresh failed: %v", err)
			c.retryAt = now.Add(goldQuoteRetry)
		} else {
			c.rate, c.fetchDay, c.retryAt = rate, day, time.Time{}
			if now.Sub(rate.AsOf) > goldQuoteMaxAge {
				c.retryAt = now.Add(goldQuoteRetry)
			}
		}
	}
	rate := c.rate
	if rate.AsOf.IsZero() {
		return rate, c.lastErr
	}
	rate.Stale = c.fetchDay < day || now.Sub(rate.AsOf) > goldQuoteMaxAge
	return rate, nil
}

func fetchGoldMarketRate(ctx context.Context, client *http.Client, spotURL, fxURL string) (GoldMarketRate, error) {
	var spot struct {
		Symbol    string    `json:"symbol"`
		Currency  string    `json:"currency"`
		Price     float64   `json:"price"`
		UpdatedAt time.Time `json:"updatedAt"`
	}
	if err := decodeGoldQuote(ctx, client, spotURL, &spot); err != nil {
		return GoldMarketRate{}, fmt.Errorf("XAU spot quote: %w", err)
	}
	if spot.Symbol != "XAU" || spot.Currency != "USD" || !positiveFinite(spot.Price) ||
		spot.UpdatedAt.IsZero() || spot.UpdatedAt.After(time.Now().Add(5*time.Minute)) {
		return GoldMarketRate{}, fmt.Errorf("invalid XAU spot quote")
	}
	var fx struct {
		Base  string             `json:"base"`
		Rates map[string]float64 `json:"rates"`
	}
	if err := decodeGoldQuote(ctx, client, fxURL, &fx); err != nil {
		return GoldMarketRate{}, fmt.Errorf("USD/INR quote: %w", err)
	}
	rate := spot.Price * fx.Rates["INR"] / gramsPerTroyOunce
	if fx.Base != "USD" || !positiveFinite(rate) {
		return GoldMarketRate{}, fmt.Errorf("invalid USD/INR quote")
	}
	return GoldMarketRate{Rate24KPerGram: rate, AsOf: spot.UpdatedAt}, nil
}

func positiveFinite(value float64) bool {
	return value > 0 && !math.IsInf(value, 0)
}

func decodeGoldQuote(ctx context.Context, client *http.Client, url string, dest any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return err
	}
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("unexpected HTTP status %d", resp.StatusCode)
	}
	return json.NewDecoder(io.LimitReader(resp.Body, 16*1024)).Decode(dest)
}
