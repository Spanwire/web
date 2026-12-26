// The Set-up keys page (#77, Spanwire #483): the keys with which machines add their own stations, each with its state, when it ends, how
// many stations of how many it added, who made it and those stations; New key makes one, Revoke stops an active one.
import { useState } from "react";
import { useDates } from "next-app-kit-ui";
import type { Language } from "@/client/language";
import { copyFor, type Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon, NAV_ICONS } from "@/components/icons";
import Link from "@/components/Link";
import { AppShell } from "@/components/shell/Shell";
import { PageHeader } from "@/components/shell/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CARD } from "../sessions/session-text";
import { NewSetUpKey } from "./NewSetUpKey";
import { RevokeSetUpKey } from "./RevokeSetUpKey";
import { useSetUpKeys, type SetUpKey } from "./set-up-keys";

/** The page's words. */
export type SetUpKeysCopy = Copy["setUpKeys"];

/** Each state's colour; its word is always beside it. */
const TONE = { active: "success", expired: "neutral", revoked: "destructive", used_up: "neutral", maker_left: "warning" } as const;

/** A key's state as a badge, with why a key whose maker left adds no more stations. */
export function StateBadge({ state, t }: { state: SetUpKey["state"]; t: SetUpKeysCopy }) {
  return (
    <Badge variant={TONE[state]} dot title={state === "maker_left" ? t.makerLeft : undefined}>
      {t.states[state]}
    </Badge>
  );
}

/** The stations a key added that still exist, each a link to its page. */
function KeyStations({ k, t }: { k: SetUpKey; t: SetUpKeysCopy }) {
  if (k.stations.length === 0) {
    return <span className="text-muted-foreground">{t.noStations}</span>;
  }
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1">
      {k.stations.map(s => (
        <li key={s.id}>
          <Link href={`/sessions/${encodeURIComponent(s.id)}`} className="hover:underline">
            {s.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}

type ListProps = { keys: SetUpKey[]; t: SetUpKeysCopy; onRevoke: (k: SetUpKey) => void };

/** One key's row; Revoke only while it is active. */
function KeyRow({ k, t, onRevoke }: { k: SetUpKey; t: SetUpKeysCopy; onRevoke: (k: SetUpKey) => void }) {
  const date = useDates("short");
  return (
    <TableRow>
      <TableCell className="font-medium">{k.name}</TableCell>
      <TableCell>{k.owner.name}</TableCell>
      <TableCell>
        <StateBadge state={k.state} t={t} />
      </TableCell>
      <TableCell className="font-mono text-data">{date(k.expiresAt)}</TableCell>
      <TableCell className="font-mono text-data">{fill(t.count, { n: k.added, max: k.maxStations })}</TableCell>
      <TableCell>{k.madeBy ?? t.madeByGone}</TableCell>
      <TableCell>
        <KeyStations k={k} t={t} />
      </TableCell>
      <TableCell className="text-right">
        {k.state === "active" && (
          <Button type="button" variant="destructive" size="sm" aria-label={fill(t.revokeLabel, { name: k.name })} onClick={() => onRevoke(k)}>
            <Icon icon={ACTION_ICONS.revoke} />
            {t.revoke}
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}

/** The keys, newest first as the hub gives them, or what a key is for while there is none. */
export function KeysList({ keys, t, onRevoke }: ListProps) {
  if (keys.length === 0) {
    return <p className={`${CARD} max-w-3xl p-6 text-sm text-muted-foreground`}>{t.empty}</p>;
  }
  return (
    <div className={CARD}>
      <Table>
        <TableHeader>
          <TableRow>
            {[t.colName, t.colOwner, t.colState, t.colEnds, t.colCount, t.colMadeBy, t.colAdded].map(h => (
              <TableHead key={h}>{h}</TableHead>
            ))}
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {keys.map(k => (
            <KeyRow key={k.id} k={k} t={t} onRevoke={onRevoke} />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** The Set-up keys page, reached from Stations. */
export function SetUpKeysView({ lang }: { lang: Language }) {
  const t = copyFor(lang).setUpKeys;
  const read = useSetUpKeys();
  const [making, setMaking] = useState(false);
  const [revoking, setRevoking] = useState<SetUpKey | null>(null);
  const action = (
    <Button type="button" size="sm" onClick={() => setMaking(true)}>
      <Icon icon={ACTION_ICONS.add} />
      {t.newKey}
    </Button>
  );
  return (
    <AppShell lang={lang} place={{ nav: "stations", here: t.title }}>
      <main className="h-full overflow-auto">
        <PageHeader title={t.title} icon={NAV_ICONS.stations} actions={action} />
        <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4 px-5 py-4 max-nav:px-3">
          <p className="max-w-3xl text-sm text-muted-foreground">{t.intro}</p>
          {read && <KeysList keys={read.keys} t={t} onRevoke={setRevoking} />}
        </div>
        <NewSetUpKey open={making} onClose={() => setMaking(false)} orgs={read?.orgs ?? []} origin={window.location.origin} t={t} />
        <RevokeSetUpKey revoking={revoking} onClose={() => setRevoking(null)} t={t} />
      </main>
    </AppShell>
  );
}
