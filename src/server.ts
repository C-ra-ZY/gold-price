import { Hono } from 'hono';
import { serveStatic } from 'hono/bun';
import { fetchMarketData } from './market-data.ts';

const app = new Hono();

const PORT = Number(process.env.PORT) || 3000;

// Static files from public/
app.use('/*', serveStatic({ root: './public' }));

// Market data API
app.get('/api/market-data', async (c) => {
  try {
    const data = await fetchMarketData();
    return c.json(data);
  } catch (error) {
    console.error('[market-data] failed to load', error);
    return c.json({ error: 'Failed to load market data' }, 502);
  }
});

console.log(`Server listening on http://0.0.0.0:${PORT}`);

export default {
  port: PORT,
  hostname: '0.0.0.0',
  fetch: app.fetch,
};
