// The web UI's build (#316, ADR 0073): plain files in dist/, which the web image serves (Dockerfile) and Spanwire/native bundles.
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin, type ProxyOptions } from "vite";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/**
 * In the app's build, next-app-kit-ui's import of better-auth's React client goes to client/native-auth-client.ts, which gives the client
 * an address better-auth accepts (ADR 0074). Only the kit's import: the wrapper itself imports the real one.
 */
function authClientForTheApp(): Plugin {
  return {
    name: "spanwire:native-auth-client",
    enforce: "pre",
    resolveId(source, importer) {
      return source === "better-auth/react" && importer?.includes("/node_modules/next-app-kit-ui/") ? here("client/native-auth-client.ts") : null;
    },
  };
}

/**
 * The hub's paths, as the Caddyfile's `@hub` matcher lists them (a trailing star takes everything below a path), as one pattern for Vite's proxy.
 * `npm run dev` and the e2e tests send them to the hub at SPANWIRE_HUB_URL, as Caddy does in the stack; the Host header stays, so the hub
 * sees the address the browser opened.
 */
function toTheHub(): Record<string, ProxyOptions> {
  const paths = /@hub path (.+)/
    .exec(readFileSync(here("Caddyfile"), "utf8"))![1]!
    .trim()
    .split(/\s+/);
  // Vite matches the address with its query: an exact path ends there or at its "?".
  const pattern = paths
    .map(p => p.replaceAll(".", "\\."))
    .map(p => (p.endsWith("*") ? p.slice(0, -1) : `${p}(\\?|$)`))
    .join("|");
  return { [`^(${pattern})`]: { target: process.env.SPANWIRE_HUB_URL ?? "http://localhost:3001", changeOrigin: false, ws: true } };
}

// `--mode native` is the build Spanwire's app bundles (npm run build:native): the same pages without the hub's sign-in and consent
// (app/routes.tsx), in dist-native/.
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === "native" ? [authClientForTheApp()] : [])],
  resolve: { alias: { "@": here(".") } },
  build: { outDir: mode === "native" ? "dist-native" : "dist", sourcemap: true },
  server: { proxy: toTheHub() },
  preview: { proxy: toTheHub() },
}));
