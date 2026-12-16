// The language the pages speak in the browser (#316): the person's pick, else the browser's first that the pages speak, else English.
import { describe, expect, it } from "vitest";
import { pageLanguage } from "@/client/language";

describe("pageLanguage", () => {
  it("takes the language the person picked", () => {
    expect(pageLanguage("tz=UTC; lang=de", ["en-US"])).toBe("de");
  });

  it("takes the browser's first language the pages speak without a pick", () => {
    expect(pageLanguage("", ["fr-FR", "de-AT", "en"])).toBe("de");
  });

  it("passes over a pick the pages don't speak", () => {
    expect(pageLanguage("lang=fr", ["en-GB"])).toBe("en");
  });

  it("falls back to English", () => {
    expect(pageLanguage("", ["ja"])).toBe("en");
  });
});
