import cors from 'cors';
import express, { Express } from 'express';
import { createSearchRouter } from './api/searchRoutes';
import { createSupplierRouter } from './suppliers/routes';

export function createApp(): Express {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use(createSupplierRouter());
  app.use(createSearchRouter());

  return app;
}
