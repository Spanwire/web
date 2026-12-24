// The Return key of the composers, a session's and the Messages chat's (#303), as in the Claude app and most chats: Return sends, Shift+Return and ⌘+Return (Ctrl+Return off the Mac)
// make a new line. Return that ends an input method's composition (Japanese input, dictation) only ends it. On a touch device without a
// hardware keyboard Return stays a new line and the send button sends.
import { useSyncExternalStore, type KeyboardEvent } from "react";

/** What of a key press decides what Return does. */
export type ReturnPress = Pick<KeyboardEvent, "key" | "keyCode" | "shiftKey" | "ctrlKey" | "metaKey" | "altKey"> & { nativeEvent: { isComposing: boolean } };

/** What Return does: send the prompt, put a new line where the cursor is, or what the field does anyway (`default`). */
export type ReturnAction = "send" | "newline" | "default";

/** What a key press in the composer does; `touch` is a device whose only keyboard is on the screen. */
export function returnAction(e: ReturnPress, touch: boolean): ReturnAction {
  // Safari ends a composition with an Enter whose isComposing is already false, but whose keyCode is still 229.
  if (e.key !== "Enter" || e.nativeEvent.isComposing || e.keyCode === 229) {
    return "default";
  }
  if (e.ctrlKey || e.metaKey) {
    // A text field puts no line in for Ctrl+Return or ⌘+Return of its own.
    return "newline";
  }
  if (e.shiftKey || e.altKey || touch) {
    return "default";
  }
  return "send";
}

/** Puts a line break at the cursor as typing would: undoable, and with the input event the field's state follows. */
function insertNewline(field: HTMLTextAreaElement) {
  if (!field.ownerDocument.execCommand("insertText", false, "\n")) {
    field.setRangeText("\n", field.selectionStart, field.selectionEnd, "end");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

/** The composer field's onKeyDown: Return sends its form, ⌘/Ctrl+Return makes a new line, everything else is the field's. */
export function onReturn(touch: boolean) {
  return (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const action = returnAction(e, touch);
    if (action === "default") {
      return;
    }
    e.preventDefault();
    if (action === "newline") {
      insertNewline(e.currentTarget);
    } else {
      e.currentTarget.form?.requestSubmit();
    }
  };
}

/** A device without a hardware keyboard, as far as a page can tell: it can't hover, and its pointer is a finger. */
export const TOUCH = "(hover: none) and (pointer: coarse)";

/** Whether this is a touch device without a hardware keyboard (TOUCH); false until the page runs in a browser. */
export function useTouchOnly(): boolean {
  return useSyncExternalStore(
    change => {
      const m = matchMedia(TOUCH);
      m.addEventListener("change", change);
      return () => m.removeEventListener("change", change);
    },
    () => matchMedia(TOUCH).matches,
    () => false,
  );
}

/** A composer field's key props: Return as above, and the shortcut it announces (none where Return is only a new line). */
export function returnKeyProps(touch: boolean) {
  return { onKeyDown: onReturn(touch), "aria-keyshortcuts": touch ? undefined : "Enter" };
}

/** returnKeyProps for this device. */
export function useReturnKeys() {
  return returnKeyProps(useTouchOnly());
}

/** A composer's hint for its keys, off the Mac and on it. */
export type SendHints = { sendHint: string; sendHintMac: string };

/** The hint that names the keys, where there is a hardware keyboard: with ⌘ on a Mac, Ctrl elsewhere. */
export function useSendHint(t: SendHints): string | undefined {
  const touch = useTouchOnly();
  const mac = useMac();
  if (touch) {
    return undefined;
  }
  return mac ? t.sendHintMac : t.sendHint;
}

/** Whether the reader is on a Mac, where ⌘ takes Ctrl's place. */
function useMac(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );
}
