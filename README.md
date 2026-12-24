# SA Fuel Price API

REST API, admin panel and Chart.js dashboard for South African fuel prices.

**Stack:** Node.js, Express, PostgreSQL, Docker

## Features
- Petrol 93/95, diesel 50ppm/500ppm and illuminating paraffin, inland and coastal
- Public read API, with API-key protection on writes
- Admin panel to add, edit and delete prices
- Dashboard charting price history
- Optional daily price sync from FulTank

## Quick start (Docker)
1. Copy `.env.example` to `.env` (Windows: `copy .env.example .env`, macOS/Linux: `cp .env.example .env`).
2. In `.env`, set `ADMIN_API_KEY` to a long random value.
3. Run `docker compose up -d --build --wait`.

Dashboard: http://localhost:3000, admin: http://localhost:3000/admin

A new database starts with a small seed set. To load all of 2026:

```bash
docker compose cp db/prices-2026.sql db:/tmp/prices.sql
docker compose exec -T db psql -U postgres -d sa_fuel_db -f /tmp/prices.sql
```

## Configuration
| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes (set by Compose) | PostgreSQL connection string |
| `ADMIN_API_KEY` | Yes | Key for create, update and delete |
| `PORT` | No | Defaults to 3000 |
| `FULTANK_API_KEY` | No | Enables automatic sync (petrol and diesel only) |
| `SEED_DATA` | No | `true` loads `db/seed.sql` on startup, without Docker Compose |

## API
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/health` | No | App and database check |
| GET | `/api/v1/prices` | No | Price history, newest first |
| GET | `/api/v1/prices/latest` | No | Price currently in effect per fuel and region |
| POST | `/api/v1/prices` | Yes | Add a price |
| PUT | `/api/v1/prices/:id` | Yes | Replace a price |
| DELETE | `/api/v1/prices/:id` | Yes | Delete a price |

Filters for `/api/v1/prices`: `fuel`, `region`, `from`, `to` (YYYY-MM-DD), `limit` (default 200, max 1000).

Fuel values: `ulp93`, `ulp95`, `diesel50`, `diesel500`, `paraffin`. Regions: `inland`, `coastal`.

Writes need an `x-api-key` header and a JSON body:

```json
{ "fuel_type": "ulp95", "region": "inland", "price_cents": 2672, "effective_date": "2026-12-02" }
```

## Tests
Set `TEST_DATABASE_URL` to a **throwaway** database, then run `npm ci` and `npm test`. The tests drop the `fuel_prices` table.

## Data disclaimer
This is not an official source. Prices are compiled from third-party sites and press releases, and some are calculated from monthly changes. Diesel and paraffin are wholesale prices. Verify against the Department of Mineral and Petroleum Resources before relying on them.
