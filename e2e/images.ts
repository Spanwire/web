// What the tests of images in a prompt share (Spanwire #299): a session whose agent takes images, an image as a file, and what the station
// was sent.
import type { Page } from "@playwright/test";
import { expect } from "./fixtures";
import { connectDrivenStation } from "./seed";
import type { FakeStation } from "../tests/fake-station";

/** The driven session of wire/fixtures/snapshot-driven.json whose agent takes images. */
export const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
/** The one whose agent takes none. */
export const WITHOUT_IMAGES = "c2f81e4a-9d63-4b07-a5e1-7f0b3c8d2e19";

type Block = { type: string; text?: string; mimeType?: string; data?: string };

/** Signs in, connects the station and opens the session's page, live. */
export async function openSession(page: Page, baseURL: string, email: string, name: string): Promise<FakeStation> {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent(email)}&next=/sessions`);
  const st = await connectDrivenStation(page, baseURL, name);
  await page.goto(`/sessions/${name}/${SESSION}`);
  await expect(page.locator("[data-live]").first()).toHaveAttribute("data-live", "live");
  return st;
}

/** A PNG of this size, drawn by the page's own browser, as a file to pick. */
export async function png(page: Page, name: string, width: number, height: number) {
  const data = await page.evaluate(
    ([w, h]) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
      const c = canvas.getContext("2d")!;
      c.fillStyle = "#3b82f6";
      c.fillRect(0, 0, w!, h!);
      return canvas.toDataURL("image/png").split(",")[1]!;
    },
    [width, height],
  );
  return { name, mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

/** Picks files with the composer's button. */
export async function pick(page: Page, files: { name: string; mimeType: string; buffer: Buffer }[]) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Add images" }).click();
  await (await chooser).setFiles(files);
}

/** The prompts the station was sent, as their blocks. */
export const prompts = (st: FakeStation) => st.acp.filter(m => m.method === "session/prompt").map(m => (m.params as { prompt: Block[] }).prompt);

/** The width and height of a PNG in base64. */
export function sizeOf(data: string) {
  const b = Buffer.from(data, "base64");
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
