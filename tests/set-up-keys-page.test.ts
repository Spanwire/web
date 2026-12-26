// The Set-up keys page as a whole (#77): what it reads, the page before the list is there, and its two dialogs, open and closed. The shell
// and the dialog's frame are stand-ins: the one needs the router, the other draws outside the page.
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DisplaySettings } from "next-app-kit-ui";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeKeyOf, readSetUpKeys, type SetUpKey } from "@/app/set-up-keys/set-up-keys";
import { copyFor } from "@/components/copy";
import { hub } from "./fake-hub";

vi.mock("@/components/shell/Shell", () => ({ AppShell: (p: { children: ReactNode }) => p.children }));
vi.mock("@/components/shell/PageHeader", () => ({ PageHeader: (p: { title: string; actions: ReactNode }) => [p.title, p.actions] }));
vi.mock("@/components/ui/dialog", () => ({
  Dialog: (p: { children: ReactNode }) => p.children,
  DialogContent: (p: { children: ReactNode }) => p.children,
  DialogTitle: (p: { children: ReactNode }) => p.children,
}));

const { SetUpKeysView } = await import("@/app/set-up-keys/SetUpKeysView");
const { NewSetUpKey } = await import("@/app/set-up-keys/NewSetUpKey");
const { RevokeSetUpKey } = await import("@/app/set-up-keys/RevokeSetUpKey");

const EN = copyFor("en").setUpKeys;
const KEY = { id: "k1", name: "lab", state: "active", stations: [{ id: "st-1", name: "build-1", addedAt: "2026-12-02T10:00:00.000Z" }] } as SetUpKey;
const noop = () => {};

const render = (element: ReturnType<typeof createElement>) =>
  renderToStaticMarkup(createElement(DisplaySettings, { lang: "en", display: { timeZone: "UTC", theme: "light" } } as never, element));

afterEach(() => vi.unstubAllGlobals());

describe("the Set-up keys page (#77)", () => {
  it("reads the keys, and as owners only the organizations the person is an admin of", async () => {
    const organizations = [
      { id: "o1", name: "Studio", role: "admin" },
      { id: "o2", name: "Club", role: "member" },
    ];
    hub([200, { keys: [KEY] }], [200, { organizations }]);
    expect(await readSetUpKeys()).toEqual({ keys: [KEY], orgs: [{ id: "o1", name: "Studio" }] });
  });

  it("says what set-up keys are and offers a new one, but no empty list while it still reads", () => {
    vi.stubGlobal("window", { location: { origin: "https://spanwire.example" } });
    const out = render(createElement(SetUpKeysView, { lang: "en" }));
    expect(out).toContain(EN.intro);
    expect(out).toContain(EN.newKey);
    expect(out).not.toContain(EN.empty);
    expect(out).not.toContain(EN.newTitle);
  });

  it("makes the key its form describes", async () => {
    const asked = hub([201, { setUpKey: KEY, key: "swset_x" }]);
    const form = new FormData();
    Object.entries({ name: "lab", orgId: "o1", days: "7", maxStations: "3" }).forEach(([k, v]) => form.set(k, v));
    expect(await makeKeyOf(form)).toEqual({ ok: true, value: { name: "lab", key: "swset_x" } });
    expect(asked).toEqual([["POST", "/api/v1/set-up-keys", { name: "lab", orgId: "o1", expiresInDays: 7, maxStations: 3 }]]);
  });

  it("opens the dialog of a new key with its form", () => {
    const dialog = (open: boolean) => render(createElement(NewSetUpKey, { open, onClose: noop, orgs: [], origin: "https://spanwire.example", t: EN }));
    expect(dialog(true)).toContain(EN.newTitle);
    expect(dialog(true)).toContain('name="maxStations"');
    expect(dialog(false)).toBe("");
  });

  it("asks before revoking, naming the key and its stations", () => {
    const out = render(createElement(RevokeSetUpKey, { revoking: KEY, onClose: noop, t: EN }));
    expect(out).toContain("Revoke “lab”?");
    expect(out).toContain("build-1");
    expect(out).toContain(EN.revokeConfirm);
    expect(render(createElement(RevokeSetUpKey, { revoking: null, onClose: noop, t: EN }))).toBe("");
  });
});
