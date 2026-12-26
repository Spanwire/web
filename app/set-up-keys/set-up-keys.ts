// The Set-up keys page's hook (#77, Spanwire #483): the person's set-up keys and their organizations', the organizations they may make one
// for, and what the page does: make a key (shown once) and revoke one. The list reads again after every change (hub:changed).
import { useEffect, useState } from "react";
import { call, CHANGED, pick } from "@/client/hub";
import type { ListSetUpKeysOk } from "@/client/hub-types";
import { done, given } from "@/app/sessions/run-as";

/** One set-up key as the list shows it. */
export type SetUpKey = ListSetUpKeysOk["keys"][number];
/** An organization the person is an admin of, so may make a key for. */
export type Org = { id: string; name: string };
/** What the page shows. */
export type SetUpKeysRead = { keys: SetUpKey[]; orgs: Org[] };
/** A key just made: its name and the key itself, which the hub gives only this once. */
export type MadeKey = { name: string; key: string };

/** The keys and the organizations a key can be made for. */
export async function readSetUpKeys(): Promise<SetUpKeysRead> {
  const [keys, orgs] = await Promise.all([call("listSetUpKeys"), call("listOrganizations")]);
  return {
    keys: pick(keys, v => v.keys, []),
    orgs: pick(orgs, v => v.organizations.filter(o => o.role === "admin").map(o => ({ id: o.id, name: o.name })), []),
  };
}

/** The page's read: undefined while reading; read again after every change. */
export function useSetUpKeys(): SetUpKeysRead | undefined {
  const [read, setRead] = useState<SetUpKeysRead | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const again = () => void readSetUpKeys().then(r => live && setRead(r));
    again();
    window.addEventListener(CHANGED, again);
    return () => {
      live = false;
      window.removeEventListener(CHANGED, again);
    };
  }, []);
  return read;
}

/** Makes a set-up key; the hub checks the name, the days (1-90) and the number of stations (1-1000). */
export async function makeKey(input: { name: string; orgId?: string; expiresInDays?: number; maxStations?: number }) {
  return done(call("createSetUpKey", { body: { ...given(input), name: input.name } }), (r): MadeKey => ({ name: r.setUpKey.name, key: r.key }));
}

/** Makes the key the dialog's form describes. */
export const makeKeyOf = (f: FormData) =>
  makeKey({
    name: String(f.get("name") ?? ""),
    orgId: String(f.get("orgId") ?? ""),
    expiresInDays: Number(f.get("days")),
    maxStations: Number(f.get("maxStations")),
  });

/** Revokes a set-up key: it adds no more stations; those it added stay connected. */
export async function revokeKey(id: string) {
  return done(call("revokeSetUpKey", { params: { setUpKey: id } }));
}

/** The command that adds a machine as a station with the key, against the hub at `origin` (this page's). */
export const setUpCommand = (key: string, origin: string) => `STATION_SET_UP_KEY=${key} station install --url ${origin}`;
