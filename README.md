# ECO Energy Import Validator

Validate batches of interval-meter energy readings before they enter an operations or billing pipeline. The service normalizes meter identifiers and timestamps, checks energy units and interval boundaries, detects duplicate meter intervals within a batch, and returns row-specific rejection reasons. It uses synthetic sample records only; no external utility or customer data is bundled.

## Run locally

Requires Node.js 22 or later.

```powershell
npm ci
npm run check
npm test
npm start
```

The server listens on `http://127.0.0.1:4173` by default. Set `PORT` to change it.

## API

- `GET /health` — service health.
- `POST /imports/validate` — validate up to 1,000 interval readings (1 MiB request limit).

Example request:

```json
{
  "readings": [
    {
      "meterId": "meter-204",
      "intervalStart": "2026-06-15T10:00:00Z",
      "intervalEnd": "2026-06-15T10:15:00Z",
      "energyKwh": 1.72
    }
  ]
}
```

Send it with:

```powershell
curl.exe -X POST http://127.0.0.1:4173/imports/validate -H "Content-Type: application/json" --data-binary "@readings.json"
```

The response includes normalized `accepted` records and `rejected` records with 1-based row numbers and field-level issue codes. A fully valid batch returns `200`; a structurally valid batch with rejected rows returns `422`; malformed JSON or request shape returns `400`.

Validation requires timezone-qualified ISO 8601 timestamps, a positive interval no longer than 24 hours, a non-empty meter ID, and finite non-negative kWh. At most one reading per meter and interval start is accepted per batch. These checks are deliberately limited to data quality; meter-specific capacity, tariff, and settlement rules need utility-specific configuration.

## Project checks

```powershell
npm run check
npm test
npm run build
```

The strict TypeScript compiler provides type-check/build checks. There is no separate linter configured in this repository.
