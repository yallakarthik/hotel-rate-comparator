export type SupplierSimulationMode =
  | 'normal'
  | 'delay'
  | 'timeout'
  | 'empty'
  | 'error'
  | 'flaky'
  | 'random';

export interface HotelSearchRequest {
  city: string;
  checkIn: string;
  checkOut: string;
  supplierAMode?: SupplierSimulationMode;
  supplierBMode?: SupplierSimulationMode;
}

export interface HotelFoundResponse {
  status: 'found';
  hotelId: string;
  hotelName: string;
  price: number;
  supplier: string;
  warnings: string[];
  workflowId: string;
}

export interface NoHotelsFoundResponse {
  status: 'no_hotels_found';
  message: string;
  warnings: string[];
  workflowId: string;
}

export type HotelSearchResponse = HotelFoundResponse | NoHotelsFoundResponse;
