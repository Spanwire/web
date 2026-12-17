// Whether a prompt is a slash command (#222): on a station whose owner turned them off, neither the composer nor prompt_session sends
// one. Leading whitespace and invisible format characters (U+200B, U+FEFF, U+2060 …) don't hide the slash.
const LEADING = /^[\s\p{Cf}]+/u;

/** Whether the text, after leading whitespace and format characters, starts with a slash. */
export const isSlashCommand = (text: string): boolean => text.replace(LEADING, "").startsWith("/");
