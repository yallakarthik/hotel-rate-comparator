import { HotelSearchRequest, HotelSearchResponse } from '../types';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

export async function searchHotels(
  payload: HotelSearchRequest,
  signal?: AbortSignal
): Promise<HotelSearchResponse> {
  const response = await fetch(`${API_BASE}/api/search-hotels`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
    signal,
  });

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;

  if (!response.ok) {
    const errorMessage =
      typeof data.error === 'string'
        ? data.error
        : `Request failed with status ${response.status}`;
    throw new Error(errorMessage);
  }

  return data as unknown as HotelSearchResponse;
}
