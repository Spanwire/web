/** Die deutschen Wörter dazu, was die letzte Aufräumung getan hat (#68), und der Hinweis beim Archivieren, dass die Arbeitskopien mit gehen. */
export const DE_CLEAN_UP = {
  cleanUpTitle: "Letztes Aufräumen",
  archivedCleared: "Auf Stationen, die aufräumen, gehen die Arbeitskopien ebenfalls weg.",
  cleanUpNothingYet: "Bisher ist nichts aufgeräumt worden.",
  cleanUpRan: "Die letzte Aufräumung war {when} und hat {freed} freigesetzt.",
  cleanUpRemoved: "Entfernt:",
  cleanUpKept: "Behalten:",
  cleanUpWhat: {
    copy: "Arbeitskopie",
    build_output: "Build-Output",
  },
  cleanUpWhy: {
    uncommitted: "nicht eingecheckte Änderungen oder nicht verfolgte Dateien",
    unpushed: "Commits oder Tags, die auf keinem Remote liegen",
    stash: "ein Stash",
    operation: "ein unfertiger Merge, Rebase oder dergleichen, oder ein gesperrter Worktree",
    ignored_files: "ignorierte Dateien, die kein bekannter Build-Output sind, zum Beispiel eine .env",
    submodules: "Submodule, die die Station nicht prüft",
    in_use: "seine Sitzung läuft, oder ein Programm arbeitet darin",
    shared: "eine andere Sitzung nutzt sie, oder jemand hat danach noch dort gearbeitet",
    needed: "eine andere Kopie braucht sie, zum Beispiel ein Worktree davon",
    outside: "nicht in den erlaubten Ordnern der Station, oder nicht mehr, was die Sitzung gemacht hat",
    mounted: "etwas ist darin eingehängt",
    remote: "sein Remote ließ sich nicht fragen",
    failed: "das Entfernen ist fehlgeschlagen",
    unknown: "die Station konnte es nicht sagen, oder ein neuerer Grund als die Seite",
  },
};
