# Hotel Rate Comparator (Temporal Workflows)

A full-stack hotel rate comparison application built with **Node.js**, **TypeScript**, **Temporal SDK**, **Express**, and **React (Vite)**. Users search for hotels by city and dates, and the backend orchestrates parallel calls to two mock hotel supplier APIs via a **Temporal Workflow** to reliably handle retries, timeouts, partial failures, and mid-flight cancellations, returning the cheapest available rate.

## Architecture

```
React Frontend (Vite, :5173)
        │  POST /api/search-hotels (with AbortController for cancellation)
        ▼
Express Backend API (:4000)
        │  Starts & awaits Temporal Workflow (cancels workflow on client abort)
        ▼
Temporal Server (:7233) ◄──► Temporal Worker (hotel-rate-comparison queue)
                                    │
                   ┌────────────────┴────────────────┐ (parallel, 5s timeout each, 3x retry)
                   ▼                                 ▼
        GET /supplierA/hotels             GET /supplierB/hotels
```

## Project Structure

```
hotel-rate-comparator/
├── backend/
│   ├── src/
│   │   ├── api/searchRoutes.ts        # /api/search-hotels endpoint + disconnect cancellation
│   │   ├── suppliers/
│   │   │   ├── mockData.ts            # City hotel catalogs for Supplier A & B
│   │   │   └── routes.ts              # /supplierA/hotels & /supplierB/hotels mock APIs
│   │   ├── temporal/
│   │   │   ├── activities.ts          # HTTP supplier activities with heartbeat & AbortSignal
│   │   │   ├── compare.ts             # Deterministic cheapest-rate selection logic
│   │   │   ├── workflows.ts           # Parallel workflow, 5s timeout, retries, cancellation
│   │   │   ├── client.ts              # Temporal client factory
│   │   │   └── worker.ts              # Temporal Worker entrypoint
│   │   ├── app.ts                     # Express application setup
│   │   ├── config.ts                  # Environment configuration
│   │   ├── server.ts                  # Backend HTTP server entrypoint
│   │   └── types.ts                   # Shared TypeScript interfaces
│   └── tests/
│       ├── unit/
│       │   ├── compare.test.ts        # Unit tests for rate comparison & edge cases
│       │   └── suppliers.test.ts      # Mock supplier API behavior tests
│       └── workflow/
│           └── hotelSearch.workflow.test.ts  # Temporal TestWorkflowEnvironment tests (all 10 scenarios)
├── frontend/
│   └── src/
│       ├── api/hotelApi.ts            # Typed API client with AbortController support
│       ├── App.tsx                    # Search form, loading/cancel UI, result & error views
│       ├── index.css                  # Minimal responsive styling
│       └── types.ts                   # Frontend TypeScript types
├── docker-compose.yml                 # Optional local Temporal Server + Web UI
└── package.json                       # Root scripts for backend, worker, frontend, and tests
```

## Prerequisites

- **Node.js** `>= 18.x` (uses native `fetch` and `AbortSignal`)
- **npm** `>= 9.x`
- **Temporal CLI** (`temporal server start-dev`) **or** **Docker** (`docker compose up -d`)

## Setup Instructions

1. **Install dependencies** for both backend and frontend:
   ```bash
   npm run install:all
   ```

2. **Start a local Temporal Server** (choose one option):
   - **Option A — Temporal CLI (recommended):**
     ```bash
     temporal server start-dev
     ```
     Temporal gRPC runs on `localhost:7233` and the Web UI runs on `http://localhost:8233`.
   - **Option B — Docker Compose:**
     ```bash
     docker compose up -d
     ```
     Temporal gRPC runs on `localhost:7233` and the Web UI runs on `http://localhost:8080`.

3. **Start the Backend API & Mock Suppliers** (Terminal 1):
   ```bash
   npm run dev:backend
   ```
   Runs Express on `http://localhost:4000` serving `/api/search-hotels`, `/supplierA/hotels`, and `/supplierB/hotels`.

4. **Start the Temporal Worker** (Terminal 2):
   ```bash
   npm run dev:worker
   ```
   Connects to `localhost:7233` and polls the `hotel-rate-comparison` task queue.

5. **Start the React Frontend** (Terminal 3):
   ```bash
   npm run dev:frontend
   ```
   Opens on `http://localhost:5173` (proxies `/api` requests to `http://localhost:4000`).

## Running Tests

Tests use **Jest**, **ts-jest**, **Supertest**, and **`@temporalio/testing`** (`TestWorkflowEnvironment`), so **no external Temporal server needs to be running** to execute the test suite.

```bash
# Run all unit and Temporal workflow tests
npm test

# Run only unit & mock supplier tests
npm run test:unit

# Run only Temporal workflow scenario tests
npm run test:workflow
```

### Covered Scenarios

