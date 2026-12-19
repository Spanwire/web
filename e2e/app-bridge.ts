// A stand-in for Spanwire/native's bridge (window.spanwireNative), which makes the page Spanwire's app as far as its doors go.
import type { Page } from "@playwright/test";

/**
 * Makes the page Spanwire's app as far as This Mac goes, with `doors` as its stations, each door answering an action with `answers[action]`
 * (window.asked records what they were asked); returns every request to /api/ from then on.
 */
export async function asTheApp(page: Page, doors: unknown, answers: Record<string, unknown> = {}): Promise<string[]> {
  await page.addInitScript(
    ({ stations, answers }) => {
      const asked: { action: string; args: unknown }[] = [];
      const request = async (_station: string, action: string, args: unknown) => {
        asked.push({ action, args });
        return answers[action] ?? { ok: true, result: null };
      };
      Object.assign(window, { asked, spanwireNative: { platform: "macos", stations, request } });
    },
    { stations: doors, answers },
  );
  const sent: string[] = [];
  page.on("request", r => {
    if (new URL(r.url()).pathname.startsWith("/api/")) {
      sent.push(`${r.url()} ${r.postData() ?? ""}`);
    }
  });
  return sent;
}
