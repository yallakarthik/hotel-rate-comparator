import {
  HotelSearchWorkflowResult,
  PricedHotel,
  SupplierName,
  SupplierOutcome,
} from '../types';

const SUPPLIER_PRIORITY: Record<SupplierName, number> = {
  'Supplier A': 0,
  'Supplier B': 1,
};

/**
 * Pure deterministic selection of the cheapest hotel across supplier outcomes.
 *
 * Rules:
 * - If every supplier failed or timed out, throws an error.
 * - If at least one supplier succeeded but no hotels were returned, returns "No hotels found".
 * - Otherwise picks the lowest price; ties are broken deterministically in favor of Supplier A,
 *   then by ascending hotelId.
 */
export function selectBestRate(outcomes: SupplierOutcome[]): HotelSearchWorkflowResult {
  const warnings: string[] = [];
  const candidates: PricedHotel[] = [];
  let succeededCount = 0;

  for (const outcome of outcomes) {
    if (outcome.status === 'fulfilled') {
      succeededCount += 1;
      for (const hotel of outcome.hotels) {
        if (typeof hotel.price === 'number' && Number.isFinite(hotel.price) && hotel.price >= 0) {
          candidates.push({
            hotelId: hotel.hotelId,
            name: hotel.name,
            price: hotel.price,
            supplier: outcome.supplier,
          });
        }
      }
    } else {
      warnings.push(outcome.error);
    }
  }

  if (succeededCount === 0) {
    throw new Error(`All hotel suppliers failed: ${warnings.join('; ')}`);
  }

  if (candidates.length === 0) {
    return {
      status: 'no_hotels_found',
      message: 'No hotels found',
      warnings,
    };
  }

  candidates.sort((a, b) => {
    if (a.price !== b.price) {
      return a.price - b.price;
    }
    const supplierDiff = SUPPLIER_PRIORITY[a.supplier] - SUPPLIER_PRIORITY[b.supplier];
    if (supplierDiff !== 0) {
      return supplierDiff;
    }
    return a.hotelId.localeCompare(b.hotelId);
  });

  return {
    status: 'found',
    bestRate: candidates[0],
    warnings,
  };
}
