package services

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"regexp"
	"strconv"
	"sync"
	"time"
)

const (
	goldQuoteRetry  = 15 * time.Minute
	pngGoldRatesURL = "https://pngadgilandsons.com/wp-json/custom/v1/metal-rates"
	ibjaRatesURL    = "https://ibjarates.com/"

	GoldSourcePNG  = "png"
	GoldSourceIBJA = "ibja"
)

type GoldMarketRate struct {
	Rate24KPerGram float64         `json:"rate_24k_per_gram"`
	RatesByPurity  map[int]float64 `json:"rates_by_purity"`
	AsOf           time.Time       `json:"as_of"`
	Source         string          `json:"source"`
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
	// Rates are published once each morning; keep polling until today's quote appears.
	isOld := func(r GoldMarketRate) bool { return r.AsOf.In(istZone).Format(time.DateOnly) < day }
	if isOld(c.rate) && !now.Before(c.retryAt) {
		// All requests share the result, even if the request that starts the fetch disconnects.
		fetchCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 12*time.Second)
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

// fetchGoldRate prefers P. N. Gadgil & Sons' jeweller rates. Their site rejects
// requests from many cloud hosts, so it falls back to the IBJA benchmark rates.
func fetchGoldRate(ctx context.Context, client *http.Client, pngURL, ibjaURL string) (GoldMarketRate, error) {
	rate, pngErr := fetchPNGGoldRate(ctx, client, pngURL)
	if pngErr == nil {
		return rate, nil
	}
	rate, ibjaErr := fetchIBJAGoldRate(ctx, client, ibjaURL, time.Now())
	if ibjaErr != nil {
		return GoldMarketRate{}, errors.Join(pngErr, ibjaErr)
	}
	return rate, nil
}

func fetchPNGGoldRate(ctx context.Context, client *http.Client, url string) (GoldMarketRate, error) {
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
	body, err := getGoldQuote(ctx, client, url, 16*1024)
	if err == nil {
		err = json.Unmarshal(body, &quote)
	}
	if err != nil {
		return GoldMarketRate{}, fmt.Errorf("P. N. Gadgil & Sons gold quote: %w", err)
	}
	if !quote.Success || quote.Timestamp.IsZero() || quote.Timestamp.After(time.Now().Add(5*time.Minute)) {
		return GoldMarketRate{}, errors.New("P. N. Gadgil & Sons gold quote: invalid status or timestamp")
	}
	rates := map[int]float64{
		24: quote.Rates.Gold24K, 22: quote.Rates.Gold22K, 18: quote.Rates.Gold18K,
		14: quote.Rates.Gold14K, 9: quote.Rates.Gold9K,
	}
	if err := validateGoldRates(rates); err != nil {
		return GoldMarketRate{}, fmt.Errorf("P. N. Gadgil & Sons gold quote: %w", err)
	}
	return GoldMarketRate{Rate24KPerGram: rates[24], RatesByPurity: rates, AsOf: quote.Timestamp, Source: GoldSourcePNG}, nil
}

var (
	ibjaRatePattern = regexp.MustCompile(`id="lblGold(999|916|750|585)_(AM|PM)"[^>]*>\s*([0-9][0-9.,]*)\s*<`)
	// The "Previous 30 Days" PDF is re-uploaded with each day's rates; its name carries the IST upload time.
	ibjaDatePattern = regexp.MustCompile(`Pdf_\d+_(\d{14})`)
	ibjaKarats      = map[string]int{"999": 24, "916": 22, "750": 18, "585": 14}
)

func fetchIBJAGoldRate(ctx context.Context, client *http.Client, url string, now time.Time) (GoldMarketRate, error) {
	body, err := getGoldQuote(ctx, client, url, 1024*1024)
	if err != nil {
		return GoldMarketRate{}, fmt.Errorf("IBJA gold rates: %w", err)
	}
	date := ibjaDatePattern.FindSubmatch(body)
	if date == nil {
		return GoldMarketRate{}, errors.New("IBJA gold rates: publication date not found")
	}
	asOf, err := time.ParseInLocation("20060102150405", string(date[1]), istZone)
	if err != nil || asOf.After(now.Add(24*time.Hour)) {
		return GoldMarketRate{}, errors.New("IBJA gold rates: invalid publication date")
	}
	if asOf.After(now) {
		asOf = now
	}
	// Rates are per 10 g; the afternoon (PM) fix supersedes the morning one once published.
	am, pm := map[int]float64{}, map[int]float64{}
	for _, m := range ibjaRatePattern.FindAllSubmatch(body, -1) {
		value, err := strconv.ParseFloat(string(bytes.ReplaceAll(m[3], []byte(","), nil)), 64)
		if err != nil {
			continue
		}
		target := am
		if string(m[2]) == "PM" {
			target = pm
		}
		target[ibjaKarats[string(m[1])]] = value / 10
	}
	rates := map[int]float64{}
	for karat, value := range am {
		rates[karat] = value
		if pm[karat] > 0 {
			rates[karat] = pm[karat]
		}
	}
	if err := validateGoldRates(rates); err != nil {
		return GoldMarketRate{}, fmt.Errorf("IBJA gold rates: %w", err)
	}
	return GoldMarketRate{Rate24KPerGram: rates[24], RatesByPurity: rates, AsOf: asOf, Source: GoldSourceIBJA}, nil
}

// validateGoldRates requires 24K, 22K and 18K rates in descending order and drops other unusable rates.
func validateGoldRates(rates map[int]float64) error {
	for purity, price := range rates {
		if price > 0 && !math.IsInf(price, 0) {
			continue
		}
		if purity == 24 || purity == 22 || purity == 18 {
			return fmt.Errorf("invalid %dK rate", purity)
		}
		delete(rates, purity)
	}
	for _, purity := range []int{24, 22, 18} {
		if rates[purity] <= 0 {
			return fmt.Errorf("missing %dK rate", purity)
		}
	}
	if !(rates[24] > rates[22] && rates[22] > rates[18]) {
		return errors.New("rates are not ordered by purity")
	}
	return nil
}

func getGoldQuote(ctx context.Context, client *http.Client, url string, limit int64) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("unexpected HTTP status %d", resp.StatusCode)
	}
	return io.ReadAll(io.LimitReader(resp.Body, limit))
}
