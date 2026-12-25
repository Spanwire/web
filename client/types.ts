// The hub's data under the names the pages use (#316): each one taken from the generated hub-types.ts, so the pages know the hub only
// from its descriptions (openapi.json, live.schema.json), never from backend/.
import type {
  GetSessionStateOk,
  GetTaskOk,
  ListEventsOk,
  ListInvitesOk,
  ListMyAgentsOk,
  ListOrganizationMembersOk,
  ListOrganizationsOk,
  ListWorkspaceChoicesOk,
  ListWorkspaceMembersOk,
  ListWorkspacesOk,
  LiveMessagesChat,
  LiveNotificationsNotifications,
  LiveSessionAcp,
  LiveSessionsSessions,
  LiveTasksTasks,
  LiveWorkspaceWorkspace,
  ReadMyAccountOk,
  ReadSessionOk,
  RemoveSessionOk,
  SearchMessagesOk,
  WhoamiOk,
} from "./hub-types";

/** One element of a list type. */
type Of<T extends readonly unknown[]> = T[number];

/** Who is signed in. */
export type Me = WhoamiOk;
/** Their sign-in account. */
export type Account = ReadMyAccountOk;

/** Their stations and sessions. */
export type SessionsList = LiveSessionsSessions;
/** A station as its owner sees it. */
export type StationView = Of<SessionsList["stations"]> & {
  // TODO(#456): its setting for tasks comes with Spanwire/spanwire#456's revision.
  tasks?: "on" | "last" | "off";
  tasksAtOnce?: number;
};
/** A session as the Sessions page shows it. */
export type SessionView = Of<SessionsList["sessions"]>;
/** The state a session is in now. */
export type SessionState = SessionView["state"];
/** A state a station reports. */
export type State = SessionView["reportedState"];
/** A station's install settings. */
export type StationInstall = StationView["install"];
/** What removing a stopped session answered: removed, or what would be lost (removeSession). */
export type Removal = RemoveSessionOk;
/** A connector a station offers its driven sessions (ADR 0071): its name, and where it comes from. */
export type Connector = Of<NonNullable<StationView["host"]>["connectors"]>;
/** A plugin a station offers its driven sessions (ADR 0071). */
export type Plugin = Of<NonNullable<StationView["host"]>["plugins"]>;
/** An agent a station offers its driven sessions (#443): its modes, its model where the station sets one, and what of Spanwire's it takes. */
export type CodingAgent = Of<NonNullable<StationView["host"]>["agents"]>;
/** A tmux session a station found without a Claude session. */
export type Leftover = Of<StationView["leftovers"]>;

/** A driven session and what waits for a person. */
export type SessionStateView = GetSessionStateOk;
/** A driven session. */
export type DrivenView = GetSessionStateOk["session"];
/** The connectors and plugins a driven session loads (ADR 0071): "all", "none", or the names ticked. */
export type Selection = NonNullable<DrivenView["selection"]>;
/** A permission prompt or a question that waits for a person. */
export type OpenRequest = Of<GetSessionStateOk["requests"]>;
/** One of a permission prompt's answers. */
export type PermissionOption = Of<NonNullable<OpenRequest["options"]>>;
/** A page of a driven session's history. */
export type HistoryPage = ReadSessionOk["page"];
/** One ACP message. */
export type AcpMessage = LiveSessionAcp["message"];

/** One notification. */
export type Notification = Of<LiveNotificationsNotifications["recent"]>;
/** A notification's kind. */
export type Kind = Notification["kind"];
/** What the bell shows. */
export type BellState = LiveNotificationsNotifications;

/** The Messages page's chat. */
export type Chat = LiveMessagesChat;
/** A conversation with one agent. */
export type Conversation = Of<Chat["conversations"]>;
/** One message in a conversation. */
export type ChatLine = Conversation["last"];
/** An agent the person can write to. */
export type Reachable = Of<Chat["directory"]>;
/** An agent by name and owner. */
export type Party = { agent: string; person: string };
/** A message a search found. */
export type Found = Of<SearchMessagesOk["messages"]>;

/** A workspace's wire graph and message log. */
export type WorkspaceGrid = LiveWorkspaceWorkspace;
/** An agent as the Grid draws it. */
export type GridAgent = Of<WorkspaceGrid["agents"]>;
/** Two agents that have messaged each other. */
export type GridWire = Of<WorkspaceGrid["wires"]>;
/** A message in the Grid's log. */
export type GridMessage = Of<WorkspaceGrid["messages"]>;
/** A send the hub refused. */
export type GridRejection = Of<NonNullable<WorkspaceGrid["rejected"]>>;
/** How an agent stands. */
export type AgentStatus = GridAgent["status"];

/** A workspace. */
export type Workspace = Of<ListWorkspacesOk["workspaces"]>;
/** A workspace's member. */
export type WorkspaceMember = Of<ListWorkspaceMembersOk["members"]>;
/** The workspaces a session's agent can join. */
export type WorkspaceChoices = ListWorkspaceChoicesOk;
/** An entry of a workspace's activity log. */
export type Event = Of<ListEventsOk["events"]>;
/** One of the person's agents. */
export type MyAgent = Of<ListMyAgentsOk["agents"]>;
/** An organization. */
export type Org = Of<ListOrganizationsOk["organizations"]>;
/** An organization's member. */
export type OrgMember = Of<ListOrganizationMembersOk["members"]>;
/** An invite. */
export type Invite = Of<ListInvitesOk["invites"]>;

/** A workspace's tasks as the board shows them (#453, Spanwire ADR 0090): previews, the counts per state, and whether there are more. */
export type TaskBoard = Omit<LiveTasksTasks, "tasks"> & { tasks: Task[] };
// TODO(#456): the holder's station and session and `waiting` as data come with Spanwire/spanwire#456's revision; until its openapi.json is
// copied here, they are added by hand.
type TaskBase = Of<LiveTasksTasks["tasks"]>;
/** Why Spanwire hasn't started a person's open task: the reason, the stations it is about, and a refusing station's own words. */
export type TaskWaiting = {
  reason: "not_yours" | "offline" | "tasks_off" | "no_fit" | "busy" | "refused" | "stopped";
  stations: { id: string; name: string; running: number; atOnce: number }[];
  detail: string | null;
};
/** Who holds a task: their name and person, and the station and session it runs in where the viewer directs that station. */
export type TaskHolder = NonNullable<TaskBase["holder"]> & { station: { id: string; name: string } | null; session: string | null };
/** A task as the board shows it: its text and result as previews. */
export type Task = Omit<TaskBase, "holder" | "waiting"> & { holder: TaskHolder | null; waiting: TaskWaiting | null };
/** A task whole, as its page shows it. */
export type TaskWhole = Omit<GetTaskOk, "holder" | "waiting"> & { holder: TaskHolder | null; waiting: TaskWaiting | null };
/** A task's state. */
export type TaskState = Task["state"];
