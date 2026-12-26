import { notFound } from "@/client/navigation";
import type { Language } from "@/client/language";
import { nameOf } from "./name";
import { copyFor, type Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import { AppShell } from "@/components/shell/Shell";
import { MAX_TEXT } from "../../../messages/messages";
import { useDrivenPage, type DrivenRead } from "./session-page";
import { workspacesWords } from "../../workspaces-words";
import { SessionPage, type ArchivedWords } from "./SessionPage";
import { agentText } from "../../coding-agents";

/** The Sessions page's words for stopping one session, filled in with its name. */
export function stopWordsOf(ts: Copy["sessions"], name: string) {
  return {
    label: ts.stop,
    title: fill(ts.stopTitle, { name }),
    kept: ts.stopKept,
    keep: ts.keepRunning,
    confirm: fill(ts.stopConfirm, { name }),
    done: fill(ts.stopped, { name }),
  };
}

/** The words of an archived session's banner (#337), filled in with its name. */
export function archivedWordsOf(ts: Copy["sessions"], name: string): ArchivedWords {
  return { banner: ts.archivedBanner, resume: ts.resumeSession, resumed: fill(ts.resumed, { name }) };
}

/** What the tab says under its title: the station, the agent running it with its model (#443), and the agent it works as with its workspaces. */
function introOf(read: DrivenRead, t: Copy): string {
  const at = read.state.session;
  const where = read.places.length ? fill(t.sessions.inWorkspaces, { workspaces: read.places.map(p => p.name).join(", ") }) : t.sessions.noWorkspace;
  const agent = read.agent ? `${fill(t.session.agentPart, { agent: read.agent })} · ${where}` : "";
  return fill(t.session.intro, { station: `${at.station} · ${agentText(at.codingAgent, at.model, t.session)}`, agent });
}

/** The tab while the session is read: the shell, nothing in it yet. */
function Reading({ lang, t }: { lang: Language; t: Copy }) {
  return (
    <AppShell lang={lang} place={{ nav: "stations", here: t.nav.stations }}>
      {null}
    </AppShell>
  );
}

/** A driven session's tab (#222, #239): the conversation with it, live, what it waits on, and the prompt; for whoever directs its station. */
export function DrivenSessionView({ lang, station, session }: { lang: Language; station: string; session: string }) {
  const t = copyFor(lang);
  const read = useDrivenPage(station, session);
  if (read === null) {
    notFound();
  }
  if (!read) {
    return <Reading lang={lang} t={t} />;
  }
  const at = read.state.session;
  const name = nameOf(at);
  return (
    <AppShell lang={lang} place={{ nav: "stations", here: name, stationId: at.stationId, sessionId: at.sessionId }}>
      <main className="relative h-full overflow-hidden pb-(--safe-bottom)">
        <SessionPage
          initial={read.state}
          title={fill(t.session.title, { name })}
          intro={introOf(read, t)}
          task={read.task}
          startedBy={read.startedBy}
          t={t.session}
          maxText={MAX_TEXT}
          stopWords={stopWordsOf(t.sessions, name)}
          workspaces={{ agent: read.agent, places: read.places, choices: read.choices, w: workspacesWords(t.sessions) }}
          archived={read.archived ? archivedWordsOf(t.sessions, name) : undefined}
          reload={read.offer && { offer: read.offer, w: t.sessions }}
          codingAgent={read.codingAgent}
        />
      </main>
    </AppShell>
  );
}
