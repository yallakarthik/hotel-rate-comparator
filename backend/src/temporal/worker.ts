import { NativeConnection, Worker } from '@temporalio/worker';
import { config } from '../config';
import * as activities from './activities';

async function run(): Promise<void> {
  const connection = await NativeConnection.connect({
    address: config.temporalAddress,
  });

  try {
    const worker = await Worker.create({
      connection,
      namespace: config.temporalNamespace,
      taskQueue: config.temporalTaskQueue,
      workflowsPath: require.resolve('./workflows'),
      activities,
    });

    console.log(
      `[Temporal Worker] Connected to ${config.temporalAddress} (namespace="${config.temporalNamespace}", taskQueue="${config.temporalTaskQueue}")`
    );

    const shutdown = () => {
      console.log('[Temporal Worker] Shutting down gracefully...');
      worker.shutdown();
    };

    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);

    await worker.run();
  } finally {
    await connection.close();
  }
}

run().catch((err) => {
  console.error('[Temporal Worker] Fatal error:', err);
  process.exit(1);
});
