// A station's folders (#301): its default folder, where a session opens when no folder is given, and its allowed folders, where sessions
// may start. The start form offers them and marks a folder outside them before Start; the settings say when the default folder is outside.

/** A folder without the slashes at its end ("/" stays "/"). */
const bare = (folder: string) => folder.trim().replace(/(.)\/+$/, "$1");

/**
 * Whether a folder lies in one of the allowed folders (or is one). Only absolute paths can be judged here: `~` and relative paths are the
 * station's to resolve, so they count as inside, and the station decides.
 */
export function insideAllowed(folder: string, allowed: readonly string[]): boolean {
  const f = bare(folder);
  if (!f.startsWith("/") || allowed.length === 0) {
    return true;
  }
  return allowed.map(bare).some(root => root === "/" || f === root || f.startsWith(`${root}/`));
}

/** The folders the start form offers: the default folder first, then the allowed ones, each once. */
export function folderChoices(host: { startDir?: string; roots?: readonly string[] } | null | undefined): string[] {
  const all = [host?.startDir ?? "", ...(host?.roots ?? [])].map(bare).filter(Boolean);
  return [...new Set(all)];
}

/** Whether the default folder an install command gives differs from the one the station runs with now: then it waits for a reinstall. */
export function waitsForReinstall(install: string | null | undefined, running: string | null | undefined): boolean {
  const wanted = bare(install ?? "");
  return wanted !== "" && running !== undefined && running !== null && wanted !== bare(running);
}

/** The allowed folders as typed into the settings, one per line. */
export const linesOf = (text: string) =>
  text
    .split("\n")
    .map(r => r.trim())
    .filter(Boolean);
