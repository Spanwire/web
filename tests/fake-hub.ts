// A hub for the pages' hooks (#316): fetch answers each call with the next of `answers`, recording what was asked.
import { vi } from "vitest";

/** Stubs fetch; returns what was asked, as [method, url, body]. Undo with vi.unstubAllGlobals(). */
export function hub(...answers: [number, unknown][]) {
  const asked: [string, string, unknown][] = [];
  vi.stubGlobal("fetch", async (url: string, init: { method: string; body?: string }) => {
    asked.push([init.method, url, init.body ? JSON.parse(init.body) : undefined]);
    const [status, body] = answers.shift() ?? [200, {}];
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  });
  return asked;
}
