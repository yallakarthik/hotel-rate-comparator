import React, { useRef, useState } from 'react';
import { searchHotels } from './api/hotelApi';
import { HotelSearchResponse, SupplierSimulationMode } from './types';

function getDefaultDate(daysFromNow: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  return date.toISOString().split('T')[0];
}

const SIMULATION_OPTIONS: { value: SupplierSimulationMode; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'delay', label: 'Delayed (1.5s)' },
  { value: 'timeout', label: 'Timeout (>5s)' },
  { value: 'flaky', label: 'Flaky (fails 2x, then succeeds)' },
  { value: 'empty', label: 'Empty response' },
  { value: 'error', label: 'Server error (500)' },
];

export default function App() {
  const [city, setCity] = useState('Paris');
  const [checkIn, setCheckIn] = useState(() => getDefaultDate(7));
  const [checkOut, setCheckOut] = useState(() => getDefaultDate(10));

  const [showSimulation, setShowSimulation] = useState(false);
  const [supplierAMode, setSupplierAMode] = useState<SupplierSimulationMode>('normal');
  const [supplierBMode, setSupplierBMode] = useState<SupplierSimulationMode>('normal');

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<HotelSearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setResult(null);

    const trimmedCity = city.trim();
    if (!trimmedCity) {
      setError('Please enter a city.');
      return;
    }
    if (!checkIn || !checkOut) {
      setError('Please select both check-in and check-out dates.');
      return;
    }
    if (Date.parse(checkOut) <= Date.parse(checkIn)) {
      setError('Check-out date must be after check-in date.');
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    try {
      const response = await searchHotels(
        {
          city: trimmedCity,
          checkIn,
          checkOut,
          ...(showSimulation ? { supplierAMode, supplierBMode } : {}),
        },
        controller.signal
      );
      setResult(response);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('Search was cancelled.');
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('An unexpected error occurred while searching hotels.');
      }
    } finally {
      setLoading(false);
      abortControllerRef.current = null;
    }
  }

  function handleCancel() {
    abortControllerRef.current?.abort();
  }

  return (
    <main className="container">
      <header className="header">
        <h1>Hotel Rate Comparator</h1>
        <p>Compare hotel rates across multiple suppliers in parallel using Temporal Workflows.</p>
      </header>

      <section className="card">
        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="city">City</label>
            <input
              id="city"
              type="text"
              placeholder="e.g., Paris, New York, Tokyo, London"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="checkIn">Check-in Date</label>
              <input
                id="checkIn"
                type="date"
                value={checkIn}
                onChange={(e) => setCheckIn(e.target.value)}
                disabled={loading}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="checkOut">Check-out Date</label>
              <input
                id="checkOut"
                type="date"
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
                disabled={loading}
                required
              />
            </div>
          </div>

          <button
            type="button"
            className="sim-toggle"
            onClick={() => setShowSimulation((prev) => !prev)}
          >
            {showSimulation ? 'Hide supplier simulation options' : 'Show supplier simulation options'}
          </button>

          {showSimulation && (
            <div className="sim-panel">
              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="supplierAMode">Supplier A Behavior</label>
                  <select
                    id="supplierAMode"
                    value={supplierAMode}
                    onChange={(e) => setSupplierAMode(e.target.value as SupplierSimulationMode)}
                    disabled={loading}
                  >
                    {SIMULATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="supplierBMode">Supplier B Behavior</label>
                  <select
                    id="supplierBMode"
                    value={supplierBMode}
                    onChange={(e) => setSupplierBMode(e.target.value as SupplierSimulationMode)}
                    disabled={loading}
                  >
                    {SIMULATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          <div className="actions">
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Searching...' : 'Search Best Rate'}
            </button>
            {loading && (
              <button type="button" className="btn btn-secondary" onClick={handleCancel}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      {loading && (
        <section className="card loading-box" role="status" aria-live="polite">
          <div className="spinner" />
          <span>Querying Supplier A and Supplier B in parallel via Temporal...</span>
        </section>
      )}

      {error && (
        <section className="card error-card" role="alert">
          <strong>Search Failed</strong>
          <span>{error}</span>
        </section>
      )}

      {result && result.status === 'found' && (
        <section className="card result-card">
          <div className="result-header">
            <h2 className="hotel-name">{result.hotelName}</h2>
            <div className="price-tag">
              ${result.price.toFixed(2)} <span className="price-unit">/ night</span>
            </div>
          </div>
          <div>
            Best rate provided by <span className="supplier-badge">{result.supplier}</span>
          </div>

          {result.warnings.length > 0 && (
            <div className="warnings">
              <strong>Supplier notices:</strong>
              <ul>
                {result.warnings.map((warning, idx) => (
                  <li key={idx}>{warning}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {result && result.status === 'no_hotels_found' && (
        <section className="card empty-card">
          <strong>{result.message}</strong>
          <p style={{ margin: '0.35rem 0 0' }}>
            Try another city or adjust your travel dates.
          </p>
        </section>
      )}
    </main>
  );
}
