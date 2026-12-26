import type { EN_UPDATE } from "./en-update";

/** The German copy of updating a station from its page and from the table (#67). */
export const DE_UPDATE: typeof EN_UPDATE = {
  updateAvailable: "{version} verfügbar",
  updateNotice: "Diese Station läuft mit Version {current}; {latest} ist neuer.",
  updateRestart: "Nach der Aktualisierung musst du den Dienst der Station neu starten.",
  update: "Aktualisieren",
  updateNamed: "{name} aktualisieren",
  updateAll: "Alle aktualisieren ({n})",
  updateAllTurn: "Station {n} von {total}. Lass diese Seite offen: Sie fragt die nächste Station, sobald diese fertig ist.",
  updateAllDone: "Alle {total} Stationen sind jetzt aktuell.",
  updateAllPartly: "{done} von {total} Stationen sind jetzt aktuell.",
  updateRefused: "{name} wurde nicht aktualisiert. {error}",
  updating: "Wird aktualisiert…",
  updatingNamed: "{names} wird aktualisiert…",
  updatingSince: "Wird von Version {from} aktualisiert. Die Station geht kurz offline; Spanwire wartet bis {until} auf die neue Version.",
  updateFailed: "Aktualisierung fehlgeschlagen",
  updateFailedWhy: "Die Aktualisierung ist fehlgeschlagen:",
  updatedFrom: "Von Version {from} aktualisiert.",
  updateOutput: "Die letzten Zeilen der Paketverwaltung",
  updateBlocked: {
    presence:
      "Diese Station nimmt keine Aktualisierung von Spanwire an, weil sie ihre Sitzungen auf ihrem Rechner behält. Aktualisiere sie dort mit diesem Befehl:",
    running: "Diese Station wird gerade aktualisiert.",
    offline: "Diese Station ist offline. Du kannst sie von hier aktualisieren, sobald sie online ist.",
    not_reported: "Diese Station hat noch nicht gesagt, was auf ihr läuft. Versuch es gleich noch einmal.",
    too_old: "Diese Station ist zu alt, um sich selbst zu aktualisieren. Aktualisiere sie einmal auf ihrem Rechner mit diesem Befehl; danach geht es von hier.",
    cannot:
      "Diese Station kann sich nicht selbst aktualisieren: Sie wurde nicht mit Homebrew oder apt installiert, darf sie nicht ausführen, oder der Besitzer ihres Rechners hat es abgeschaltet. Aktualisiere sie auf ihrem Rechner mit diesem Befehl:",
    up_to_date: "Auf dieser Station läuft die neueste Version.",
  },
};
