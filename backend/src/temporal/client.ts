import { Client, Connection } from '@temporalio/client';
import { config } from '../config';

let cachedClient: Client | null = null;
let cachedConnection: Connection | null = null;

export async function getTemporalClient(): Promise<Client> {
  if (cachedClient) {
    return cachedClient;
  }

  cachedConnection = await Connection.connect({
    address: config.temporalAddress,
  });

  cachedClient = new Client({
    connection: cachedConnection,
    namespace: config.temporalNamespace,
  });

  return cachedClient;
}

export async function closeTemporalClient(): Promise<void> {
  if (cachedConnection) {
    await cachedConnection.close();
    cachedConnection = null;
    cachedClient = null;
  }
}
