import { randomUUID } from 'crypto';
import { Router, Request, Response } from 'express';
import { WorkflowFailedError } from '@temporalio/client';
import { config } from '../config';
import { getTemporalClient } from '../temporal/client';
import { hotelRateComparisonWorkflow } from '../temporal/workflows';
import { HotelSearchInput, SupplierSimulationMode } from '../types';

const VALID_MODES: SupplierSimulationMode[] = [
  'normal',
  'delay',
  'timeout',
  'empty',
  'error',
  'flaky',
  'random',
];

function parseOptionalMode(value: unknown): SupplierSimulationMode | undefined {
  if (typeof value === 'string' && VALID_MODES.includes(value as SupplierSimulationMode)) {
    return value as SupplierSimulationMode;
  }
  return undefined;
}

function validateSearchParams(raw: Record<string, unknown>): {
  input?: HotelSearchInput;
  error?: string;
} {
  const city = typeof raw.city === 'string' ? raw.city.trim() : '';
  const checkIn = typeof raw.checkIn === 'string' ? raw.checkIn.trim() : '';
  const checkOut = typeof raw.checkOut === 'string' ? raw.checkOut.trim() : '';

  if (!city) {
    return { error: 'City is required.' };
  }
  if (!checkIn || !checkOut) {
    return { error: 'Both check-in and check-out dates are required.' };
  }

  const checkInDate = Date.parse(checkIn);
  const checkOutDate = Date.parse(checkOut);
  if (Number.isNaN(checkInDate) || Number.isNaN(checkOutDate)) {
    return { error: 'Check-in and check-out must be valid dates (YYYY-MM-DD).' };
  }
  if (checkOutDate <= checkInDate) {
    return { error: 'Check-out date must be after check-in date.' };
  }

  return {
    input: {
      city,
      checkIn,
      checkOut,
      requestId: randomUUID(),
      supplierAMode: parseOptionalMode(raw.supplierAMode),
      supplierBMode: parseOptionalMode(raw.supplierBMode),
      supplierTimeoutMs: config.supplierTimeoutMs,
    },
  };
}

function extractWorkflowErrorMessage(err: unknown): string {
  if (err instanceof WorkflowFailedError) {
    return err.cause?.message || err.message;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return 'An unexpected error occurred while searching hotels.';
}

async function handleSearchHotels(req: Request, res: Response): Promise<void> {
  const payload =
    req.method === 'POST'
      ? ((req.body ?? {}) as Record<string, unknown>)
      : (req.query as Record<string, unknown>);

  const { input, error } = validateSearchParams(payload);
  if (error || !input) {
    res.status(400).json({ error: error || 'Invalid search parameters.' });
    return;
  }

  let clientAborted = false;
  let workflowId = `hotel-search-${input.requestId}`;

  try {
    const client = await getTemporalClient();
    const handle = await client.workflow.start(hotelRateComparisonWorkflow, {
      taskQueue: config.temporalTaskQueue,
      workflowId,
      args: [input],
    });

    const onClientClose = () => {
      if (!res.writableEnded) {
        clientAborted = true;
        handle.cancel().catch((cancelErr) => {
          console.warn(`[API] Failed to cancel workflow ${workflowId}:`, cancelErr);
        });
      }
    };

    res.once('close', onClientClose);

    try {
      const result = await handle.result();
      res.off('close', onClientClose);

      if (res.writableEnded || clientAborted) {
        return;
      }

      if (result.status === 'no_hotels_found') {
        res.status(200).json({
          status: 'no_hotels_found',
          message: result.message,
          warnings: result.warnings,
          workflowId,
        });
        return;
      }

      res.status(200).json({
        status: 'found',
        hotelId: result.bestRate.hotelId,
        hotelName: result.bestRate.name,
        price: result.bestRate.price,
        supplier: result.bestRate.supplier,
        warnings: result.warnings,
        workflowId,
      });
    } finally {
      res.off('close', onClientClose);
    }
  } catch (err) {
    if (clientAborted || res.writableEnded) {
      return;
    }

    const message = extractWorkflowErrorMessage(err);
    const statusCode = err instanceof WorkflowFailedError ? 502 : 500;
    res.status(statusCode).json({
      error: message,
      workflowId,
    });
  }
}

export function createSearchRouter(): Router {
  const router = Router();

  router.post('/api/search-hotels', handleSearchHotels);
  router.get('/api/search-hotels', handleSearchHotels);

  return router;
}
