// Keeping the person's groups (#461): Save as group sends what loads here, Rename keeps a group's lists, Change to the current ticks keeps
// what this station doesn't offer, and each asks in place: a name, or whether to delete, Keep first.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { renameGroup, saveAsGroup, updateGroup, type ConnectorGroup, type GroupActions } from "@/app/sessions/groups";
import { allTicked, noneTicked, ticked, type Offer } from "@/app/sessions/selection";
import { copyFor } from "@/components/copy";

const { Asked, GroupTools } = await import("@/app/sessions/GroupTools");

const EN = copyFor("en").sessions;
const OFFER: Offer = {
  connectors: [
    { name: "Gmail", source: "claude.ai" },
    { name: "Calendar", source: "claude.ai" },
  ],
  plugins: [],
};
const BUSINESS: ConnectorGroup = { id: "g1", name: "Business", connectors: ["Gmail", "Notion"], plugins: ["crm@tools"], updatedAt: "2026-12-25T10:00:00Z" };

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

describe("the tools beside the row", () => {
  const tools = (chosen: ConnectorGroup | null) =>
    renderToStaticMarkup(createElement(GroupTools, { offer: OFFER, ticks: allTicked(OFFER), chosen, actions: recording().actions, t: EN }));

  it("offer Save as group, and a menu for the group last picked", () => {
    expect(tools(null)).toContain("Save as group");
    expect(tools(null)).not.toContain("Business: more");
    expect(tools(BUSINESS)).toContain('aria-label="Business: more"');
  });
});
