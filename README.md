# web

Spanwire's web UI: a client-side React app that knows the hub only from its API, served by its own Caddy image (`ghcr.io/spanwire/web`) and bundled by Spanwire's apps (`Spanwire/native`). Licensed AGPL-3.0-only; contributions need the [CLA](CLA.md) ([CONTRIBUTING.md](CONTRIBUTING.md)).

## Running it

The image serves the built UI on port 3000 and sends the hub's paths (`Caddyfile`, `@hub`) to the hub at `SPANWIRE_HUB_ADDRESS` (default `hub:3001`), so both are one origin:

```yaml
web:
  image: ghcr.io/spanwire/web:main
  environment:
    SPANWIRE_HUB_ADDRESS: hub:3001
  ports: ["3000:3000"]
```

## The hub's API

The UI is written against the hub's descriptions, copied unchanged from `Spanwire/spanwire`: `openapi.json` and `openapi.agent.json` (REST), `live.schema.json` and `live.md` (the live streams) and `wire/fixtures/` (the stations' wire, which the e2e tests' fake stations speak). `npm run generate` writes `client/hub-types.ts` from them. Copied from Spanwire/spanwire ab222cc (the head of https://github.com/Spanwire/spanwire/pull/456, not merged yet).

The e2e tests run against the hub image (`ghcr.io/spanwire/spanwire:main`, or `SPANWIRE_HUB_IMAGE`) in Docker.
