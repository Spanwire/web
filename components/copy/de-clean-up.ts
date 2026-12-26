/** The German copy of what the last clean-up did (#68), and the note at Archive that the working copies go too. */
export const DE_CLEAN_UP = {
  cleanUpTitle: "Letztes Aufräumen",
  archivedCleared: "Auf Stationen, die aufräumen, verschwinden auch die Arbeitskopien, sobald alles darin gepusht ist.",
  cleanUpNothingYet: "Bisher wurde nicht aufgeräumt.",
  cleanUpRan: "Zuletzt aufgeräumt: {when}. Dabei wurden {freed} frei.",
  cleanUpRemoved: "Entfernt ({n})",
  cleanUpKept: "Behalten ({n})",
  cleanUpWhat: {
    copy: "Arbeitskopie",
    build_output: "Build-Ausgabe",
  },
  cleanUpWhy: {
    uncommitted: "nicht eingecheckte Änderungen oder nicht verfolgte Dateien",
    unpushed: "Commits oder Tags, die auf keinem Remote liegen",
    stash: "ein Stash",
    operation: "ein unfertiger Merge, Rebase oder dergleichen, oder ein gesperrter Worktree",
    ignored_files: "ignorierte Dateien, die keine bekannte Build-Ausgabe sind, zum Beispiel eine .env",
    submodules: "Submodule, die die Station nicht prüft",
    in_use: "ihre Sitzung läuft, oder ein Programm arbeitet darin",
    shared: "eine andere Sitzung nutzt sie, oder jemand hat danach noch dort gearbeitet",
    needed: "eine andere Kopie braucht sie, zum Beispiel ein Worktree davon",
    outside: "nicht in den erlaubten Ordnern der Station, oder nicht mehr, was die Sitzung gemacht hat",
    mounted: "etwas ist darin eingehängt",
    remote: "ihr Remote ließ sich nicht fragen",
    failed: "das Entfernen ist fehlgeschlagen",
    unknown: "die Station konnte es nicht sagen, oder ein neuerer Grund als die Seite",
  },
};
