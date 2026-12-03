import { Context } from '@temporalio/activity';
import { config } from '../config';
import { HotelSearchInput, SupplierHotel, SupplierSimulationMode } from '../types';

async function fetchFromSupplier(
  baseUrl: string,
  supplierLabel: string,
  input: HotelSearchInput,
  mode?: SupplierSimulationMode
): Promise<SupplierHotel[]> {
  const ctx = Context.current();
  const url = new URL(baseUrl);
  url.searchParams.set('city', input.city);
  url.searchParams.set('checkIn', input.checkIn);
  url.searchParams.set('checkOut', input.checkOut);
  if (input.requestId) {
    url.searchParams.set('requestId', input.requestId);
  }
  if (mode) {
    url.searchParams.set('mode', mode);
  }

  // Heartbeat periodically so Temporal can deliver cancellation signals promptly to in-flight HTTP calls
  const heartbeatInterval = setInterval(() => {
    try {
      ctx.heartbeat();
    } catch {
      // Ignore heartbeat errors if the activity has already settled
    }
  }, 500);

  try {
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: ctx.cancellationSignal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(
        `${supplierLabel} returned HTTP ${response.status}${errorText ? `: ${errorText}` : ''}`
      );
    }

    const data = (await response.json()) as unknown;
    if (!Array.isArray(data)) {
      throw new Error(`${supplierLabel} returned an invalid payload (expected hotel list)`);
    }

    return data as SupplierHotel[];
  } finally {
    clearInterval(heartbeatInterval);
  }
}

export async function fetchSupplierA(input: HotelSearchInput): Promise<SupplierHotel[]> {
  return fetchFromSupplier(config.supplierAUrl, 'Supplier A', input, input.supplierAMode);
}

export async function fetchSupplierB(input: HotelSearchInput): Promise<SupplierHotel[]> {
  return fetchFromSupplier(config.supplierBUrl, 'Supplier B', input, input.supplierBMode);
}
