import { notFound, useSearchParams } from "@/client/navigation";
import { useState } from "react";
import type { Language } from "@/client/language";
import { copyFor } from "@/components/copy";
import { AppShell } from "@/components/shell/Shell";
import { MAX_TEXT } from "../messages/messages";
import { useSessionsPage } from "./sessions-page";
import { SessionsView } from "./SessionsView";

/**
 * Stations (the Sessions page), or one station's tab (ADR 0059) when `station` is given: the person's stations and the Claude Code sessions
 * on them, live, with Add station (`?add=station`), Start session (`?start=session`) and a station's settings at its setting for tasks
 * (`?settings=tasks`, #453) as the address asks.
 */
export function SessionsPageView({ lang, station }: { lang: Language; station?: string }) {
  const t = copyFor(lang);
  const params = useSearchParams();
  const read = useSessionsPage(station);
  const [now] = useState(() => Date.now());
  if (read === null) {
    notFound();
  }
  const one = station ? read?.initial.stations[0] : undefined;
  const place = one ? { nav: "stations" as const, here: one.name, stationId: one.id } : { nav: "stations" as const, here: t.nav.stations };
  return (
    <AppShell lang={lang} place={place}>
      <main className="h-full overflow-auto">
        {read && (
          <SessionsView
            {...read}
            now={now}
            t={t.sessions}
            maxText={MAX_TEXT}
            station={one?.id}
            add={!station && params.get("add") === "station"}
            start={(!station || !!one?.online) && params.get("start") === "session"}
            settings={!!one && params.get("settings") === "tasks"}
          />
        )}
      </main>
    </AppShell>
  );
}
