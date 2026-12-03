import { SupplierHotel } from '../types';

const SUPPLIER_A_CATALOG: Record<string, SupplierHotel[]> = {
  'new york': [
    { hotelId: 'ny-01', name: 'Manhattan Skyline Hotel', price: 210 },
    { hotelId: 'ny-02', name: 'Central Park Suites', price: 245 },
  ],
  paris: [
    { hotelId: 'par-01', name: 'Hotel Lumiere Champs', price: 185 },
    { hotelId: 'par-02', name: 'Seine River Boutique', price: 220 },
  ],
  tokyo: [
    { hotelId: 'tok-01', name: 'Shinjuku Grand Inn', price: 160 },
    { hotelId: 'tok-02', name: 'Ginza Horizon Hotel', price: 195 },
  ],
  london: [
    { hotelId: 'lon-01', name: 'Thames View Lodge', price: 190 },
    { hotelId: 'lon-02', name: 'Kensington Royal Stay', price: 230 },
  ],
};

const SUPPLIER_B_CATALOG: Record<string, SupplierHotel[]> = {
  'new york': [
    { hotelId: 'ny-01', name: 'Manhattan Skyline Hotel', price: 198 },
    { hotelId: 'ny-03', name: 'Midtown Express Inn', price: 225 },
  ],
  paris: [
    { hotelId: 'par-01', name: 'Hotel Lumiere Champs', price: 192 },
    { hotelId: 'par-03', name: 'Montmartre Garden Hotel', price: 175 },
  ],
  tokyo: [
    { hotelId: 'tok-01', name: 'Shinjuku Grand Inn', price: 160 },
    { hotelId: 'tok-03', name: 'Shibuya Modern Stay', price: 178 },
  ],
  london: [
    { hotelId: 'lon-01', name: 'Thames View Lodge', price: 205 },
    { hotelId: 'lon-03', name: 'Soho Comfort Hotel', price: 182 },
  ],
};

function formatCityName(city: string): string {
  return city
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

export function getMockHotels(supplier: 'A' | 'B', city: string): SupplierHotel[] {
  const normalized = city.trim().toLowerCase();
  const catalog = supplier === 'A' ? SUPPLIER_A_CATALOG : SUPPLIER_B_CATALOG;

  if (catalog[normalized]) {
    return catalog[normalized].map((hotel) => ({ ...hotel }));
  }

  // Deterministic fallback hotels so any arbitrary city search returns realistic data
  const displayCity = formatCityName(city);
  const slug = normalized.replace(/[^a-z0-9]+/g, '-').slice(0, 12) || 'city';
  const basePrice = supplier === 'A' ? 145 : 138;

  return [
    {
      hotelId: `${slug}-01`,
      name: `${displayCity} Grand Plaza`,
      price: basePrice,
    },
    {
      hotelId: `${slug}-02`,
      name: `${displayCity} Central Suites`,
      price: basePrice + 35,
    },
  ];
}
