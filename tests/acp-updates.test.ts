// What a broken connection may have lost (Spanwire/web #16): a prompt counts as arrived when the history read after it holds it.
import { describe, expect, it } from "vitest";
import { missingFrom, updateOf } from "@/app/sessions/[station]/[session]/acp-updates";
import { promptOf, type PromptBlock } from "@/app/sessions/[station]/[session]/prompt";
import { promptUpdates } from "@/app/sessions/[station]/[session]/session-connection";

const IMAGE = "data:image/png;base64,QUJD";
const OTHER_IMAGE = "data:image/png;base64,REVG";
const pageOf = (prompt: PromptBlock[]) => promptUpdates(prompt).map(u => updateOf("s", u, null));
const PAGE = pageOf(promptOf("kept"));

describe("prompts missing from the history", () => {
  it("are those it doesn't hold", () => {
    expect(missingFrom([promptOf("kept"), promptOf("lost")], PAGE, "p1")).toEqual([promptOf("lost")]);
    expect(missingFrom([promptOf("lost")], [], null)).toEqual([promptOf("lost")]);
  });

  it("are told by their text, or by their image when they have none", () => {
    const page = pageOf([...promptOf("look"), ...promptOf("", [IMAGE])]);
    const [withText, alone, lost] = [promptOf("look", [OTHER_IMAGE]), promptOf("", [IMAGE]), promptOf("", [OTHER_IMAGE])];
    expect(missingFrom([withText, alone, lost], page, null)).toEqual([lost]);
  });

  it("can't be told from a page that holds no prompt and has older ones before it", () => {
    expect(missingFrom([promptOf("sent")], [], "p1")).toEqual([]);
  });
});
