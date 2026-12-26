// Images in a driven session's prompt (Spanwire #299): picked, pasted or dropped, shown as thumbnails that can be removed, sent as ACP's image
// blocks, and in the conversation as sent and after a reload. A session whose agent takes none offers no button.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "./fixtures";
import { openSession, pick, png, prompts, sizeOf, WITHOUT_IMAGES } from "./images";
import { acpDefault, loadOf, type Acp } from "../tests/fake-station";

const FIELD = { name: "Prompt" };
type File = { name: string; mimeType: string; buffer: Buffer };

/** Pastes a file into the field, or drops it on the conversation. */
async function hand(page: Page, how: "paste" | "drop", file: File) {
  const target = how === "paste" ? page.getByRole("textbox", FIELD) : page.getByRole("region", { name: "Conversation" });
  await target.evaluate(
    (el, { how, name, type, data }) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([Uint8Array.from(atob(data), c => c.charCodeAt(0))], name, { type }));
      const init = { bubbles: true, cancelable: true };
      el.dispatchEvent(
        how === "paste" ? new ClipboardEvent("paste", { ...init, clipboardData: transfer }) : new DragEvent("drop", { ...init, dataTransfer: transfer }),
      );
    },
    { how, name: file.name, type: file.mimeType, data: file.buffer.toString("base64") },
  );
}

test("images go in by button, paste and drop, one is removed, and the rest reach the agent and stay in the conversation", async ({ page, baseURL }) => {
  const st = await openSession(page, baseURL!, "images@example.com", "image-box");
  const thumbnails = page.getByTestId("composer-image");
  await pick(page, [await png(page, "wide.png", 3136, 400), await png(page, "second.png", 20, 10)]);
  await expect(thumbnails.getByRole("img")).toHaveCount(2);
  await hand(page, "paste", await png(page, "pasted.png", 30, 10));
  await hand(page, "drop", await png(page, "dropped.png", 40, 10));
  await expect(thumbnails.getByRole("img")).toHaveCount(4);
  await expect(page.getByText("4 images added")).toBeAttached();
  expect((await new AxeBuilder({ page }).include("form[aria-label=Prompt]").analyze()).violations).toEqual([]);

  // With the keyboard: an image goes, and the field has the focus again.
  await page.getByRole("button", { name: "Remove second.png" }).press("Enter");
  await expect(thumbnails).toHaveCount(3);
  await expect(page.getByRole("textbox", FIELD)).toBeFocused();

  await page.getByRole("textbox", FIELD).fill("What is this?");
  await page.getByRole("textbox", FIELD).press("Enter");
  await expect.poll(() => prompts(st).length).toBe(1);
  const [said, ...images] = prompts(st)[0]!;
  expect(said).toEqual({ type: "text", text: "What is this?" });
  expect(images.map(b => [b.type, b.mimeType, sizeOf(b.data!)])).toEqual([
    ["image", "image/png", [1568, 200]],
    ["image", "image/png", [30, 10]],
    ["image", "image/png", [40, 10]],
  ]);
  await expect(thumbnails).toHaveCount(0);
  const sent = page.getByRole("img", { name: "Image you sent" });
  await expect(sent).toHaveCount(3);

  // After a reload the images come from the station's history.
  st.respond = (m: Acp) => {
    if (m.method !== "session/load") {
      return acpDefault(m);
    }
    const replay = loadOf(m);
    const chunks = prompts(st)[0]!.map(content => ({
      jsonrpc: "2.0",
      method: "session/update",
      params: { sessionId: m.params!.sessionId, update: { sessionUpdate: "user_message_chunk", content }, _meta: { "spanwire.app/load": m.id } },
    }));
    return [...replay.slice(0, -1), ...chunks, replay.at(-1)];
  };
  await page.reload();
  await expect(sent).toHaveCount(3);
  expect(await sent.evaluateAll(all => all.map(x => x.getAttribute("src")))).toEqual(images.map(b => `data:image/png;base64,${b.data}`));
  await st.disconnect();
});

test("an image alone can be sent, a file that is none is refused, and an agent that takes none offers no button", async ({ page, baseURL }) => {
  const st = await openSession(page, baseURL!, "images-alone@example.com", "alone-box");
  // The session works, so without anything to send the bar has only its stop button.
  await expect(page.getByRole("button", { name: "Send" })).toHaveCount(0);
  await hand(page, "drop", { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("notes") });
  await expect(page.getByTestId("toast").filter({ hasText: "Only PNG, JPEG, GIF and WebP" })).toBeVisible();
  await hand(page, "drop", { name: "broken.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
  await expect(page.getByTestId("toast").filter({ hasText: "couldn't be read" })).toBeVisible();
  await expect(page.getByTestId("composer-image")).toHaveCount(0);
  await pick(page, [await png(page, "alone.png", 20, 10)]);
  await page.getByRole("button", { name: "Send" }).click();
  await expect.poll(() => prompts(st).map(p => p.map(b => b.type))).toEqual([["image"]]);

  await page.goto(`/sessions/alone-box/${WITHOUT_IMAGES}`);
  await expect(page.getByRole("textbox", FIELD)).toBeVisible();
  await expect(page.getByRole("button", { name: "Add images" })).toHaveCount(0);
  await st.disconnect();
});
