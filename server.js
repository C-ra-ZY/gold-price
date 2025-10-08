const express = require('express');
const path = require('path');
const { Agent, setGlobalDispatcher } = require('undici');

setGlobalDispatcher(
  new Agent({
    connect: {
      tls: {
        minVersion: 'TLSv1',
      },
    },
  }),
);

const app = express();

const PORT = process.env.PORT || 3000;
const GOLD_API_URL = 'https://data-asg.goldprice.org/dbXRates/USD';
const FX_API_URL = 'https://tw.rter.info/capi.php';
const OUNCE_TO_GRAM = 31.1034768;

app.use(express.static(path.join(__dirname, 'public')));

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Request failed [${response.status}] ${url}`);
  }
  return response.json();
}

async function fetchMarketData() {
  const [goldRaw, fxRaw] = await Promise.all([
    fetchJson(GOLD_API_URL),
    fetchJson(FX_API_URL),
  ]);

  const goldItem = goldRaw?.items?.[0];
  if (!goldItem?.xauPrice) {
    throw new Error('Gold price unavailable from source');
  }

  const usdToCny = fxRaw?.USDCNY?.Exrate;
  const usdToCnh = fxRaw?.USDCNH?.Exrate;
  if (!usdToCny || !usdToCnh) {
    throw new Error('Missing USD to CNY/CNH exchange rates');
  }

  const cnyPerGram = (goldItem.xauPrice * usdToCny) / OUNCE_TO_GRAM;

  return {
    gold: {
      usdPerOunce: goldItem.xauPrice,
      lastUpdated: goldRaw?.date ?? null,
      changeUsd: goldItem.chgXau ?? null,
      changePercent: goldItem.pcXau ?? null,
      previousClose: goldItem.xauClose ?? null,
      source: GOLD_API_URL,
    },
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
      usdPerGram: goldItem.xauPrice / OUNCE_TO_GRAM,
      cnyPerOunce: goldItem.xauPrice * usdToCny,
    },
    fetchedAt: new Date().toISOString(),
  };
}

app.get('/api/market-data', async (req, res) => {
  try {
    const data = await fetchMarketData();
    res.json(data);
  } catch (error) {
    console.error('[market-data] failed to load', error);
    res.status(502).json({ error: 'Failed to load market data' });
  }
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on http://0.0.0.0:${PORT}`);
});
