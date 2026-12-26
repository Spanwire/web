import type { EN_WAKE } from "./en-wake";

/** The German copy of waking a switched-off machine from the Stations page (#61, Spanwire/spanwire#322). */
export const DE_WAKE: typeof EN_WAKE = {
  wakeMachine: "Wecken",
  wakeMachineNamed: "{name} wecken",
  wakeMachineWaking: "Wird geweckt…",
  wakeMachineAsked: "vor {ago} angefragt",
  wakeMachineFailed: "Der Rechner ist nicht aufgewacht.",
  wakeMachineCauses:
    "Prüfe, ob Wake-on-LAN im BIOS oder der UEFI aktiviert ist, ob das Betriebssystem Wake-on-LAN nach dem Herunterfahren aktiv lässt, ob Strom und Netzwerkkabel vorhanden sind (WLAN weckt selten), und ob die Station beim Booten startet.",
  wakeMachineAgain: "Erneut wecken",
  wakeMachineAgainNamed: "{name} erneut wecken",
  wakeMachineBlocked: {
    presence: "Diese Station behält ihre Sitzungen auf ihrem Rechner, deshalb sagt sie nicht, wie man ihn weckt.",
    no_address:
      "Diese Station hat nicht gesagt, wie man die Netzwerkkarte ihres Rechners erreicht, deshalb kann sie nicht geweckt werden. Er sagt es selbst an, solange er läuft, sobald seine Station aktuell ist, außer der Besitzer des Rechners hat das abgeschaltet oder er verbindet sich über ein VPN mit Spanwire.",
    no_helper:
      "Ein Weckpaket wirkt nur im eigenen Netzwerk des Rechners, und keine andere Online-Station desselben Besitzers ist darin, deshalb kann sie gerade nicht geweckt werden.",
  },
};
