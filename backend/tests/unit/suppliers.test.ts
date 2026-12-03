import request from 'supertest';
import { createApp } from '../../src/app';
import { resetFlakyCounters } from '../../src/suppliers/routes';

describe('Mock Supplier APIs (/supplierA/hotels & /supplierB/hotels)', () => {
  const app = createApp();

  beforeEach(() => {
    resetFlakyCounters();
  });

  it('returns hotel list with hotelId, name, and price from Supplier A and Supplier B', async () => {
    const [resA, resB] = await Promise.all([
      request(app).get('/supplierA/hotels').query({ city: 'Paris', checkIn: '2026-06-10', checkOut: '2026-06-12' }),
      request(app).get('/supplierB/hotels').query({ city: 'Paris', checkIn: '2026-06-10', checkOut: '2026-06-12' }),
    ]);

    expect(resA.status).toBe(200);
    expect(Array.isArray(resA.body)).toBe(true);
    expect(resA.body.length).toBeGreaterThan(0);
    expect(resA.body[0]).toEqual(
      expect.objectContaining({
        hotelId: expect.any(String),
        name: expect.any(String),
        price: expect.any(Number),
      })
    );

    expect(resB.status).toBe(200);
    expect(Array.isArray(resB.body)).toBe(true);
    expect(resB.body.length).toBeGreaterThan(0);
  });

  it('returns 400 when city query parameter is missing', async () => {
    const res = await request(app).get('/supplierA/hotels');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/city/i);
  });

  it('simulates empty responses when mode=empty', async () => {
    const res = await request(app)
      .get('/supplierA/hotels')
      .query({ city: 'Tokyo', mode: 'empty' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('simulates server errors when mode=error', async () => {
    const res = await request(app)
      .get('/supplierB/hotels')
      .query({ city: 'London', mode: 'error' });

    expect(res.status).toBe(500);
    expect(res.body.error).toMatch(/internal server error/i);
  });

  it('simulates delays when mode=delay', async () => {
    const start = Date.now();
    const res = await request(app)
      .get('/supplierA/hotels')
      .query({ city: 'New York', mode: 'delay', delayMs: '150' });
    const elapsed = Date.now() - start;

    expect(res.status).toBe(200);
    expect(elapsed).toBeGreaterThanOrEqual(130);
    expect(res.body.length).toBeGreaterThan(0);
  });

  it('simulates flaky failures (fails 2x then succeeds on 3rd attempt)', async () => {
    const query = { city: 'Paris', mode: 'flaky', requestId: 'req-flaky-test', failCount: '2' };

    const first = await request(app).get('/supplierA/hotels').query(query);
    const second = await request(app).get('/supplierA/hotels').query(query);
    const third = await request(app).get('/supplierA/hotels').query(query);

    expect(first.status).toBe(503);
    expect(second.status).toBe(503);
    expect(third.status).toBe(200);
    expect(third.body.length).toBeGreaterThan(0);
  });
});
