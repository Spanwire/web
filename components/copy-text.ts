/** True when the text reached the clipboard: the text stays selectable, and claiming "Copied" after a failure would lose the token shown only once. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
