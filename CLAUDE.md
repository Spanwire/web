# CLAUDE.md

Spanwire's web UI: a client-side React app (Vite, TanStack Router; `app/`, `components/`, `client/`) that knows the hub only from its API (Spanwire ADR 0073). The hub (sign-in, `/api/v1`, `/mcp`, `/api/live`, the stations' wire) is closed and lives in `Spanwire/spanwire`, with Spanwire's decisions (`docs/adr/`), the domain model and the glossary (`CONTEXT.md` here is a copy). The same build runs in a browser, behind this repository's Caddy image (`Dockerfile`, `Caddyfile`, `ghcr.io/spanwire/web`), and in `Spanwire/native`, which bundles `npm run build:native` at a pinned commit. Pages, languages and the shell are in the `frontend` skill, the e2e tests in the `e2e` skill.

Before designing anything, read where Spanwire is heading and what it stands for: `docs/vision.md` and `docs/values.md` in `Spanwire/docs` (https://docs.spanwire.app/vision/).

## Commands

Clone with `--recurse-submodules` (the brand lives in `brand/`, a submodule).

```sh
npm run dev               # Vite on :5173; the hub's paths go to the hub at SPANWIRE_HUB_URL (default http://localhost:3001)
npm run lint              # ESLint, with the layer rules and Teamscale's mirrored rules
npm run format            # Prettier (format:check in CI)
npm run typecheck
npm test                  # Vitest: hooks against a fake hub, components, the hub client
npm run build             # dist/, what the web image serves; npm run build:native → dist-native/ for the app
npm run generate          # client/hub-types.ts from openapi.json and live.schema.json
npm run test:e2e          # Playwright: the hub image, Postgres and Mailpit in Docker (e2e/compose.yaml), the built UI in front
```

## Rules that break things when missed

- The UI imports nothing of the hub: it calls it through `client/hub.ts`, and only from `.ts` hooks, never a `.tsx` component (ESLint enforces it).
- `openapi.json`, `openapi.agent.json`, `live.schema.json`, `live.md` and `wire/fixtures/` are the hub's, copied unchanged from `Spanwire/spanwire` (README, "The hub's API"); change them there, copy them here, then `npm run generate`.
- The Caddyfile's `@hub` paths are the hub's (`HUB_PATHS` in Spanwire's `backend/hub/paths.ts`); Vite's proxy reads them from there.
- UI text comes from `components/copy/en.ts` and `de.ts`, never inline.
- next-app-kit is never patched here: what it lacks is an issue on `Marceltov/next-app-kit` and an ADR on the workaround (ADR 0074).

## Conventions

- Decisions go into Spanwire's ADRs (`Spanwire/spanwire`, `docs/adr/`); issues into `Spanwire/spanwire`.
- Branches and commits are named after the issue: `spanwire-<n>-<slug>`, `SPANWIRE #<n>: <summary>`.
- Markdown is unwrapped: one physical line per paragraph.
