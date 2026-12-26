// What a broken connection may have lost (Spanwire/web #16): a prompt counts as arrived when the history read after it holds it.
import { describe, expect, it } from "vitest";
import { missingFrom, updateOf } from "@/app/sessions/[station]/[session]/acp-updates";
import { promptUpdate } from "@/app/sessions/[station]/[session]/session-connection";

const PAGE = [updateOf("s", promptUpdate("kept"), null)];

describe("prompts missing from the history", () => {
  it("are those it doesn't hold", () => {
    expect(missingFrom(["kept", "lost"], PAGE, "p1")).toEqual(["lost"]);
    expect(missingFrom(["lost"], [], null)).toEqual(["lost"]);
  });

  it("can't be told from a page that holds no prompt and has older ones before it", () => {
    expect(missingFrom(["sent"], [], "p1")).toEqual([]);
  });
});
