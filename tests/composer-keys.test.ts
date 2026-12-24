// The session composer's Return key (#303): Return sends, Shift+Return and ⌘/Ctrl+Return make a new line, Return while an input method
// composes doesn't send, and on a touch device without a hardware keyboard Return stays a new line.
import type { KeyboardEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import { onReturn, returnAction, returnKeyProps, type ReturnPress } from "@/components/composer-keys";

const press = (over: Partial<Omit<ReturnPress, "nativeEvent">> & { isComposing?: boolean } = {}): ReturnPress => {
  const { isComposing = false, ...keys } = over;
  return { key: "Enter", keyCode: 13, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...keys, nativeEvent: { isComposing } };
};

describe("what Return does in the composer", () => {
  it("sends on Return alone", () => {
    expect(returnAction(press(), false)).toBe("send");
  });

  it("makes a new line on ⌘+Return and Ctrl+Return", () => {
    expect(returnAction(press({ metaKey: true }), false)).toBe("newline");
    expect(returnAction(press({ ctrlKey: true }), false)).toBe("newline");
    expect(returnAction(press({ ctrlKey: true }), true)).toBe("newline");
  });

  it("leaves Shift+Return and Alt+Return to the field, which makes a new line", () => {
    expect(returnAction(press({ shiftKey: true }), false)).toBe("default");
    expect(returnAction(press({ altKey: true }), false)).toBe("default");
  });

  it("doesn't send while an input method composes", () => {
    expect(returnAction(press({ isComposing: true }), false)).toBe("default");
    // Safari: the Enter that ends the composition says it no longer composes, but keeps keyCode 229.
    expect(returnAction(press({ keyCode: 229 }), false)).toBe("default");
  });

  it("keeps Return a new line on a touch device without a hardware keyboard", () => {
    expect(returnAction(press(), true)).toBe("default");
  });

  it("leaves every other key to the field", () => {
    expect(returnAction(press({ key: "a", keyCode: 65 }), false)).toBe("default");
    expect(returnAction(press({ key: "a", keyCode: 65, metaKey: true }), false)).toBe("default");
  });
});

type Field = { value: string; selectionStart: number; selectionEnd: number };

/** A key press on a field of a form, with what the handler can do to them. */
function keyDown(over: Partial<Omit<ReturnPress, "nativeEvent">> & { isComposing?: boolean }, execCommand = vi.fn(() => true)) {
  const requestSubmit = vi.fn();
  const field: Field & Record<string, unknown> = {
    value: "ab",
    selectionStart: 1,
    selectionEnd: 1,
    form: { requestSubmit },
    ownerDocument: { execCommand },
    dispatchEvent: vi.fn(),
    setRangeText(text: string, start: number, end: number) {
      field.value = field.value.slice(0, start) + text + field.value.slice(end);
    },
  };
  const e = { ...press(over), preventDefault: vi.fn(), currentTarget: field };
  return { e: e as unknown as KeyboardEvent<HTMLTextAreaElement>, field, requestSubmit, execCommand, preventDefault: e.preventDefault };
}

describe("the composer field's onKeyDown", () => {
  it("submits the form on Return, instead of a new line", () => {
    const k = keyDown({});
    onReturn(false)(k.e);
    expect(k.preventDefault).toHaveBeenCalled();
    expect(k.requestSubmit).toHaveBeenCalled();
    expect(k.execCommand).not.toHaveBeenCalled();
  });

  it("types a new line on ⌘+Return, as typing would", () => {
    const k = keyDown({ metaKey: true });
    onReturn(false)(k.e);
    expect(k.preventDefault).toHaveBeenCalled();
    expect(k.execCommand).toHaveBeenCalledWith("insertText", false, "\n");
    expect(k.requestSubmit).not.toHaveBeenCalled();
  });
});

describe("the composer field's new line, and the presses it leaves alone", () => {
  it("puts the new line in itself where the browser can't insert text, and tells the field", () => {
    const k = keyDown(
      { ctrlKey: true },
      vi.fn(() => false),
    );
    onReturn(false)(k.e);
    expect(k.field.value).toBe("a\nb");
    expect(k.field.dispatchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: "input", bubbles: true }));
    expect(k.requestSubmit).not.toHaveBeenCalled();
  });

  it("does nothing on Shift+Return, while composing, or on a touch device", () => {
    for (const [over, touch] of [
      [{ shiftKey: true }, false],
      [{ isComposing: true }, false],
      [{}, true],
    ] as const) {
      const k = keyDown(over);
      onReturn(touch)(k.e);
      expect(k.preventDefault).not.toHaveBeenCalled();
      expect(k.requestSubmit).not.toHaveBeenCalled();
      expect(k.execCommand).not.toHaveBeenCalled();
    }
  });
});

describe("the composer field's key props", () => {
  it("announce Return where there is a hardware keyboard, and nothing on a touch device", () => {
    expect(returnKeyProps(false)["aria-keyshortcuts"]).toBe("Enter");
    expect(returnKeyProps(true)["aria-keyshortcuts"]).toBeUndefined();
  });

  it("send on Return only where there is a hardware keyboard", () => {
    const k = keyDown({});
    returnKeyProps(true).onKeyDown(k.e);
    expect(k.requestSubmit).not.toHaveBeenCalled();
    returnKeyProps(false).onKeyDown(k.e);
    expect(k.requestSubmit).toHaveBeenCalled();
  });
});
