export type SupplierName = 'Supplier A' | 'Supplier B';

export type SupplierSimulationMode =
  | 'normal'
  | 'delay'
  | 'timeout'
  | 'empty'
  | 'error'
  | 'flaky'
  | 'random';

export interface HotelSearchInput {
  city: string;
  checkIn: string;
  checkOut: string;
  requestId?: string;
  supplierAMode?: SupplierSimulationMode;
  supplierBMode?: SupplierSimulationMode;
  supplierTimeoutMs?: number;
}

export interface SupplierHotel {
  hotelId: string;
  name: string;
  price: number;
}

export interface PricedHotel extends SupplierHotel {
  supplier: SupplierName;
}

export type SupplierOutcome =
  | {
      supplier: SupplierName;
      status: 'fulfilled';
      hotels: SupplierHotel[];
    }
  | {
      supplier: SupplierName;
      status: 'timeout' | 'rejected';
      error: string;
    };

export type HotelSearchWorkflowResult =
  | {
      status: 'found';
      bestRate: PricedHotel;
      warnings: string[];
    }
  | {
      status: 'no_hotels_found';
      message: 'No hotels found';
      warnings: string[];
    };
