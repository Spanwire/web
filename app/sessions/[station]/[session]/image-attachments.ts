// The images a person adds to a prompt (Spanwire #299), as assistant-ui's attachments: the composer's button, paste and drop hand it the
// files. An image larger than Claude looks at is scaled down in the browser, so a prompt stays well under what the hub takes.
import type { AttachmentAdapter, PendingAttachment } from "@assistant-ui/react";

/** The formats the agents take. */
const ACCEPT = "image/png,image/jpeg,image/gif,image/webp";
/** The longest edge Claude looks at, in pixels: a larger image is scaled down to it anyway, on its side. */
const LONGEST_EDGE = 1568;
/** What one image may weigh before it is written again as a JPEG. */
const ENOUGH_BYTES = 1024 * 1024;
const PNG = "image/png";
const JPEG = "image/jpeg";

/** By how much an image is scaled: 1 when its longest edge is short enough. */
export const scaleOf = (width: number, height: number) => Math.min(1, LONGEST_EDGE / Math.max(width, height));

/** The image drawn at `scale`, in the format `type`; on white where the format has no transparency. */
function drawn(image: ImageBitmap, scale: number, type: string): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const c = canvas.getContext("2d")!;
  if (type === JPEG) {
    c.fillStyle = "#fff";
    c.fillRect(0, 0, canvas.width, canvas.height);
  }
  c.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error("the image couldn't be drawn"))), type, 0.85));
}

/** The image as it is sent: as it came when it is small enough, else scaled down, and as a JPEG when it still weighs a lot. */
export async function shrunk(file: Blob, draw = drawn): Promise<Blob> {
  const image = await createImageBitmap(file);
  try {
    const scale = scaleOf(image.width, image.height);
    if (scale === 1 && file.size <= ENOUGH_BYTES) {
      return file;
    }
    const kept = await draw(image, scale, file.type === JPEG ? JPEG : PNG);
    const small = kept.size <= ENOUGH_BYTES ? kept : await draw(image, scale, JPEG);
    return scale === 1 && small.size >= file.size ? file : small;
  } finally {
    image.close();
  }
}

/** A blob as a data URL. */
const dataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error("the image couldn't be read"));
    reader.readAsDataURL(blob);
  });

/** assistant-ui's adapter for a prompt's images: each is listed at once, and ready once it is scaled and read. */
export const IMAGE_ATTACHMENTS: AttachmentAdapter = {
  accept: ACCEPT,
  async *add({ file }) {
    const image = { id: crypto.randomUUID(), type: "image", name: file.name, contentType: file.type, file };
    yield { ...image, status: { type: "running", reason: "uploading", progress: 0 } } satisfies PendingAttachment;
    const url = await dataUrl(await shrunk(file));
    yield {
      ...image,
      content: [{ type: "image", image: url, filename: file.name }],
      status: { type: "requires-action", reason: "composer-send" },
    } satisfies PendingAttachment;
  },
  remove: async () => {},
  send: async a => ({ ...a, status: { type: "complete" }, content: a.content ?? [] }),
};

type Attached = { readonly content?: readonly { type: string; image?: string }[]; readonly status: { type: string } };

/** The data URLs of the images added, and whether each is ready to be sent. */
export const imagesOf = (attachments: readonly Attached[]) => ({
  urls: attachments.flatMap(a => (a.content ?? []).flatMap(p => (p.type === "image" && p.image ? [p.image] : []))),
  ready: attachments.every(a => a.status.type === "requires-action" || a.status.type === "complete"),
});
