import { randomUUID } from 'crypto';
import { CancelledFailure, Context } from '@temporalio/activity';
import { WorkflowFailedError } from '@temporalio/client';
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { Worker } from '@temporalio/worker';
import { hotelRateComparisonWorkflow } from '../../src/temporal/workflows';
import { HotelSearchInput, SupplierHotel } from '../../src/types';

type MockActivities = {
  fetchSupplierA: (input: HotelSearchInput) => Promise<SupplierHotel[]>;
  fetchSupplierB: (input: HotelSearchInput) => Promise<SupplierHotel[]>;
};

const BASE_INPUT: HotelSearchInput = {
  city: 'Paris',
  checkIn: '2026-06-10',
  checkOut: '2026-06-14',
};

describe('hotelRateComparisonWorkflow (Temporal Workflow Scenario Tests)', () => {
  let testEnv: TestWorkflowEnvironment;

  beforeAll(async () => {
    testEnv = await TestWorkflowEnvironment.createTimeSkipping();
  });

  afterAll(async () => {
    await testEnv?.teardown();
  });

  async function runWorkflowWithActivities(
    activities: MockActivities,
    input: HotelSearchInput = BASE_INPUT
  ) {
    const taskQueue = `test-queue-${randomUUID()}`;
    const worker = await Worker.create({
      connection: testEnv.nativeConnection,
      taskQueue,
      workflowsPath: require.resolve('../../src/temporal/workflows'),
      activities,
    });

    return worker.runUntil(
      testEnv.client.workflow.execute(hotelRateComparisonWorkflow, {
        taskQueue,
        workflowId: `wf-${randomUUID()}`,
        args: [input],
      })
    );
  }

  describe('Basic Scenarios', () => {
    it('1. Supplier A cheaper -> returns Supplier A result', async () => {
      const result = await runWorkflowWithActivities({
        fetchSupplierA: async () => [{ hotelId: 'h1', name: 'Hotel Lumiere', price: 150 }],
        fetchSupplierB: async () => [{ hotelId: 'h2', name: 'Seine Suites', price: 195 }],
      });

      expect(result).toEqual({
        status: 'found',
        bestRate: {
          hotelId: 'h1',
          name: 'Hotel Lumiere',
          price: 150,
          supplier: 'Supplier A',
        },
        warnings: [],
      });
    });

    it('2. Supplier B cheaper -> returns Supplier B result', async () => {
      const result = await runWorkflowWithActivities({
        fetchSupplierA: async () => [{ hotelId: 'h1', name: 'Hotel Lumiere', price: 220 }],
        fetchSupplierB: async () => [{ hotelId: 'h2', name: 'Montmartre Inn', price: 170 }],
      });

      expect(result).toEqual({
        status: 'found',
        bestRate: {
          hotelId: 'h2',
          name: 'Montmartre Inn',
          price: 170,
          supplier: 'Supplier B',
        },
        warnings: [],
      });
    });

    it('3. Both return same rate -> picks deterministically (Supplier A)', async () => {
      const result = await runWorkflowWithActivities({
        fetchSupplierA: async () => [{ hotelId: 'h1', name: 'Hotel Lumiere', price: 180 }],
        fetchSupplierB: async () => [{ hotelId: 'h1', name: 'Hotel Lumiere', price: 180 }],
      });

      expect(result).toEqual({
        status: 'found',
        bestRate: {
          hotelId: 'h1',
          name: 'Hotel Lumiere',
          price: 180,
          supplier: 'Supplier A',
        },
        warnings: [],
      });
    });

    it('4. Supplier A fails, B succeeds -> returns Supplier B result', async () => {
      const result = await runWorkflowWithActivities({
        fetchSupplierA: async () => {
          throw new Error('Supplier A unavailable');
        },
        fetchSupplierB: async () => [{ hotelId: 'h2', name: 'Montmartre Inn', price: 175 }],
      });

      expect(result.status).toBe('found');
      if (result.status === 'found') {
        expect(result.bestRate).toEqual({
          hotelId: 'h2',
          name: 'Montmartre Inn',
          price: 175,
          supplier: 'Supplier B',
        });
        expect(result.warnings.length).toBe(1);
        expect(result.warnings[0]).toMatch(/Supplier A/);
      }
    });

    it('5. Both fail -> returns error', async () => {
      await expect(
        runWorkflowWithActivities({
          fetchSupplierA: async () => {
            throw new Error('Supplier A down');
          },
          fetchSupplierB: async () => {
            throw new Error('Supplier B down');
          },
        })
      ).rejects.toThrow(WorkflowFailedError);
    });

    it('6. One returns empty -> uses available result', async () => {
      const result = await runWorkflowWithActivities({
        fetchSupplierA: async () => [],
        fetchSupplierB: async () => [{ hotelId: 'h3', name: 'Eiffel Boutique', price: 165 }],
      });

      expect(result).toEqual({
        status: 'found',
        bestRate: {
          hotelId: 'h3',
          name: 'Eiffel Boutique',
          price: 165,
          supplier: 'Supplier B',
        },
        warnings: [],
      });
    });

    it('7. Both return empty -> returns "No hotels found"', async () => {
      const result = await runWorkflowWithActivities({
        fetchSupplierA: async () => [],
        fetchSupplierB: async () => [],
      });

      expect(result).toEqual({
        status: 'no_hotels_found',
        message: 'No hotels found',
        warnings: [],
      });
    });
  });

  describe('Advanced Scenarios', () => {
    it('8. One supplier takes >5s to respond -> cancels slow activity and proceeds with one result', async () => {
      let slowActivityCancelled = false;

      const result = await runWorkflowWithActivities({
        fetchSupplierA: async () => [{ hotelId: 'h-fast', name: 'Fast Response Hotel', price: 199 }],
        fetchSupplierB: async () => {
          const ctx = Context.current();
          const heartbeatTimer = setInterval(() => {
            try {
              ctx.heartbeat();
            } catch {
              // ignore after settlement
            }
          }, 200);

          try {
            await ctx.sleep(10_000);
            return [{ hotelId: 'h-slow', name: 'Too Slow Hotel', price: 99 }];
          } catch (err) {
            if (err instanceof CancelledFailure) {
              slowActivityCancelled = true;
            }
            throw err;
          } finally {
            clearInterval(heartbeatTimer);
          }
        },
      });

      expect(result.status).toBe('found');
      if (result.status === 'found') {
        expect(result.bestRate).toEqual({
          hotelId: 'h-fast',
          name: 'Fast Response Hotel',
          price: 199,
          supplier: 'Supplier A',
        });
        expect(result.warnings).toContain('Supplier B timed out after 5000ms');
      }
      expect(slowActivityCancelled).toBe(true);
    });

    it('9. Supplier A fails 2x before success -> succeeds within retry policy', async () => {
      let supplierAAttempts = 0;

      const result = await runWorkflowWithActivities({
        fetchSupplierA: async () => {
          supplierAAttempts += 1;
          if (supplierAAttempts <= 2) {
            throw new Error(`Transient error #${supplierAAttempts}`);
          }
          return [{ hotelId: 'h-retry', name: 'Resilient Grand Hotel', price: 145 }];
        },
        fetchSupplierB: async () => [{ hotelId: 'h-b', name: 'Steady Hotel', price: 205 }],
      });

      expect(supplierAAttempts).toBe(3);
      expect(result).toEqual({
        status: 'found',
        bestRate: {
          hotelId: 'h-retry',
          name: 'Resilient Grand Hotel',
          price: 145,
          supplier: 'Supplier A',
        },
        warnings: [],
      });
    });

    it('10. User cancels the request mid-way -> workflow stops gracefully', async () => {
      const taskQueue = `test-cancel-queue-${randomUUID()}`;
      let cancelledCount = 0;

      const slowCancellableSupplier = async (): Promise<SupplierHotel[]> => {
        const ctx = Context.current();
        const heartbeatTimer = setInterval(() => {
          try {
            ctx.heartbeat();
          } catch {
            // ignore after settlement
          }
        }, 100);

        try {
          await ctx.sleep(10_000);
          return [{ hotelId: 'h-never', name: 'Never Reached', price: 100 }];
        } catch (err) {
          if (err instanceof CancelledFailure) {
            cancelledCount += 1;
          }
          throw err;
        } finally {
          clearInterval(heartbeatTimer);
        }
      };

      const worker = await Worker.create({
        connection: testEnv.nativeConnection,
        taskQueue,
        workflowsPath: require.resolve('../../src/temporal/workflows'),
        activities: {
          fetchSupplierA: slowCancellableSupplier,
          fetchSupplierB: slowCancellableSupplier,
        },
      });

      await worker.runUntil(async () => {
        const handle = await testEnv.client.workflow.start(hotelRateComparisonWorkflow, {
          taskQueue,
          workflowId: `wf-cancel-${randomUUID()}`,
          args: [BASE_INPUT],
        });

        // Wait briefly so both parallel activities start executing
        await new Promise((resolve) => setTimeout(resolve, 250));

        // Simulate user cancelling the request mid-way
        await handle.cancel();

        let caughtError: unknown;
        try {
          await handle.result();
        } catch (err) {
          caughtError = err;
        }

        expect(caughtError).toBeInstanceOf(WorkflowFailedError);
        expect((caughtError as WorkflowFailedError).cause?.name).toBe('CancelledFailure');

        const description = await handle.describe();
        expect(description.status.name).toBe('CANCELLED');
      });

      expect(cancelledCount).toBeGreaterThanOrEqual(1);
    });
  });
});
