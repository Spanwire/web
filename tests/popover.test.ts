// Every popover's first focus (#63): when the panel opens, the focus goes to the panel itself and
// not to its first control — on a phone a focused <select> opens its picker over the panel at once.
import { describe, expect, it, vi } from "vitest";
import { focusPanelOnOpen } from "@/components/ui/popover";

/** The event Radix dispatches on the panel when it opens, with the panel that received it. */
function opened(panel: { focus: ReturnType<typeof vi.fn> } | null) {
  const event = { preventDefault: vi.fn(), currentTarget: panel } as unknown as Event;
  return { event, focus: panel?.focus };
}

describe("the popover's first focus", () => {
  it("stops Radix focusing the first control and puts the focus on the panel itself", () => {
    const { event, focus } = opened({ focus: vi.fn() });
    focusPanelOnOpen(event);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(focus).toHaveBeenCalledOnce();
  });

  it("still stops Radix when there is no panel to focus", () => {
    const { event } = opened(null);
    focusPanelOnOpen(event);
    expect(event.preventDefault).toHaveBeenCalledOnce();
  });
});
