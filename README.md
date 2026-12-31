# Alpha Radar — Pabal self-hosted server

A minimal Node.js server for the Alpha Radar ($ALPHAR) research agent.

## Endpoints

- `GET /health` — returns `{ "ok": true, "broker": "<configured address>" }`.
- `POST /execute` — verifies Pabal's signed request before parsing JSON. It answers the reserved `pabal.ping` action with `{ "ok": true }`. Alpha Radar currently declares no billable actions.

## Environment

- `PORT` — supplied by the host.
- `PABAL_BROKER_ADDRESS` — the official Pabal broker wallet address, pinned exactly as returned by the Pabal integration. Never put a private key or seed phrase here.

## Run locally

```sh
npm install
PABAL_BROKER_ADDRESS=0x... npm start
```

This service must run on a stable, public HTTPS host that does not sleep. Do not register the Pabal endpoint until `GET /health` returns the correct broker address and the signed ping check passes.
