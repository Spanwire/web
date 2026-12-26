// What the last clean-up of working copies did (#68), on the station's own page: when it ran, what it freed, the copies and build
// outputs it removed, and the copies it kept with the word for why and the station's reason as a detail. A station that reports no
// clean-up shows nothing at all.
import type { ReactNode } from "react";
import { useDates } from "next-app-kit-ui";
import type { StationView } from "@/client/types";
import { fill } from "@/components/fill";
import type { SessionsCopy } from "./copy";

type Clean = NonNullable<StationView["cleanUp"]>;

/** A path by its last two parts; the whole path waits in the title. */
function pathWhere(path: string): string {
  const parts = path.split("/").filter(Boolean);
  return parts.length > 2 ? parts.slice(-2).join("/") : path;
}

/** A number of bytes in plain words, like "12.4 MB". */
function bytes(n: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (n >= 1000 && i < units.length - 1) {
    n /= 1000;
    i += 1;
  }
  const shown = i === 0 ? String(n) : n.toFixed(1).replace(/\.0$/, "");
  return `${shown} ${units[i]}`;
}

/** A list that is closed at first, since a station may keep dozens of copies; its heading says how many. */
function Folded({ title, n, children }: { title: string; n: number; children: ReactNode }) {
  return (
    <details>
      <summary className="cursor-pointer text-muted-foreground">{fill(title, { n })}</summary>
      <div className="grid gap-1 pt-1">{children}</div>
    </details>
  );
}

/** The last clean-up's own line and what it removed; that none ran yet where it hasn't. */
function LastRun({ c, when, t }: { c: Clean; when: string; t: SessionsCopy }) {
  const { last } = c;
  if (!last) {
    return <span>{t.cleanUpNothingYet}</span>;
  }
  return (
    <div className="grid gap-1">
      <span>{fill(t.cleanUpRan, { when, freed: bytes(last.freedBytes) })}</span>
      {last.removed.length > 0 && (
        <Folded title={t.cleanUpRemoved} n={last.removed.length}>
          {last.removed.map(r => (
            <span key={r.path} title={r.path}>
              {t.cleanUpWhat[r.what]}
              {" · "}
              {pathWhere(r.path)}
              {" · "}
              {bytes(r.bytes)}
            </span>
          ))}
        </Folded>
      )}
    </div>
  );
}

/** The copies that were to go and stayed, each with the word for why and the station's reason. */
function KeptList({ kept, t }: { kept: Clean["kept"]; t: SessionsCopy }) {
  if (!kept.length) {
    return null;
  }
  return (
    <Folded title={t.cleanUpKept} n={kept.length}>
      {kept.map(k => (
        <span key={k.path} title={k.path}>
          {pathWhere(k.path)}
          {" — "}
          {t.cleanUpWhy[k.why]}
          {" · "}
          <span className="text-muted-foreground">{k.reason}</span>
        </span>
      ))}
    </Folded>
  );
}

/** The last clean-up on a station's own page; nothing where the station reports no clean-up. */
export function CleanUp({ s, t }: { s: StationView; t: SessionsCopy }) {
  const c = s.cleanUp;
  const time = useDates("short");
  if (!c) {
    return null;
  }
  return (
    <div className="grid basis-full gap-2 border-t border-border pt-2 text-sm">
      <span className="text-muted-foreground">{t.cleanUpTitle}</span>
      <LastRun c={c} when={c.last ? time(c.last.at) : ""} t={t} />
      <KeptList kept={c.kept} t={t} />
    </div>
  );
}
