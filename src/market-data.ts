import type {
  GoldApiFreeResponse,
  FxRawResponse,
  GoldData,
  MarketData,
} from './types.ts';

const GOLD_API_URL = 'https://proxy.kitco.com/getPM?symbol=AU&currency=USD';
const GOLD_API_FALLBACK_URL = 'https://api.gold-api.com/price/XAU';
const FX_API_URL = 'https://tw.rter.info/capi.php';
const OUNCE_TO_GRAM = 31.1034768;

async function fetchJson<T>(url: string, headers?: Record<string, string>): Promise<T> {
  const response = await fetch(url, headers ? { headers } : undefined);
  if (!response.ok) {
    throw new Error(`Request failed [${response.status}] ${url}`);
  }
  return response.json() as Promise<T>;
}

async function fetchGoldPrimary(): Promise<GoldData> {
  const response = await fetch(GOLD_API_URL);
  if (!response.ok) {
    throw new Error(`Request failed [${response.status}] ${GOLD_API_URL}`);
  }

  const text = await response.text();
  const fields = text.trim().split(',');
  // CSV format: symbol, currency, unit, timestamp, bid, ask, mid, change, changePercent, low, high
  const mid = parseFloat(fields[6]);
  const change = parseFloat(fields[7]);
  const changePercent = parseFloat(fields[8]);

  if (!mid || isNaN(mid)) {
    throw new Error('Gold price unavailable from primary source');
  }

  return {
    usdPerOunce: mid,
    lastUpdated: fields[3] ?? null,
    changeUsd: isNaN(change) ? null : change,
    changePercent: isNaN(changePercent) ? null : changePercent,
    previousClose: isNaN(change) ? null : mid - change,
    source: GOLD_API_URL,
  };
}

async function fetchGoldFallback(): Promise<GoldData> {
  const data = await fetchJson<GoldApiFreeResponse>(GOLD_API_FALLBACK_URL);

  if (!data?.price) {
    throw new Error('Gold price unavailable from fallback source');
  }

  return {
    usdPerOunce: data.price,
    lastUpdated: data.updatedAt ?? null,
    changeUsd: null,
    changePercent: null,
    previousClose: null,
    source: GOLD_API_FALLBACK_URL,
  };
}

async function fetchGoldData(): Promise<GoldData> {
  try {
    return await fetchGoldPrimary();
  } catch (primaryError) {
    console.error('[market-data] primary gold source failed, trying fallback', primaryError);
    return await fetchGoldFallback();
  }
}

export async function fetchMarketData(): Promise<MarketData> {
  const [gold, fxRaw] = await Promise.all([
    fetchGoldData(),
    fetchJson<FxRawResponse>(FX_API_URL),
  ]);

  const usdToCny = fxRaw?.USDCNY?.Exrate;
  const usdToCnh = fxRaw?.USDCNH?.Exrate;
  if (!usdToCny || !usdToCnh) {
    throw new Error('Missing USD to CNY/CNH exchange rates');
  }

  const cnyPerGram = (gold.usdPerOunce * usdToCny) / OUNCE_TO_GRAM;

  return {
    gold,
    fx: {
      usdToCny,
      usdToCnyTimestamp: fxRaw?.USDCNY?.UTC ?? null,
      usdToCnh,
      usdToCnhTimestamp: fxRaw?.USDCNH?.UTC ?? null,
      source: FX_API_URL,
    },
    computed: {
      cnyPerGram,
      gramsPerOunce: OUNCE_TO_GRAM,
      usdPerGram: gold.usdPerOunce / OUNCE_TO_GRAM,
      cnyPerOunce: gold.usdPerOunce * usdToCny,
    },
    fetchedAt: new Date().toISOString(),
  };
}
