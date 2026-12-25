// The person's connector groups from the hub (#461): read once where the ticks show, kept here after each save or delete, sorted by name
// like the hub sorts them. A hub without groups (404) or one that doesn't answer gives no groups and no way to keep one.
import { useEffect, useState } from "react";
import { call } from "@/client/hub";
import type { ConnectorGroup, GroupActions } from "./groups";
import { done } from "./run-as";

/** The person's groups; null when the hub has none to give (no groups there, or no answer). */
export const readGroups = (): Promise<ConnectorGroup[] | null> => call("listConnectorGroups").then(r => (r.ok ? r.value.groups : null));

/** A group saved: new without an id, changed with one (its name and both lists, as the page always sends them). */
export function saveGroup(group: { id?: string; name: string; connectors: string[]; plugins: string[] }) {
  const { id, ...body } = group;
  return id ? done(call("changeConnectorGroup", { params: { group: id }, body })) : done(call("createConnectorGroup", { body }));
}

/** A group deleted by its id. */
export const deleteGroup = (id: string) => done(call("deleteConnectorGroup", { params: { group: id } }));

/** By name, ignoring case, like the hub's list. */
const byName = (a: ConnectorGroup, b: ConnectorGroup) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

/** The list with a saved group in it: in place of the one with its id, else added. */
export const withSaved = (groups: ConnectorGroup[], saved: ConnectorGroup) => [...groups.filter(g => g.id !== saved.id), saved].sort(byName);

/** The list without a deleted group. */
export const withoutId = (groups: ConnectorGroup[], id: string) => groups.filter(g => g.id !== id);

/** Save and delete at the hub, then the list as it is after them; a refusal leaves the list as it was. */
export function groupActions(groups: ConnectorGroup[], setGroups: (g: ConnectorGroup[]) => void): GroupActions {
  return {
    save: async group => {
      const r = await saveGroup(group);
      if (r.ok) {
        setGroups(withSaved(groups, r.value));
      }
      return r;
    },
    remove: async id => {
      const r = await deleteGroup(id);
      if (r.ok) {
        setGroups(withoutId(groups, id));
      }
      return r;
    },
  };
}

/** The groups and the actions that keep them; no actions while the hub hasn't answered with groups, so the row and "Save" stay hidden. */
export function useConnectorGroups(): { groups: ConnectorGroup[]; actions?: GroupActions } {
  const [groups, setGroups] = useState<ConnectorGroup[] | null>(null);
  useEffect(() => {
    let live = true;
    readGroups().then(g => live && setGroups(g));
    return () => {
      live = false;
    };
  }, []);
  if (!groups) {
    return { groups: [] };
  }
  return { groups, actions: groupActions(groups, setGroups) };
}
