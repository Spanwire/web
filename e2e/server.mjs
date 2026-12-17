// Starts Spanwire for the e2e tests (#316): the hub image with a throwaway Postgres (e2e/compose.yaml), then the built UI on E2E_PORT
// (vite build, vite preview), whose proxy sends the hub's paths to it as Caddy does in the stack. Playwright's webServer runs this; on
// SIGINT or SIGTERM it stops the preview and takes the stack down.
import { spawn, spawnSync } from "node:child_process";

const PORT = process.env.E2E_PORT ?? "3100";
const HUB_PORT = process.env.E2E_HUB_PORT ?? "3101";
const COMPOSE = ["compose", "-f", "e2e/compose.yaml", "-p", "spanwire-e2e"];
// The stack's ports are published where its Docker daemon runs: this machine, or the Docker-in-Docker sidecar DOCKER_HOST names.
const DOCKER = /^tcp:\/\/([^:/]+)/.exec(process.env.DOCKER_HOST ?? "")?.[1] ?? "localhost";
const ENV = { ...process.env, E2E_PORT: PORT, E2E_HUB_PORT: HUB_PORT };

/** Runs a command to its end, or exits with its status. */
function run(command, args) {
  const r = spawnSync(command, args, { stdio: "inherit", env: ENV });
  if (r.status !== 0) {
    process.exit(r.status ?? 1);
  }
}

run("docker", [...COMPOSE, "up", "-d", "--wait"]);
// 127.0.0.1, not localhost: localhost may bind ::1 alone, and the specs' own fetch (FakeStation) goes to 127.0.0.1.
run("npx", ["vite", "build"]);
const PREVIEW = spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", PORT, "--strictPort"], {
  stdio: "inherit",
  env: { ...ENV, SPANWIRE_HUB_URL: `http://${DOCKER}:${HUB_PORT}` },
});

let stopping = false;
const down = () => spawnSync("docker", [...COMPOSE, "down", "-v", "--remove-orphans"], { stdio: "inherit", env: ENV });
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    stopping = true;
    PREVIEW.kill(sig);
  });
}
// A preview killed by a signal (the kernel's OOM killer sends SIGKILL) leaves no stack trace: say so, or the tests after it only see
// ERR_CONNECTION_REFUSED. The hub's log goes to the output when the preview ends unasked.
PREVIEW.on("exit", (code, signal) => {
  if (!stopping) {
    console.error(`e2e server: the preview ended (${signal ?? code})`);
    spawnSync("docker", [...COMPOSE, "logs", "--tail", "200", "hub"], { stdio: "inherit", env: ENV });
  }
  down();
  process.exit(stopping ? 0 : (code ?? 1));
});
