// Keeping the person's groups (#461): Save as group sends what loads here, Rename keeps a group's lists, Change to the current ticks keeps
// what this station doesn't offer, and each asks in place: a name, or whether to delete, Keep first. The ⋯ menu sits beside the group.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { namesAny, renameGroup, saveAsGroup, savedLists, updateGroup, type ConnectorGroup, type GroupActions } from "@/app/sessions/groups";
import { allTicked, noneTicked, ticked, type Offer } from "@/app/sessions/selection";
import { copyFor } from "@/components/copy";

const { Asked, editKey, GroupMenu, GroupTools, nameKeys } = await import("@/app/sessions/GroupTools");
const { keepsEscape } = await import("@/app/sessions/SessionDialogs");
const { GroupRow } = await import("@/app/sessions/GroupRow");

const EN = copyFor("en").sessions;
const OFFER: Offer = {
  connectors: [
    { name: "Gmail", source: "claude.ai" },
    { name: "Calendar", source: "claude.ai" },
  ],
  plugins: [],
};
const BUSINESS: ConnectorGroup = { id: "g1", name: "Business", connectors: ["Gmail", "Notion"], plugins: ["crm@tools"], updatedAt: "2026-12-25T10:00:00Z" };

const HOME: ConnectorGroup = { id: "g2", name: "Home", connectors: ["Calendar"], plugins: [] };

/** Actions that record what they were asked to save or delete. */
function recording() {
  const saved: unknown[] = [];
  const removed: string[] = [];
  const actions: GroupActions = {
    save: vi.fn(async g => {
      saved.push(g);
      return { ok: true as const, value: { ...BUSINESS, ...g, id: g.id ?? "new" } };
    }),
    remove: vi.fn(async id => {
      removed.push(id);
      return { ok: true as const, value: null };
    }),
  };
  return { actions, saved, removed };
}

describe("keeping a group", () => {
  it("saves the current ticks as a new group, without an id", async () => {
    const r = recording();
    await saveAsGroup(r.actions, OFFER, ticked(noneTicked(), "connectors", "Gmail", true), "Mail");
    expect(r.saved).toEqual([{ name: "Mail", connectors: ["Gmail"], plugins: [] }]);
  });

  it("renames a group by its id, its lists as they are", async () => {
    const r = recording();
    await renameGroup(r.actions, BUSINESS, "Office");
    expect(r.saved).toEqual([{ id: "g1", name: "Office", connectors: ["Gmail", "Notion"], plugins: ["crm@tools"] }]);
  });

  it("changes a group to the current ticks, keeping what this station doesn't offer", async () => {
    const r = recording();
    await updateGroup(r.actions, OFFER, allTicked(OFFER), BUSINESS);
    expect(r.saved).toEqual([{ id: "g1", name: "Business", connectors: ["Gmail", "Calendar", "Notion"], plugins: ["crm@tools"] }]);
  });
});

describe("what is asked in place", () => {
  const asked = (editing: Parameters<typeof Asked>[0]["editing"]) =>
    renderToStaticMarkup(createElement(Asked, { editing, offer: OFFER, ticks: allTicked(OFFER), actions: recording().actions, setEditing: () => {}, t: EN }));

  it("is a name for a new group, empty, or for a group renamed, its name", () => {
    expect(asked({ kind: "new" })).toContain("Name of the group");
    expect(asked({ kind: "new" })).toContain('value=""');
    expect(asked({ kind: "rename", group: BUSINESS })).toContain('value="Business"');
  });

  it("is whether to delete a group, Keep first, saying sessions keep what they loaded", () => {
    const out = asked({ kind: "delete", group: BUSINESS });
    expect(out).toContain("Delete the group Business? Sessions keep what they loaded.");
    expect(out.indexOf("Keep it")).toBeLessThan(out.indexOf(">Delete<"));
  });

  it("is nothing while nothing is asked", () => {
    expect(asked(null)).toBe("");
  });
});

describe("the tools of the row", () => {
  const kept = { offer: OFFER, ticks: allTicked(OFFER), actions: recording().actions, t: EN };

  it("offer Save as group under the row, with what it asks in place", () => {
    const out = renderToStaticMarkup(createElement(GroupTools, { ...kept, editing: { kind: "new" }, setEditing: () => {} }));
    expect(out).toContain("Save as group");
    expect(out).toContain("Name of the group");
  });

  it("put the ⋯ menu of the group last picked right beside its button", () => {
    const menu = (g: ConnectorGroup) => g.id === "g1" && createElement(GroupMenu, { ...kept, group: g, setEditing: () => {} });
    const out = renderToStaticMarkup(createElement(GroupRow, { ...kept, setTicks: () => {}, groups: [BUSINESS, HOME], menu }));
    expect(out).toContain('aria-label="Business: more"');
    expect(out).not.toContain("Home: more");
    expect(out.indexOf(">Business<")).toBeLessThan(out.indexOf("Business: more"));
    expect(out.indexOf("Business: more")).toBeLessThan(out.indexOf(">Home<"));
  });
});

describe("what review asked of the tools (#461)", () => {
  it("save the group on Enter, never letting the form around start a session, and give up naming on Escape", () => {
    const save = vi.fn();
    const cancel = vi.fn();
    const enter = { key: "Enter", preventDefault: vi.fn() };
    nameKeys(save, cancel)(enter);
    nameKeys(save, cancel)({ key: "Escape", preventDefault: vi.fn() });
    nameKeys(save, cancel)({ key: "a", preventDefault: vi.fn() });
    expect(enter.preventDefault).toHaveBeenCalled();
    expect(save).toHaveBeenCalledTimes(1);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("keep the dialog open on an Escape inside a part that handles it", () => {
    const inside = { closest: () => ({}) };
    const event = (target: unknown) => ({ target, preventDefault: vi.fn() }) as unknown as KeyboardEvent;
    vi.stubGlobal("Element", Object);
    const e = event(Object.assign(Object.create(Object.prototype), inside));
    keepsEscape(e);
    expect(e.preventDefault).toHaveBeenCalled();
    const outside = event(Object.assign(Object.create(Object.prototype), { closest: () => null }));
    keepsEscape(outside);
    expect(outside.preventDefault).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("what review asked of the forms (#461)", () => {
  const kept = { offer: OFFER, actions: recording().actions, t: EN, setEditing: () => {} };

  it("take names of at most 60 characters, as the hub does", () => {
    const out = renderToStaticMarkup(createElement(Asked, { ...kept, ticks: allTicked(OFFER), editing: { kind: "new" } }));
    expect(out).toMatch(/maxlength="60"/i);
  });

  it("can't save nothing: Save as group is off with nothing ticked", () => {
    const tools = (ticks: ReturnType<typeof noneTicked>) =>
      renderToStaticMarkup(createElement(GroupTools, { ...kept, ticks, editing: null })).match(/<button[^>]*>[^]*?Save as group/)![0];
    expect(tools(noneTicked())).toContain('disabled=""');
    expect(tools(allTicked(OFFER))).not.toContain('disabled=""');
  });

  it("know whether lists name anything, a group's names this station lacks included", () => {
    expect(namesAny(savedLists(OFFER, noneTicked()))).toBe(false);
    expect(namesAny(savedLists(OFFER, noneTicked(), BUSINESS))).toBe(true);
  });

  it("start afresh when another group is asked about", () => {
    expect(editKey({ kind: "rename", group: BUSINESS })).not.toBe(editKey({ kind: "rename", group: HOME }));
    expect(editKey({ kind: "new" })).toBe("new:");
    expect(editKey(null)).toBe("none");
  });
});
