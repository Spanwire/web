// Die deutschen Texte der Seite Einrichtungsschlüssel (#77) und ihr Link auf der Seite Stationen.
import type { EN_SESSIONS_SET_UP_KEYS, EN_SET_UP_KEYS } from "./en-set-up-keys";

/** Die deutschen Texte der Seite Einrichtungsschlüssel. */
export const DE_SET_UP_KEYS: typeof EN_SET_UP_KEYS = {
  title: "Einrichtungsschlüssel",
  intro:
    "Mit einem Einrichtungsschlüssel fügen sich Rechner selbst als Stationen hinzu, ohne dass jemand an dieser Seite sitzt: Jeder Rechner, der den Installationsbefehl mit dem Schlüssel ausführt, wird zu einer eigenen Station, bis der Schlüssel abläuft oder so viele Stationen hinzugefügt hat, wie er darf.",
  empty:
    "Noch keine Einrichtungsschlüssel. Erstelle einen, wenn mehrere Rechner von selbst dazukommen sollen, etwa eine Reihe Computer, die ein Skript einrichtet: Jeder Rechner, der den Schlüssel nutzt, fügt seine eigene Station hinzu.",
  newKey: "Neuer Schlüssel",
  newTitle: "Neuer Einrichtungsschlüssel",
  newIntro:
    "Jeder Rechner, der den Schlüssel nutzt, fügt seine eigene Station hinzu, bis der Schlüssel abläuft oder so viele Stationen hinzugefügt hat, wie du erlaubst.",
  name: "Name",
  nameHint: "Wofür er ist, etwa „die Laptops im Studio“.",
  owner: "Gehört",
  ownerYou: "Dir",
  days: "Gültig für",
  daysHint: "Tage, von 1 bis 90. Danach fügt der Schlüssel keine Stationen mehr hinzu; die hinzugefügten bleiben.",
  maxStations: "Darf hinzufügen",
  maxStationsHint: "Stationen insgesamt, von 1 bis 1000.",
  make: "Schlüssel erstellen",
  cancel: "Abbrechen",
  failed: "Das hat nicht geklappt:",
  madeTitle: "Der Einrichtungsschlüssel „{name}“",
  shownOnce: "Der Schlüssel, nur jetzt zu sehen",
  useIt: "So nutzt du ihn auf dem Rechner",
  useHint: "Führe das in einem Terminal auf jedem Rechner aus, der eine Station werden soll.",
  vault:
    "Wer diesen Schlüssel hat, kann Rechner als deine Stationen hinzufügen. Bewahre ihn in einem Passwortmanager oder Tresor auf und widerrufe ihn, sobald du ihn nicht mehr brauchst.",
  copy: "Kopieren",
  copyKey: "Schlüssel kopieren",
  copyCommand: "Befehl kopieren",
  copied: "Kopiert",
  close: "Schließen",
  colName: "Name",
  colOwner: "Gehört",
  colState: "Status",
  colEnds: "Läuft ab am",
  colCount: "Stationen",
  colMadeBy: "Erstellt von",
  colAdded: "Hinzugefügt",
  states: { active: "Aktiv", expired: "Abgelaufen", revoked: "Widerrufen", used_up: "Aufgebraucht", maker_left: "Ersteller weg" },
  makerLeft: "Wer ihn erstellt hat, ist weg oder kein Admin der Organisation mehr, daher fügt er keine Stationen mehr hinzu.",
  count: "{n} von {max} Stationen",
  madeByGone: "ein gelöschtes Konto",
  noStations: "Noch keine",
  revoke: "Widerrufen",
  revokeLabel: "{name} widerrufen",
  revokeTitle: "„{name}“ widerrufen?",
  revokeBody: "Der Schlüssel fügt keine Stationen mehr hinzu. Die Stationen, die er hinzugefügt hat, bleiben verbunden; widerrufe jede einzeln.",
  revokeNone: "Von den Stationen, die er hinzugefügt hat, ist keine mehr da.",
  revokeStations: "Die Stationen, die er hinzugefügt hat:",
  keep: "Behalten",
  revokeConfirm: "Schlüssel widerrufen",
  revoked: "Einrichtungsschlüssel „{name}“ widerrufen",
};

/** Der Link der Seite Stationen zu den Einrichtungsschlüsseln, neben Station hinzufügen. */
export const DE_SESSIONS_SET_UP_KEYS: typeof EN_SESSIONS_SET_UP_KEYS = { setUpKeys: "Einrichtungsschlüssel" };
