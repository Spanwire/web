// A prompt as ACP has it (Spanwire's live.md, ADR 0102): the person's text and their images as content blocks, sent unchanged to the agent.

/** A block of a prompt: a text, or an image with its format and its data in base64. */
export type PromptBlock = { type: "text"; text: string } | { type: "image"; mimeType: string; data: string };

/** The most a prompt with its images may weigh, as the hub and the station take it. */
const MAX_PROMPT_BYTES = 5 * 1024 * 1024;

/** What the JSON around a block weighs, at most. */
const BLOCK_BYTES = 100;

const DATA_URL = /^data:(image\/[\w.+-]+);base64,/;

/** An image's data URL as ACP's block; null for anything else. */
function imageBlock(url: string): PromptBlock | null {
  const m = DATA_URL.exec(url);
  return m && { type: "image", mimeType: m[1]!, data: url.slice(m[0].length) };
}

/** The prompt of a text and images (their data URLs): the text first, left out when empty. */
export const promptOf = (text: string, images: string[] = []): PromptBlock[] => [
  ...(text ? [{ type: "text" as const, text }] : []),
  ...images.flatMap(url => imageBlock(url) ?? []),
];

/** What a block weighs in the message: its data, which base64 keeps to one byte a character, or its text as JSON. */
const weightOf = (b: PromptBlock) => (b.type === "image" ? b.data.length : new Blob([JSON.stringify(b.text)]).size) + BLOCK_BYTES;

/** Whether the prompt weighs more than the hub takes. */
export const isTooLarge = (prompt: PromptBlock[]) => prompt.reduce((n, b) => n + weightOf(b), 0) > MAX_PROMPT_BYTES;

/** An image block's data URL, for the page to draw; null for a content block that is no image. */
export function imageUrlOf(content: unknown): string | null {
  const c = content as { type?: unknown; mimeType?: unknown; data?: unknown } | null | undefined;
  const url = c?.type === "image" ? `data:${String(c.mimeType)};base64,${String(c.data)}` : "";
  return DATA_URL.test(url) ? url : null;
}

/** What a history tells a prompt by: its text, or its first image when it has none. */
export function markOf(prompt: PromptBlock[]): string | null {
  const text = prompt.find(b => b.type === "text");
  const image = prompt.find(b => b.type === "image");
  return text?.text ?? image?.data ?? null;
}
