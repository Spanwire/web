// The German words of a session's connectors and plugins (#338, #461): the ticks, All, None and the person's groups.
import type { EN_CONNECTORS } from "./en-connectors";

/** The German words of the connector ticks, part of the Stations page's copy. */
export const DE_CONNECTORS: typeof EN_CONNECTORS = {
  connectorsLegend: "Konnektoren und Plugins",
  connectorsAll: "Alle",
  connectorsNone: "Keine",
  connectorsClaude: "claude.ai-Konnektoren",
  connectorsPlugins: "Plugins",
  connectorsLocal: "Lokale Server",
  connectorsGroups: "Mit einem Tipp wählen",
  connectorsOn: "{on} von {of} an",
  connectorsNotOffered: "Nicht auf dieser Station: {names}",
  connectorsHint: "Die Sitzung lädt, was angehakt ist. Spanwires eigener Server lädt immer, ebenso die Plugins, die die Station für jede Sitzung behält.",
};
