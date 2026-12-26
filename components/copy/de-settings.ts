import type { Copy } from "./en";
import type { EN_SETTINGS } from "./en-settings";

/** The German copy of a station's settings dialog (#222, #301): its Session settings and its Station settings. */
export const DE_SETTINGS: Pick<Copy["sessions"], keyof typeof EN_SETTINGS> = {
  settingsTitle: "Einstellungen von {name}",
  folderOutside: "{folder} liegt in keinem erlaubten Ordner: Die Station würde ihn ablehnen.",
  folderAllowed: "Erlaubt: {folders} und jeder Ordner darin.",
  folderPlaceholderNone: "Der Standardordner der Station",
  newInstallCommand: "Neuer Installationsbefehl …",
  runsWith: "Bis sie neu installiert ist, läuft sie mit {folder} als Standardordner.",
  stationSettingsSave: "Stationseinstellungen speichern",
  stationSettingsReinstall: "Der Ordner und die Befehle gelten, nachdem die Station mit einem neuen Installationsbefehl neu installiert wurde.",
  stationSettingsBody:
    "Wie die Station auf ihrer Maschine eingerichtet ist. Nur Spanwire verwendet den Namen, er ändert sich sofort; auf dem Server ändert sich nichts, und ihre Sitzungen laufen weiter.",
  stationSettings: "Stationseinstellungen",
  machine: "Maschine",
  machineHint: "Stationen mit derselben Maschine stehen zusammen.",
  defaultOutside: "Der Standardordner {folder} liegt in keinem erlaubten Ordner, deshalb wird eine Sitzung ohne Ordner abgelehnt.",
  sessionSettingsSave: "Sitzungseinstellungen speichern",
  sessionSettingsPresence: "{name} behält ihre Sitzungen auf ihrer Maschine, deshalb werden deren Einstellungen dort geändert.",
  sessionSettingsOffline: "{name} ist offline: Ihre Sitzungseinstellungen lassen sich ändern, während sie online ist.",
  sessionSettingsBody:
    "Wie Sitzungen auf dieser Station laufen. Sie gelten, sobald du sie speicherst; was die Maschine in ihrer eigenen Konfiguration ausgeschaltet hat, bleibt hier aus.",
  sessionSettings: "Sitzungseinstellungen",
  slashCommandsLabel: "Slash-Befehle (/plugin, /mcp …) an ihre Sitzungen senden",
  bypassLabel: "bypassPermissions erlauben (Sitzungen handeln, ohne zu fragen)",
  offOnMachine: "Auf der Maschine ausgeschaltet.",
  defaultModeLabel: "Modus, in dem neue Sitzungen starten",
  rootsLabel: "Erlaubte Ordner, einer pro Zeile",
  rootsHint: "Sitzungen dürfen in diesen Ordnern und in jedem Ordner darin starten. Jeder muss unter {roots} liegen.",
  stopIdleLabel: "Gesteuerte Sitzung nach so vielen untätigen Minuten beenden",
  stopIdleHint:
    "0 beendet keine. Eine beendete Sitzung behält ihr Gespräch und läuft mit deinem nächsten Prompt hier weiter; in der Claude-App ist sie bis dahin weg.",
  workingCopiesLabel: "Arbeitskopien",
  workingCopiesKeep: "Arbeitskopien behalten; nach 14 Tagen ohne Nutzung wird entfernt, was neu gebaut werden kann",
  workingCopiesClean:
    "Die Arbeitskopien einer Sitzung entfernen, sobald sie fertig ist (archiviert oder ihre Aufgabe erledigt oder abgebrochen), wenn alles darin gepusht ist",
  workingCopiesOff: "Das Aufräumen der Arbeitskopien ist auf der Maschine ausgeschaltet.",
  workingCopiesKeepOnly: "Die eigene Konfiguration der Maschine erlaubt nur, Arbeitskopien zu behalten.",
  settingsSaved: "{name} hat die Einstellungen übernommen.",
};
