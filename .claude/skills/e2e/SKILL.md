---
name: e2e
description: Playwright end-to-end tests of Spanwire. Use when adding, running or debugging `npm run test:e2e` or the test sign-in route.
---

# e2e tests

`npm run test:e2e` runs Playwright (`playwright.config.ts`, specs in `e2e/`). Its webServer is `e2e/server.mjs`: it starts the hub image (`SPANWIRE_HUB_IMAGE`, default `ghcr.io/spanwire/spanwire:main`) with a throwaway Postgres and Mailpit (`e2e/compose.yaml`, project `spanwire-e2e`, the hub on `E2E_HUB_PORT`, default 3101), builds the UI and serves it with `vite preview` on `E2E_PORT` (default 3100), whose proxy sends the hub's paths to the hub; on exit it takes the stack down. The hub runs with `NODE_ENV=development` and `SPANWIRE_E2E=1`: the test switches exist only outside production. The image is pulled every run (`SPANWIRE_HUB_PULL=never` for one built locally); pulling the private hub image needs `docker login ghcr.io` with a token that can read packages. First time on a machine: `npx playwright install chromium` (CI adds `--with-deps`).

- The way in is the kit's test sign-in route, `GET /api/test/sign-in?email=…&next=/path`, which exists only with `SPANWIRE_E2E=1` outside a production build; any `@example.com` address is allowed. No mail is needed.
- A station is `tests/fake-station.ts` over `fetch` against the running server, with the token read from the install command the page shows (`data-testid="install-command"`). Set `station.answer` to shape its results; it never runs `claude`.
- Push (`e2e/push.spec.ts`): the hub pushes over plain http only to 127.0.0.1, so the stack's `push` sidecar shares the hub's network and forwards `E2E_PUSH_PORT` (3102) to the spec's push service at `E2E_PUSH_HOST` (the Docker host locally, the job's address in CI).
- Prefer roles and labels from the copy (`components/copy/en.ts`) over CSS; `data-testid` marks rows (`session`, `station`) and secrets shown once.
