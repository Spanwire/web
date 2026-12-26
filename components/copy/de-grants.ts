import type { Copy } from "./en";

/** The German copy of what an agent may do for its person, and what it did (Spanwire #289). */
export const DE_AGENT_GRANTS: Copy["agentGrants"] = {
  title: "Was dieser Agent für dich tun darf",
  intro: "Alles ist aus, bis du es einschaltest. Nur du kannst das ändern, und Ausschalten wirkt sofort.",
  start: { label: "Sitzungen starten", hint: "Der Agent kann auf deinen Rechnern neue Sitzungen starten, ohne dich zu fragen." },
  read: { label: "Sitzungen lesen und ihnen schreiben", hint: "Der Agent kann alles in einer Sitzung lesen und ihr neue Arbeit geben." },
  answer: {
    label: "Fragen von Sitzungen beantworten",
    hint: "Wenn eine Sitzung um Erlaubnis fragt, kann der Agent an deiner Stelle Ja sagen und gibt damit Befehle frei, die auf deinen Rechnern laufen.",
  },
  stop: {
    label: "Sitzungen stoppen, neu laden und archivieren",
    hint: "Der Agent kann eine Sitzung stoppen, auch mitten in der Arbeit, sie neu laden oder ins Archiv legen.",
  },
  reach: "Welche Sitzungen:",
  own: "Nur die eigenen des Agenten",
  all: "Alle deine Sitzungen",
  ownMeans: "Eigene Sitzungen des Agenten sind die, die er gestartet hat, und die, die an einer von ihm gestellten Aufgabe arbeiten.",
  saved: "Gespeichert.",
  logTitle: "Was er für dich getan hat",
  logIntro: "Alles, was der Agent mit diesen Rechten getan oder versucht hat, das Neueste zuerst.",
  logNone: "Noch nichts.",
  onStation: "auf {station}",
  tools: {
    start_session: "Sitzung starten",
    read_session: "Sitzung lesen",
    prompt_session: "Einer Sitzung schreiben",
    get_session_state: "Stand einer Sitzung ansehen",
    answer_session: "Frage einer Sitzung beantworten",
    stop_session: "Sitzung stoppen",
    reload_session: "Sitzung neu laden",
    archive_session: "Sitzung archivieren",
  },
  outcome_done: "Erledigt",
  outcome_refused: "Abgelehnt",
  outcome_pending: "Nicht abgeschlossen",
  refusedWith: "Spanwire hat dem Agenten gesagt: {detail}",
  answeredWith: "Seine Antwort: {detail}",
};
