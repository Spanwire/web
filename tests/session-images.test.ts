// Images in a prompt (Spanwire #299): the person's images become ACP's blocks and back, a prompt over the limit is known before it is sent,
// a large image is scaled down, and the composer offers images only where the session's agent takes them.
import { AssistantRuntimeProvider, useExternalStoreRuntime, type PendingAttachment, type ThreadMessageLike } from "@assistant-ui/react";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Composer } from "@/app/sessions/[station]/[session]/Composer";
import { IMAGE_ATTACHMENTS, imagesOf, scaleOf, shrunk } from "@/app/sessions/[station]/[session]/image-attachments";
import { imageUrlOf, isTooLarge, promptOf } from "@/app/sessions/[station]/[session]/prompt";
import { threadOf } from "@/app/sessions/[station]/[session]/session-thread";
import { fold } from "@/app/sessions/[station]/[session]/timeline";
import type { DrivenView } from "@/client/types";
import { copyFor } from "@/components/copy";

const PNG = "image/png";
const JPEG = "image/jpeg";
const MIB = 1024 * 1024;
const IMAGE = "data:image/png;base64,QUJD";
const BLOCK = { type: "image", mimeType: PNG, data: "QUJD" };
const said = (content: unknown) => ({ update: { sessionUpdate: "user_message_chunk", content } });
const text = (t: string) => ({ type: "text", text: t });

describe("a prompt with images", () => {
  it("is the text and ACP's image blocks, and only what there is", () => {
    expect(promptOf("look", [IMAGE])).toEqual([text("look"), BLOCK]);
    expect(promptOf("", [IMAGE])).toEqual([BLOCK]);
    expect(promptOf("", ["data:text/html;base64,QUJD", "https://example.com/a.png"])).toEqual([]);
    expect(imageUrlOf(BLOCK)).toBe(IMAGE);
    expect(imageUrlOf({ type: "image", mimeType: "text/html", data: "QUJD" })).toBeNull();
    expect(imageUrlOf(text("look"))).toBeNull();
  });

  it("is too large over 5 MiB, all its images together", () => {
    const half = `data:image/png;base64,${"A".repeat(2.5 * MIB)}`;
    expect(isTooLarge(promptOf("look", [half]))).toBe(false);
    expect(isTooLarge(promptOf("look", [half, half]))).toBe(true);
  });
});

describe("the conversation", () => {
  it("holds a prompt's images with its text as one message", () => {
    const t = fold([said(text("look")), said(BLOCK), said(BLOCK), { update: { sessionUpdate: "agent_message_chunk", content: text("A cat.") } }, said(BLOCK)]);
    expect(t.items.map(x => (x.kind === "user" ? [x.text, x.images] : x.kind))).toEqual([["look", [IMAGE, IMAGE]], "agent", ["", [IMAGE]]]);
    const thread = threadOf(t.items, false);
    expect(thread[0]!.content).toEqual([{ type: "image", image: IMAGE }, { type: "image", image: IMAGE }, text("look")]);
    expect(thread[2]!.content).toEqual([{ type: "image", image: IMAGE }]);
  });

  it("names an older image the station left out on a line of its own", () => {
    expect(fold([said(text("look")), said(text("[image]"))]).items).toMatchObject([{ kind: "user", text: "look\n[image]" }]);
  });
});

/** The browser's image decoder, for an image of this size. */
function decoder(width: number, height: number) {
  const close = vi.fn();
  vi.stubGlobal("createImageBitmap", async () => ({ width, height, close }));
  return close;
}
const blob = (bytes: number, type: string) => new Blob([new Uint8Array(bytes)], { type });

describe("an image added", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("goes as it came when it is small, and is scaled down to the longest edge Claude looks at", async () => {
    expect([scaleOf(800, 600), scaleOf(3136, 1000), scaleOf(1000, 3136)]).toEqual([1, 0.5, 0.5]);
    const close = decoder(800, 600);
    const small = blob(10, PNG);
    expect(await shrunk(small)).toBe(small);
    expect(close).toHaveBeenCalled();
    decoder(3136, 1000);
    const draw = vi.fn(async (_image: ImageBitmap, _scale: number, type: string) => blob(10, type));
    expect((await shrunk(small, draw)).type).toBe(PNG);
    expect(draw.mock.calls.map(c => c.slice(1))).toEqual([[0.5, PNG]]);
  });

  it("becomes a JPEG when it still weighs a lot, unless that is no smaller", async () => {
    decoder(800, 600);
    const large = blob(2 * MIB, PNG);
    const draw = (size: number) => vi.fn(async (_image: ImageBitmap, _scale: number, type: string) => blob(type === JPEG ? size : 2 * MIB, type));
    expect((await shrunk(large, draw(10))).type).toBe(JPEG);
    expect(await shrunk(large, draw(3 * MIB))).toBe(large);
  });

  it("is listed at once and ready with its data, and an unreadable one fails", async () => {
    decoder(1, 1);
    vi.stubGlobal(
      "FileReader",
      class {
        result = IMAGE;
        onload = () => {};
        readAsDataURL() {
          queueMicrotask(() => this.onload());
        }
      },
    );
    const file = new File(["ABC"], "a.png", { type: PNG });
    const states: PendingAttachment[] = [];
    for await (const a of IMAGE_ATTACHMENTS.add({ file }) as AsyncGenerator<PendingAttachment>) {
      states.push(a);
    }
    expect(states.map(a => [a.id === states[0]!.id, imagesOf([a])])).toEqual([
      [true, { urls: [], ready: false }],
      [true, { urls: [IMAGE], ready: true }],
    ]);
    const sent = await IMAGE_ATTACHMENTS.send(states[1]!);
    expect(imagesOf([sent])).toEqual({ urls: [IMAGE], ready: true });
    expect((await IMAGE_ATTACHMENTS.send(states[0]!)).content).toEqual([]);
    await IMAGE_ATTACHMENTS.remove(sent);
    vi.stubGlobal("createImageBitmap", async () => Promise.reject(new Error("no image")));
    await expect(shrunk(file)).rejects.toThrow("no image");
  });
});

/** The composer of a session whose agent takes images or doesn't, as HTML. */
function composer(image: boolean, lang: "en" | "de" = "en") {
  const session = { stationOnline: true, status: "idle", station: "devbox", allowSlashCommands: true, promptCapabilities: { image } } as unknown as DrivenView;
  const props = { session, name: "devbox", maxText: 100, settings: null, onSend: async () => true, onStop: async () => {}, t: copyFor(lang).session };
  function Page({ children }: { children?: ReactNode }) {
    const adapters = image ? { attachments: IMAGE_ATTACHMENTS } : undefined;
    const runtime = useExternalStoreRuntime<ThreadMessageLike>({ messages: [], convertMessage: m => m, onNew: async () => {}, adapters });
    return createElement(AssistantRuntimeProvider, { runtime } as ComponentProps<typeof AssistantRuntimeProvider>, children);
  }
  return renderToStaticMarkup(createElement(Page, null, createElement(Composer, props)));
}

describe("the composer", () => {
  it("offers images only where the session's agent takes them", () => {
    expect(composer(true)).toContain('aria-label="Add images"');
    expect(composer(true, "de")).toContain('aria-label="Bilder hinzufügen"');
    expect(composer(false)).not.toContain("Add images");
  });
});
