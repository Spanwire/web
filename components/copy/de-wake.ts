/** The German copy of waking a switched-off machine from the Stations page (#61, Spanwire/spanwire#322). */
export const DE_WAKE = {
  wakeMachine: "Wecken",
  wakeMachineNamed: "{name} wecken",
  wakeMachineWaking: "Weckt auf…",
  wakeMachineAsked: "seit {ago} angefragt",
  wakeMachineFailed: "Die Maschine ist nicht aufgewacht.",
  wakeMachineCauses:
    "Prüfe, ob Wake-on-LAN im BIOS oder der UEFI aktiviert ist, ob das Betriebssystem beim Herunterfahren eingeschaltet bleibt, ob Strom und Netzwerkkabel vorhanden sind (WLAN weckt selten), und ob die Station beim Booten startet.",
  wakeMachineAgain: "Erneut wecken",
  wakeMachineAgainNamed: "{name} erneut wecken",
  wakeMachineBlocked: {
    presence: "Diese Station behält ihre Sitzungen auf ihrem Rechner, deshalb sagt sie nicht, wie man ihn weckt.",
    no_address:
      "Diese Station hat nicht gesagt, wie man die Netzwerkkarte ihres Rechners erreicht, deshalb kann sie nicht geweckt werden. Sie sagt es selbst an, solange sie läuft, ab Stationsprotokoll 16, außer der Besitzer des Rechners hat das abgeschaltet oder sie verbindet sich über ein VPN mit Spanwire.",
    no_helper:
      "Ein Wake-up-Paket wirkt nur im eigenen Netzwerk der Maschine, und keine andere Online-Station desselben Besitzers ist darin, deshalb kann sie gerade nicht geweckt werden.",
  },
};
