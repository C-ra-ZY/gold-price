import { describe, test, expect, mock, beforeEach } from 'bun:test';
import { fetchMarketData } from '../market-data.ts';

// Kitco CSV: symbol, currency, unit, timestamp, bid, ask, mid, change, changePercent, low, high
const mockKitcoCsv = 'AU,USD,OUNCE,2026-03-04 21:55:01,2649.50,2650.50,2650.50,12.30,0.47,2620.00,2660.00\n';

const mockGoldFallbackResponse = {
  name: 'Gold',
  price: 2650.5,
  symbol: 'XAU',
  updatedAt: '2026-03-05T02:38:46Z',
  updatedAtReadable: 'a few seconds ago',
};

const mockFxResponse = {
  USDCNY: { Exrate: 7.24, UTC: '2026-03-05T01:00:00Z' },
  USDCNH: { Exrate: 7.25, UTC: '2026-03-05T01:00:00Z' },
};

beforeEach(() => {
  mock.restore();
});

describe('fetchMarketData', () => {
  test('returns data from primary gold source (Kitco) on success', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock(async (url: string | URL | Request) => {
      const urlStr = typeof url === 'string' ? url : url.toString();
      if (urlStr.includes('kitco.com')) {
        return new Response(mockKitcoCsv);
      }
      if (urlStr.includes('rter.info')) {
        return new Response(JSON.stringify(mockFxResponse));
      }
      return originalFetch(url);
    }) as unknown as typeof fetch;

    const data = await fetchMarketData();

    // Gold data from primary source (Kitco CSV mid price)
    expect(data.gold.usdPerOunce).toBe(2650.5);
    expect(data.gold.lastUpdated).toBe('2026-03-04 21:55:01');
    expect(data.gold.changeUsd).toBe(12.3);
    expect(data.gold.changePercent).toBe(0.47);
    expect(data.gold.previousClose).toBeCloseTo(2650.5 - 12.3, 2);
    expect(data.gold.source).toContain('kitco.com');

    // FX data
    expect(data.fx.usdToCny).toBe(7.24);
    expect(data.fx.usdToCnh).toBe(7.25);
    expect(data.fx.source).toContain('rter.info');

    // Computed data
    const expectedCnyPerGram = (2650.5 * 7.24) / 31.1034768;
    expect(data.computed.cnyPerGram).toBeCloseTo(expectedCnyPerGram, 2);
    expect(data.computed.gramsPerOunce).toBe(31.1034768);
    expect(data.computed.usdPerGram).toBeCloseTo(2650.5 / 31.1034768, 2);
    expect(data.computed.cnyPerOunce).toBeCloseTo(2650.5 * 7.24, 2);

    // Metadata
    expect(data.fetchedAt).toBeDefined();
    expect(new Date(data.fetchedAt).getTime()).not.toBeNaN();
  });

  test('falls back to gold-api.com when primary source fails', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock(async (url: string | URL | Request) => {
      const urlStr = typeof url === 'string' ? url : url.toString();
      if (urlStr.includes('kitco.com')) {
        return new Response('Forbidden', { status: 403 });
      }
      if (urlStr.includes('gold-api.com')) {
        return new Response(JSON.stringify(mockGoldFallbackResponse));
      }
      if (urlStr.includes('rter.info')) {
        return new Response(JSON.stringify(mockFxResponse));
      }
      return originalFetch(url);
    }) as unknown as typeof fetch;

    const data = await fetchMarketData();

    // Gold data from fallback source
    expect(data.gold.usdPerOunce).toBe(2650.5);
    expect(data.gold.source).toContain('gold-api.com');
    // Fallback doesn't provide change data
    expect(data.gold.changeUsd).toBeNull();
    expect(data.gold.changePercent).toBeNull();
    expect(data.gold.previousClose).toBeNull();

    // FX + computed still work
    expect(data.fx.usdToCny).toBe(7.24);
    expect(data.computed.cnyPerGram).toBeCloseTo((2650.5 * 7.24) / 31.1034768, 2);
  });

  test('falls back when primary returns invalid CSV', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock(async (url: string | URL | Request) => {
      const urlStr = typeof url === 'string' ? url : url.toString();
      if (urlStr.includes('kitco.com')) {
        return new Response('invalid,csv,data\n');
      }
      if (urlStr.includes('gold-api.com')) {
        return new Response(JSON.stringify(mockGoldFallbackResponse));
      }
      if (urlStr.includes('rter.info')) {
        return new Response(JSON.stringify(mockFxResponse));
      }
      return originalFetch(url);
    }) as unknown as typeof fetch;

    const data = await fetchMarketData();

    // Should fall back gracefully
    expect(data.gold.usdPerOunce).toBe(2650.5);
    expect(data.gold.source).toContain('gold-api.com');
  });

  test('throws when both gold sources fail', async () => {
    globalThis.fetch = mock(async (url: string | URL | Request) => {
      const urlStr = typeof url === 'string' ? url : url.toString();
      if (urlStr.includes('kitco.com')) {
        return new Response('Forbidden', { status: 403 });
      }
      if (urlStr.includes('gold-api.com')) {
        return new Response('Server Error', { status: 500 });
      }
      return new Response(JSON.stringify(mockFxResponse));
    }) as unknown as typeof fetch;

    await expect(fetchMarketData()).rejects.toThrow('Request failed [500]');
  });

  test('throws when FX rates are missing', async () => {
    globalThis.fetch = mock(async (url: string | URL | Request) => {
      const urlStr = typeof url === 'string' ? url : url.toString();
      if (urlStr.includes('kitco.com')) {
        return new Response(mockKitcoCsv);
      }
      return new Response(JSON.stringify({}));
    }) as unknown as typeof fetch;

    await expect(fetchMarketData()).rejects.toThrow('Missing USD to CNY/CNH');
  });

  test('throws on HTTP error from upstream', async () => {
    globalThis.fetch = mock(async () => {
      return new Response('Service Unavailable', { status: 503 });
    }) as unknown as typeof fetch;

    await expect(fetchMarketData()).rejects.toThrow('Request failed [503]');
  });
});
