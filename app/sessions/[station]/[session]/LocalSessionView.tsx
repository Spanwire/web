import type { Language } from "@/client/language";
import { notFound } from "@/client/navigation";
import { copyFor } from "@/components/copy";
import { fill } from "@/components/fill";
import { AppShell } from "@/components/shell/Shell";
import { MAX_TEXT } from "../../../messages/messages";
import { workspacesWords } from "../../workspaces-words";
import { stopWordsOf } from "./DrivenSessionView";
import { useLocalPage } from "./local-page";
import { nameOf } from "./name";
import { SessionPage } from "./SessionPage";
import { reachableText } from "../../local-start";

/**
 * A session of one of this machine's stations in Spanwire's app (#320, ADR 0065): the same page as a driven session on the hub, read and
 * steered over the station's local door. It is in no workspace of the hub's; on a presence station it may work as an agent the person named
 * (#378), which the intro says.
 */
export function LocalSessionView({ lang, station, session }: { lang: Language; station: string; session: string }) {
  const t = copyFor(lang);
  const read = useLocalPage(station, session);
  if (read === null) {
    notFound();
  }
  if (!read) {
    return (
      <AppShell lang={lang} place={{ nav: "stations", here: t.nav.stations }}>
        {null}
      </AppShell>
    );
  }
  const name = nameOf(read.initial.session);
  return (
    <AppShell lang={lang} place={{ nav: "stations", here: name }}>
      <main className="relative h-full overflow-hidden pb-(--safe-bottom)">
        <SessionPage
          key={`${station}/${session}`}
          local={read.source}
          initial={read.initial}
          title={fill(t.session.title, { name })}
          intro={fill(t.session.intro, { station, agent: reachableText(read.initial.session, t.sessions) })}
          t={t.session}
          maxText={MAX_TEXT}
          stopWords={stopWordsOf(t.sessions, name)}
          workspaces={{ agent: null, places: [], choices: [], w: workspacesWords(t.sessions) }}
        />
      </main>
    </AppShell>
  );
}
