// Turns the V8 coverage of the e2e run into coverage/e2e/lcov.info for Teamscale's Test Gap analysis: the server's (e2e/server.mjs writes
// it to <E2E_COVERAGE_DIR>/server) and the browser's (e2e/fixtures.ts, <E2E_COVERAGE_DIR>/browser), merged into one report. The hub's
// bundle and the UI's chunks are mapped back to the sources through their source maps, and only the app's own files are kept, with paths relative to the
// repository root, as Teamscale analyzes them.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { encodedMap, FlattenMap } from "@jridgewell/trace-mapping";
import CoverageReport from "monocart-coverage-reports";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const RAW = resolve(ROOT, process.argv[2] ?? "coverage/e2e-raw");
const OUT = resolve(ROOT, process.argv[3] ?? "coverage/e2e");
const OWN = /^(app|backend|client|components|lib)\/.+\.tsx?$/;

/** A source's path relative to the repository root, with forward slashes; Vite's maps name it relative to dist/assets/. */
function toRepoPath(path) {
  if (path.startsWith("../")) {
    return path.replace(/^(\.\.\/)+/, "");
  }
  // monocart hands over absolute paths without their leading slash.
  const bare = path.startsWith(ROOT.slice(1)) ? `/${path}` : resolve(ROOT, path);
  const file = path.startsWith("file://") ? fileURLToPath(path) : bare;
  return relative(ROOT, file).split("\\").join("/");
}

const REPORT = new CoverageReport({
  name: "Spanwire e2e (server and browser)",
  outputDir: OUT,
  reports: [["lcovonly", { file: "lcov.info" }], "console-summary"],
  // Only the hub's bundle (.hub/, #315) and the UI's chunks (/assets/, #316) carry the app's code; their node_modules sources are left out
  // by sourceFilter.
  entryFilter: entry => /^(file:\/\/.*\/\.hub\/|https?:\/\/[^/]+\/assets\/)/.test(entry.url),
  sourceFilter: path => OWN.test(toRepoPath(path)),
  sourcePath: path => toRepoPath(path),
  cleanCache: true,
  logging: process.env.MCR_DEBUG ? "debug" : "info",
});
await REPORT.addFromDir(join(RAW, "server"));
const BROWSER = join(RAW, "browser");
for (const file of existsSync(BROWSER) ? readdirSync(BROWSER) : []) {
  const entries = JSON.parse(readFileSync(join(BROWSER, file), "utf8"));
  for (const entry of entries) {
    // An index map (sections), which monocart cannot read, is flattened to a plain map.
    entry.sourceMap = entry.sourceMap?.sections ? encodedMap(new FlattenMap(entry.sourceMap)) : (entry.sourceMap ?? undefined);
  }
  // Entries without a map are not the app's code. A chunk each document of the test loaded is one entry per
  // document, each with what ran there: one batch holds one copy of each chunk, and monocart sums the batches.
  const batches = [];
  for (const entry of entries.filter(e => e.sourceMap)) {
    const batch = batches.find(b => !b.has(entry.url)) ?? batches[batches.push(new Map()) - 1];
    batch.set(entry.url, entry);
  }
  for (const batch of batches) {
    await REPORT.add([...batch.values()]);
  }
}
await REPORT.generate();

// A chunk without a source map stays under its own path; Teamscale knows no such file, so its records are dropped.
const LCOV = join(OUT, "lcov.info");
const RECORDS = readFileSync(LCOV, "utf8")
  .split(/^end_of_record\n/m)
  .filter(r => r.trim());
const OWN_RECORDS = RECORDS.filter(r => OWN.test(/^SF:(.*)$/m.exec(r)?.[1] ?? ""));
writeFileSync(LCOV, OWN_RECORDS.map(r => `${r}end_of_record\n`).join(""));
console.log(`coverage/e2e: ${OWN_RECORDS.length} of the app's files in lcov.info`);
