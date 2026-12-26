/** The English copy of a station's settings dialog (#222, #301): its Session settings and its Station settings. */
export const EN_SETTINGS = {
  settingsTitle: "Settings of {name}",
  folderOutside: "{folder} is not inside an allowed folder: the station would refuse it.",
  folderAllowed: "Allowed: {folders}, and any folder inside them.",
  folderPlaceholderNone: "The station's default folder",
  newInstallCommand: "New install command…",
  runsWith: "It runs with {folder} as its default folder until it is reinstalled.",
  stationSettingsSave: "Save station settings",
  stationSettingsReinstall: "The folder and the commands take effect after reinstalling the station with a new install command.",
  stationSettingsBody:
    "How the station is set up on its machine. Only Spanwire uses the name, which changes at once; nothing changes on the server, and its sessions keep running.",
  stationSettings: "Station settings",
  machine: "Machine",
  machineHint: "Stations with the same machine are shown together.",
  defaultOutside: "The default folder {folder} is not inside an allowed folder, so a session started without a folder is refused.",
  sessionSettingsSave: "Save session settings",
  sessionSettingsPresence: "{name} keeps its sessions on its machine, so their settings are changed there.",
  sessionSettingsOffline: "{name} is offline: its session settings can be changed while it is online.",
  sessionSettingsBody:
    "How sessions on this station run. They apply as soon as you save them; what the machine turned off in its own configuration stays off here.",
  sessionSettings: "Session settings",
  slashCommandsLabel: "Send slash commands (/plugin, /mcp …) to its sessions",
  bypassLabel: "Allow bypassPermissions (sessions act without asking)",
  offOnMachine: "Turned off on the machine.",
  defaultModeLabel: "Mode new sessions start in",
  rootsLabel: "Allowed folders, one per line",
  rootsHint: "Sessions may start in these folders and in any folder inside them. Each must lie under {roots}.",
  stopIdleLabel: "Stop a driven session after this many idle minutes",
  stopIdleHint:
    "0 never stops one. A stopped session keeps its conversation and goes on with your next prompt here; in the Claude app it stays gone until then.",
  settingsSaved: "{name} applied the settings.",
};
