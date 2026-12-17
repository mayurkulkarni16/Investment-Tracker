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
	goldQuoteRetry  = 15 * time.Minute
	pngGoldRatesURL = "https://pngadgilandsons.com/wp-json/custom/v1/metal-rates"
)

type GoldMarketRate struct {
	Rate24KPerGram float64         `json:"rate_24k_per_gram"`
	RatesByPurity  map[int]float64 `json:"rates_by_purity"`
	AsOf           time.Time       `json:"as_of"`
	Stale          bool            `json:"stale"`
}

func (r GoldMarketRate) priceForPurity(purity float64) float64 {
	if purity == 0 {
		purity = 24
	}
	if karat := int(purity); float64(karat) == purity && r.RatesByPurity[karat] > 0 {
		return round2(r.RatesByPurity[karat])
	}
	return round2(r.Rate24KPerGram * purity / 24)
}

type goldRateCache struct {
	mu      sync.Mutex
	fetch   func(context.Context) (GoldMarketRate, error)
	rate    GoldMarketRate
	retryAt time.Time
	lastErr error
}

func (c *goldRateCache) get(ctx context.Context, now time.Time) (GoldMarketRate, error) {
	c.mu.Lock()
	defer c.mu.Unlock()

	day := now.In(istZone).Format(time.DateOnly)
	// The jeweller publishes once each morning; keep polling until today's quote appears.
	isOld := func(r GoldMarketRate) bool { return r.AsOf.In(istZone).Format(time.DateOnly) < day }
	if isOld(c.rate) && !now.Before(c.retryAt) {
		// All requests share the result, even if the request that starts the fetch disconnects.
		fetchCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		rate, err := c.fetch(fetchCtx)
		cancel()
		c.lastErr = err
		if err != nil {
			log.Printf("Gold market rate refresh failed: %v", err)
			c.retryAt = now.Add(goldQuoteRetry)
		} else {
			c.rate, c.retryAt = rate, time.Time{}
			if isOld(rate) {
				c.retryAt = now.Add(goldQuoteRetry)
			}
		}
	}
	rate := c.rate
	if rate.AsOf.IsZero() {
		return rate, c.lastErr
	}
	rate.Stale = isOld(rate)
	return rate, nil
}

func fetchGoldMarketRate(ctx context.Context, client *http.Client, url string) (GoldMarketRate, error) {
	var quote struct {
		Success   bool      `json:"success"`
		Timestamp time.Time `json:"timestamp"`
		Rates     struct {
			Gold24K float64 `json:"goldPrice24K"`
			Gold22K float64 `json:"goldPrice22K"`
			Gold18K float64 `json:"goldPrice18K"`
			Gold14K float64 `json:"goldPrice14K"`
			Gold9K  float64 `json:"goldPrice9K"`
		} `json:"rates"`
	}
	if err := decodeGoldQuote(ctx, client, url, &quote); err != nil {
		return GoldMarketRate{}, fmt.Errorf("P. N. Gadgil & Sons gold quote: %w", err)
	}
	if !quote.Success || quote.Timestamp.IsZero() || quote.Timestamp.After(time.Now().Add(5*time.Minute)) {
		return GoldMarketRate{}, fmt.Errorf("invalid P. N. Gadgil & Sons gold quote status or timestamp")
	}
	rates := map[int]float64{
		24: quote.Rates.Gold24K, 22: quote.Rates.Gold22K, 18: quote.Rates.Gold18K,
		14: quote.Rates.Gold14K, 9: quote.Rates.Gold9K,
	}
	for purity, price := range rates {
		if price > 0 && !math.IsInf(price, 0) {
			continue
		}
		if purity == 24 || purity == 22 || purity == 18 {
			return GoldMarketRate{}, fmt.Errorf("invalid %dK rate in P. N. Gadgil & Sons gold quote", purity)
		}
		delete(rates, purity)
	}
	return GoldMarketRate{Rate24KPerGram: rates[24], RatesByPurity: rates, AsOf: quote.Timestamp}, nil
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
