import { Router, Request, Response } from 'express';
import { config } from '../config';
import { SupplierSimulationMode } from '../types';
import { getMockHotels } from './mockData';

const flakyAttemptCounts = new Map<string, number>();

export function resetFlakyCounters(): void {
  flakyAttemptCounts.clear();
}

function waitWithAbort(ms: number, req: Request): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      req.off('close', onClose);
      resolve(true);
    }, ms);

    const onClose = () => {
      clearTimeout(timer);
      resolve(false);
    };

    req.once('close', onClose);
  });
}

function resolveMode(
  queryMode: unknown,
  defaultMode: SupplierSimulationMode
): SupplierSimulationMode {
  const validModes: SupplierSimulationMode[] = [
    'normal',
    'delay',
    'timeout',
    'empty',
    'error',
    'flaky',
    'random',
  ];
  if (typeof queryMode === 'string' && validModes.includes(queryMode as SupplierSimulationMode)) {
    return queryMode as SupplierSimulationMode;
  }
  return defaultMode;
}

function createSupplierHandler(supplier: 'A' | 'B') {
  return async (req: Request, res: Response): Promise<void> => {
    const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
    const checkIn = typeof req.query.checkIn === 'string' ? req.query.checkIn : '';
    const checkOut = typeof req.query.checkOut === 'string' ? req.query.checkOut : '';

    if (!city) {
      res.status(400).json({ error: 'Query parameter "city" is required' });
      return;
    }

    const defaultMode =
      supplier === 'A' ? config.defaultSupplierAMode : config.defaultSupplierBMode;
    let mode = resolveMode(req.query.mode, defaultMode);

    if (mode === 'random') {
      const modes: SupplierSimulationMode[] = ['normal', 'delay', 'empty', 'error'];
      mode = modes[Math.floor(Math.random() * modes.length)];
    }

    if (mode === 'error') {
      res.status(500).json({
        error: `Supplier ${supplier} encountered an internal server error`,
      });
      return;
    }

    if (mode === 'flaky') {
      const requestKey = `${supplier}:${req.query.requestId || `${city}:${checkIn}:${checkOut}`}`;
      const failCount = Number.parseInt(String(req.query.failCount || '2'), 10) || 2;
      const currentAttempt = (flakyAttemptCounts.get(requestKey) || 0) + 1;
      flakyAttemptCounts.set(requestKey, currentAttempt);

      if (currentAttempt <= failCount) {
        res.status(503).json({
          error: `Supplier ${supplier} transient failure (attempt ${currentAttempt}/${failCount})`,
        });
        return;
      }
    }

    if (mode === 'delay' || mode === 'timeout') {
      const defaultDelay = mode === 'timeout' ? 8000 : 1500;
      const parsedDelay = Number.parseInt(String(req.query.delayMs || ''), 10);
      const delayMs = Number.isFinite(parsedDelay) && parsedDelay >= 0 ? parsedDelay : defaultDelay;

      const completed = await waitWithAbort(delayMs, req);
      if (!completed || res.writableEnded) {
        return;
      }
    }

    if (mode === 'empty') {
      res.json([]);
      return;
    }

    const hotels = getMockHotels(supplier, city);
    res.json(hotels);
  };
}

export function createSupplierRouter(): Router {
  const router = Router();

  router.get('/supplierA/hotels', createSupplierHandler('A'));
  router.get('/supplierB/hotels', createSupplierHandler('B'));

  return router;
}
