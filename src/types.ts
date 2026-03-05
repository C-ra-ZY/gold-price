export interface GoldApiFreeResponse {
  name: string;
  price: number;
  symbol: string;
  updatedAt: string;
  updatedAtReadable: string;
}

export interface FxRateEntry {
  Exrate: number;
  UTC?: string;
}

export interface FxRawResponse {
  USDCNY?: FxRateEntry;
  USDCNH?: FxRateEntry;
}

export interface GoldData {
  usdPerOunce: number;
  lastUpdated: string | null;
  changeUsd: number | null;
  changePercent: number | null;
  previousClose: number | null;
  source: string;
}

export interface FxData {
  usdToCny: number;
  usdToCnyTimestamp: string | null;
  usdToCnh: number;
  usdToCnhTimestamp: string | null;
  source: string;
}

export interface ComputedData {
  cnyPerGram: number;
  gramsPerOunce: number;
  usdPerGram: number;
  cnyPerOunce: number;
}

export interface MarketData {
  gold: GoldData;
  fx: FxData;
  computed: ComputedData;
  fetchedAt: string;
}
