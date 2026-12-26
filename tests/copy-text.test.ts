// copyText (#79): whether the clipboard took the text, so the copy buttons only claim "Copied" when it did.
import { afterEach, describe, expect, it, vi } from "vitest";
import { copyText } from "@/components/copy-text";

const COMMAND = "spanwire install s1";

afterEach(() => vi.unstubAllGlobals());

describe("copyText", () => {
  it("answers true when the clipboard takes the text", async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await expect(copyText(COMMAND)).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith(COMMAND);
  });

  it("answers false when the clipboard refuses", async () => {
    const writeText = vi.fn(async () => {
      throw new Error("denied");
    });
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await expect(copyText(COMMAND)).resolves.toBe(false);
  });

  it("answers false when there is no clipboard at all", async () => {
    vi.stubGlobal("navigator", {});
    await expect(copyText(COMMAND)).resolves.toBe(false);
  });
});
