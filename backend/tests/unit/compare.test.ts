import { selectBestRate } from '../../src/temporal/compare';
import { SupplierOutcome } from '../../src/types';

describe('selectBestRate (unit tests)', () => {
  it('returns Supplier A result when Supplier A is cheaper', () => {
    const outcomes: SupplierOutcome[] = [
      {
        supplier: 'Supplier A',
        status: 'fulfilled',
        hotels: [
          { hotelId: 'h1', name: 'Grand Plaza', price: 140 },
          { hotelId: 'h2', name: 'City Inn', price: 180 },
        ],
      },
      {
        supplier: 'Supplier B',
        status: 'fulfilled',
        hotels: [
          { hotelId: 'h1', name: 'Grand Plaza', price: 165 },
          { hotelId: 'h3', name: 'Metro Stay', price: 155 },
        ],
      },
    ];

    const result = selectBestRate(outcomes);
    expect(result).toEqual({
      status: 'found',
      bestRate: {
        hotelId: 'h1',
        name: 'Grand Plaza',
        price: 140,
        supplier: 'Supplier A',
      },
      warnings: [],
    });
  });

  it('returns Supplier B result when Supplier B is cheaper', () => {
    const outcomes: SupplierOutcome[] = [
      {
        supplier: 'Supplier A',
        status: 'fulfilled',
        hotels: [{ hotelId: 'h1', name: 'Grand Plaza', price: 210 }],
      },
      {
        supplier: 'Supplier B',
        status: 'fulfilled',
        hotels: [{ hotelId: 'h2', name: 'Budget Suites', price: 175 }],
      },
    ];

    const result = selectBestRate(outcomes);
    expect(result).toEqual({
      status: 'found',
      bestRate: {
        hotelId: 'h2',
        name: 'Budget Suites',
        price: 175,
        supplier: 'Supplier B',
      },
      warnings: [],
    });
  });

  it('deterministically picks Supplier A when both suppliers return the same lowest rate', () => {
    const outcomes: SupplierOutcome[] = [
      {
        supplier: 'Supplier B',
        status: 'fulfilled',
        hotels: [{ hotelId: 'h1', name: 'Twin Rate Hotel', price: 150 }],
      },
      {
        supplier: 'Supplier A',
        status: 'fulfilled',
        hotels: [{ hotelId: 'h1', name: 'Twin Rate Hotel', price: 150 }],
      },
    ];

    const result = selectBestRate(outcomes);
    expect(result).toEqual({
      status: 'found',
      bestRate: {
        hotelId: 'h1',
        name: 'Twin Rate Hotel',
        price: 150,
        supplier: 'Supplier A',
      },
      warnings: [],
    });
  });

  it('returns Supplier B result when Supplier A fails and Supplier B succeeds', () => {
    const outcomes: SupplierOutcome[] = [
      {
        supplier: 'Supplier A',
        status: 'rejected',
        error: 'Supplier A failed: HTTP 500',
      },
      {
        supplier: 'Supplier B',
        status: 'fulfilled',
        hotels: [{ hotelId: 'h2', name: 'Backup Inn', price: 190 }],
      },
    ];

    const result = selectBestRate(outcomes);
    expect(result).toEqual({
      status: 'found',
      bestRate: {
        hotelId: 'h2',
        name: 'Backup Inn',
        price: 190,
        supplier: 'Supplier B',
      },
      warnings: ['Supplier A failed: HTTP 500'],
    });
  });

  it('throws an error when both suppliers fail', () => {
    const outcomes: SupplierOutcome[] = [
      {
        supplier: 'Supplier A',
        status: 'rejected',
        error: 'Supplier A failed: HTTP 500',
      },
      {
        supplier: 'Supplier B',
        status: 'timeout',
        error: 'Supplier B timed out after 5000ms',
      },
    ];

    expect(() => selectBestRate(outcomes)).toThrow(/All hotel suppliers failed/);
  });

  it('uses available result when one supplier returns an empty list', () => {
    const outcomes: SupplierOutcome[] = [
      {
        supplier: 'Supplier A',
        status: 'fulfilled',
        hotels: [],
      },
      {
        supplier: 'Supplier B',
        status: 'fulfilled',
        hotels: [{ hotelId: 'h9', name: 'Harbor Lodge', price: 130 }],
      },
    ];

    const result = selectBestRate(outcomes);
    expect(result).toEqual({
      status: 'found',
      bestRate: {
        hotelId: 'h9',
        name: 'Harbor Lodge',
        price: 130,
        supplier: 'Supplier B',
      },
      warnings: [],
    });
  });

  it('returns "No hotels found" when both suppliers return empty lists', () => {
    const outcomes: SupplierOutcome[] = [
      { supplier: 'Supplier A', status: 'fulfilled', hotels: [] },
      { supplier: 'Supplier B', status: 'fulfilled', hotels: [] },
    ];

    const result = selectBestRate(outcomes);
    expect(result).toEqual({
      status: 'no_hotels_found',
      message: 'No hotels found',
      warnings: [],
    });
  });
});
