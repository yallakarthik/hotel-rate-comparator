import { SupplierSimulationMode } from './types';

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const port = parsePositiveInt(process.env.PORT, 4000);

export const config = {
  port,
  temporalAddress: process.env.TEMPORAL_ADDRESS || 'localhost:7233',
  temporalNamespace: process.env.TEMPORAL_NAMESPACE || 'default',
  temporalTaskQueue: process.env.TEMPORAL_TASK_QUEUE || 'hotel-rate-comparison',
  supplierAUrl: process.env.SUPPLIER_A_URL || `http://localhost:${port}/supplierA/hotels`,
  supplierBUrl: process.env.SUPPLIER_B_URL || `http://localhost:${port}/supplierB/hotels`,
  supplierTimeoutMs: parsePositiveInt(process.env.SUPPLIER_TIMEOUT_MS, 5000),
  defaultSupplierAMode: (process.env.SUPPLIER_A_MODE as SupplierSimulationMode) || 'normal',
  defaultSupplierBMode: (process.env.SUPPLIER_B_MODE as SupplierSimulationMode) || 'normal',
};
