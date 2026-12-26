/** The English copy of waking a switched-off machine from the Stations page (#61, Spanwire/spanwire#322). */
export const EN_WAKE = {
  wakeMachine: "Wake",
  wakeMachineNamed: "Wake {name}",
  wakeMachineWaking: "Waking…",
  wakeMachineAsked: "asked {ago} ago",
  wakeMachineFailed: "The machine didn't wake up.",
  wakeMachineCauses:
    "Check that Wake-on-LAN is on in its BIOS or UEFI, that its operating system keeps Wake-on-LAN on after a shutdown, that it has power and a network cable (Wi-Fi rarely wakes), and that its station starts when it boots.",
  wakeMachineAgain: "Wake again",
  wakeMachineAgainNamed: "Wake {name} again",
  wakeMachineBlocked: {
    presence: "This station keeps its sessions on its machine, so it doesn't say how to wake it.",
    no_address:
      "This station hasn't said how to reach its machine's network card, so it can't be woken. It says so by itself while it runs, once its station is up to date, unless its machine's owner turned that off or it reaches Spanwire over a VPN.",
    no_helper:
      "A wake-up packet only travels inside the machine's own network, and no other online station of the same owner is in it, so it can't be woken now.",
  },
};
