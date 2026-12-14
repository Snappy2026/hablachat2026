# HablaChat ClientEye worker (Railway)

Always-on ClientEye number checks, separate from Vercel so Playwright stays off the serverless bundle.

Deploy this **next to Evolution** on the same Railway project.

## Endpoints

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/health` | none | Railway healthcheck |
| GET | `/status` | `X-Api-Key` | Connected? |
| POST | `/lookup` | `X-Api-Key` | `{ "phone": "+447…" }` → `{ "note": "Clear" \| "Report: …" }` |
| POST | `/uuid` | `X-Api-Key` | Set ClientEye UUID once |
| POST | `/refresh-uuid` | `X-Api-Key` | Headless refresh from saved Vivastreet cookies (optional volume) |

## Railway setup

1. New service in the same project as Evolution → root directory `clienteye-worker`
2. Variables:
   - `CLIENTYE_WORKER_KEY` — long random secret (same value on Vercel as `CLIENTYE_WORKER_KEY`)
   - `CLIENTYE_UUID` — your ClientEye UUID (from a one-time local sign-in / existing install)
   - `DATA_DIR=/data` (default)
3. Optional: attach a volume at `/data` if you later upload `vivastreet_state.json` for cookie refresh
4. Copy the public URL → Vercel env `CLIENTYE_WORKER_URL=https://….up.railway.app`

## HablaChat (Vercel) env

```
CLIENTYE_WORKER_URL=https://your-clienteye-worker.up.railway.app
CLIENTYE_WORKER_KEY=same-secret-as-railway
```

Remove `playwright` from the Vercel `api/requirements.txt` (already done in this change). Lookups go to Railway; interactive browser sign-in stays local if you ever need a new UUID.

## One-time UUID

If you already have ClientEye working locally / in prod:

```bash
curl -X POST "$CLIENTYE_WORKER_URL/uuid" \
  -H "X-Api-Key: $CLIENTYE_WORKER_KEY" \
  -H "Content-Type: application/json" \
  -d '{"uuid":"YOUR-CLIENTYE-UUID"}'
```

Or set `CLIENTYE_UUID` on the Railway service.
