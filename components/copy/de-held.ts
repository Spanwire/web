import type { Copy } from "./en";
import type { EN_HELD } from "./en-held";

/** The German copy of what this machine's stations hold for approval, and of a session reachable as an agent (#378). */
export const DE_HELD: Pick<Copy["sessions"], keyof typeof EN_HELD> = {
  heldTitle: "Wartet auf deine Freigabe",
  heldIntro: "Eine Sitzung will das über Spanwire senden. Nichts geht raus, bevor du es freigibst, hier oder mit Touch ID.",
  heldSend: "{agent} an {to}",
  heldSearch: "{agent} durchsucht seine Nachrichten",
  heldOf: "von {person}",
  heldIn: "in {workspace}",
  heldReplyTo: "Antwort auf {id}",
  heldQuery: "Suche",
  heldFilters: "Filter",
  heldMetadata: "Metadaten",
  heldHidden: "Zeichen, die Text verstecken könnten, stehen hier als ihr Code, z. B. U+202E.",
  heldTouchId: "Touch ID fragt auch.",
  heldAppOnly: "Nur hier: zu lang für Touch ID, oder dieser Mac hat kein Touch ID.",
  heldApprove: "Senden",
  heldApproveSearch: "Suchen",
  heldRefuse: "Ablehnen",
  heldApproved: "Von {agent} gesendet",
  heldRefused: "Nicht gesendet",
  heldNeedsYou: "{agent} will senden",
  reachableAs: "Erreichbar als",
  reachableAsHint: "Der Agent, als der diese Sitzung in Spanwire arbeitet; andere erreichen sie unter diesem Namen. Leer: Sie bleibt außerhalb von Spanwire.",
  reachableYes: "Erreichbar als {name}",
  reachableNo: "Nicht erreichbar als {name}: {reason}",
};