| Category | Scenario | Expected Outcome | Test File |
| :--- | :--- | :--- | :--- |
| Basic | Supplier A cheaper | Returns Supplier A's cheapest hotel | `compare.test.ts`, `hotelSearch.workflow.test.ts` |
| Basic | Supplier B cheaper | Returns Supplier B's cheapest hotel | `compare.test.ts`, `hotelSearch.workflow.test.ts` |
| Basic | Both return same rate | Picks deterministically (`Supplier A`) | `compare.test.ts`, `hotelSearch.workflow.test.ts` |
| Basic | Supplier A fails, B succeeds | Returns Supplier B's result | `compare.test.ts`, `hotelSearch.workflow.test.ts` |
| Basic | Both fail | Throws / returns error | `compare.test.ts`, `hotelSearch.workflow.test.ts` |
| Basic | One returns empty | Returns available supplier's result | `compare.test.ts`, `hotelSearch.workflow.test.ts` |
| Basic | Both return empty | Returns `"No hotels found"` | `compare.test.ts`, `hotelSearch.workflow.test.ts` |
| Advanced | One supplier takes >5s | Cancels slow activity, proceeds with the other result | `hotelSearch.workflow.test.ts` |
| Advanced | Supplier A fails 2x before success | Succeeds within retry policy (`maximumAttempts: 3`) | `hotelSearch.workflow.test.ts` |
| Advanced | User cancels request mid-way | Workflow stops gracefully (`CancelledFailure`) | `hotelSearch.workflow.test.ts` |

## Simulating Supplier Behaviors Manually

Both `/supplierA/hotels` and `/supplierB/hotels` accept an optional `mode` query parameter (also selectable in the UI under **Simulation Options** or via `SUPPLIER_A_MODE` / `SUPPLIER_B_MODE` environment variables):

- `normal` (default): Returns city-specific mock hotel rates.
- `delay`: Delays response by `delayMs` (default `1500` ms).
- `timeout`: Delays response by `delayMs` (default `8000` ms, triggering Temporal's 5s cancellation).
- `empty`: Returns an empty array `[]`.
- `error`: Returns HTTP `500 Internal Server Error`.
- `flaky`: Fails the first 2 requests for a given `requestId` with HTTP `500`, then succeeds on attempt 3.
- `random`: Randomly selects among normal, delayed, empty, or error responses.

Example `curl` request:
```bash
curl -X POST http://localhost:4000/api/search-hotels \
  -H "Content-Type: application/json" \
  -d '{
    "city": "Paris",
    "checkIn": "2026-06-10",
    "checkOut": "2026-06-14",
    "supplierAMode": "flaky",
    "supplierBMode": "timeout"
  }'
```

## Configuration (Environment Variables)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `4000` | Express API & Mock Supplier server port |
| `TEMPORAL_ADDRESS` | `localhost:7233` | Temporal Server gRPC address |
| `TEMPORAL_NAMESPACE` | `default` | Temporal namespace |
| `TEMPORAL_TASK_QUEUE` | `hotel-rate-comparison` | Task queue shared by backend and worker |
| `SUPPLIER_A_URL` | `http://localhost:4000/supplierA/hotels` | Supplier A endpoint URL |
| `SUPPLIER_B_URL` | `http://localhost:4000/supplierB/hotels` | Supplier B endpoint URL |
| `SUPPLIER_TIMEOUT_MS` | `5000` | Per-supplier workflow timeout before cancelling slow activity |
| `SUPPLIER_A_MODE` | `normal` | Default simulation mode for Supplier A |
| `SUPPLIER_B_MODE` | `normal` | Default simulation mode for Supplier B |

## Assumptions & Known Limitations

- **Mock Supplier Hosting**: Both mock supplier endpoints (`/supplierA/hotels` and `/supplierB/hotels`) are hosted on the same Express server for convenience; they can be pointed to independent external services via `SUPPLIER_A_URL` and `SUPPLIER_B_URL`.
- **Deterministic Tie-Breaking**: When Supplier A and Supplier B return the exact same lowest price, **Supplier A** is deterministically selected. Within a single supplier, ties are broken by ascending `hotelId`.
- **Per-Supplier Timeout vs. Retries**: Each supplier activity is wrapped in an independent 5-second workflow `CancellationScope` with `ActivityCancellationType.TRY_CANCEL` and `maximumAttempts: 3` (`initialInterval: 200ms`, `backoffCoefficient: 1.5`). Transient errors that recover within 3 attempts and under 5 seconds succeed; slow suppliers exceeding 5 seconds are cancelled so the fast supplier's rate is returned promptly.
- **Currency & Pricing**: Prices are represented in USD per night as integers/numbers returned by the mock suppliers.
- **In-Memory Flaky Counter**: The `flaky` mock supplier mode tracks attempt counts in memory keyed by `requestId` (or city+dates); restarting the Express process resets counters.
