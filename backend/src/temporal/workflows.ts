import {
  ActivityCancellationType,
  ApplicationFailure,
  CancellationScope,
  isCancellation,
  proxyActivities,
  sleep,
} from '@temporalio/workflow';
import type * as activities from './activities';
import { selectBestRate } from './compare';
import {
  HotelSearchInput,
  HotelSearchWorkflowResult,
  SupplierHotel,
  SupplierName,
  SupplierOutcome,
} from '../types';

const DEFAULT_SUPPLIER_TIMEOUT_MS = 5000;

const { fetchSupplierA, fetchSupplierB } = proxyActivities<typeof activities>({
  startToCloseTimeout: '15s',
  cancellationType: ActivityCancellationType.TRY_CANCEL,
  retry: {
    initialInterval: '200ms',
    backoffCoefficient: 1.5,
    maximumInterval: '1s',
    maximumAttempts: 3,
  },
});

class SupplierTimeoutError extends Error {
  constructor(supplier: SupplierName, timeoutMs: number) {
    super(`${supplier} timed out after ${timeoutMs}ms`);
    this.name = 'SupplierTimeoutError';
  }
}

/**
 * Executes a single supplier activity inside a dedicated CancellationScope bounded by timeoutMs.
 *
 * - If the supplier takes longer than timeoutMs (5s default), its activity scope is cancelled
 *   and a timeout outcome is returned so the workflow can proceed with the other supplier's result.
 * - If the parent workflow itself is cancelled (user cancels mid-way), cancellation is rethrown
 *   so the workflow terminates gracefully as CANCELLED.
 */
async function fetchSupplierWithTimeout(
  supplier: SupplierName,
  fn: () => Promise<SupplierHotel[]>,
  timeoutMs: number
): Promise<SupplierOutcome> {
  const activityScope = new CancellationScope({ cancellable: true });
  const timerScope = new CancellationScope({ cancellable: true });
  let timedOut = false;

  const activityPromise = activityScope.run(fn);
  const timeoutPromise = new Promise<never>((_, reject) => {
    timerScope
      .run(() => sleep(timeoutMs))
      .then(() => {
        timedOut = true;
        activityScope.cancel();
        reject(new SupplierTimeoutError(supplier, timeoutMs));
      })
      .catch(() => {
        // Timer cancelled because the activity settled first or the workflow was cancelled
      });
  });

  try {
    const hotels = await Promise.race([activityPromise, timeoutPromise]);
    timerScope.cancel();
    return {
      supplier,
      status: 'fulfilled',
      hotels,
    };
  } catch (err) {
    timerScope.cancel();

    if (timedOut) {
      // Prevent unhandled rejection when the cancelled activity finishes rejecting
      activityPromise.catch(() => undefined);
      return {
        supplier,
        status: 'timeout',
        error: `${supplier} timed out after ${timeoutMs}ms`,
      };
    }

    if (isCancellation(err) || CancellationScope.current().consideredCancelled) {
      activityScope.cancel();
      throw err;
    }

    const message = err instanceof Error ? err.message : String(err);
    return {
      supplier,
      status: 'rejected',
      error: `${supplier} failed: ${message}`,
    };
  }
}

export async function hotelRateComparisonWorkflow(
  input: HotelSearchInput
): Promise<HotelSearchWorkflowResult> {
  const timeoutMs = input.supplierTimeoutMs ?? DEFAULT_SUPPLIER_TIMEOUT_MS;

  try {
    const outcomes = await Promise.all([
      fetchSupplierWithTimeout('Supplier A', () => fetchSupplierA(input), timeoutMs),
      fetchSupplierWithTimeout('Supplier B', () => fetchSupplierB(input), timeoutMs),
    ]);

    return selectBestRate(outcomes);
  } catch (err) {
    if (isCancellation(err)) {
      // Propagate cancellation so Temporal marks the workflow execution as CANCELLED gracefully
      throw err;
    }
    throw ApplicationFailure.nonRetryable(err instanceof Error ? err.message : String(err));
  }
}
