import { createApp } from './app';
import { config } from './config';
import { closeTemporalClient } from './temporal/client';

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`[Backend API] Server listening on http://localhost:${config.port}`);
  console.log(`[Backend API] Search endpoint: POST http://localhost:${config.port}/api/search-hotels`);
  console.log(`[Backend API] Mock suppliers: /supplierA/hotels & /supplierB/hotels`);
});

async function shutdown(): Promise<void> {
  console.log('[Backend API] Shutting down...');
  server.close(async () => {
    await closeTemporalClient();
    process.exit(0);
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
