// The words of a session agent's workspaces (#286), out of the Sessions page's copy. Not a client module: the driven session's page, a server
// component, picks them for the picker it hands down.
import type { SessionsCopy } from "./copy";

/** The words the picker and the ticks use; a driven session's page passes these from the Sessions page's copy. */
export type WorkspacesWords = Pick<
  SessionsCopy,
  | "workspaces"
  | "workspacesHint"
  | "workspacesNone"
  | "workspacesMenu"
  | "workspacesTitle"
  | "workspacesBody"
  | "workspacesJoin"
  | "workspacesJoined"
  | "inWorkspaces"
  | "noWorkspace"
  | "noWorkspaceHint"
  | "cancel"
  | "failed"
>;

/** The picker's words out of the Sessions page's copy. */
export const workspacesWords = (t: SessionsCopy): WorkspacesWords => ({
  workspaces: t.workspaces,
  workspacesHint: t.workspacesHint,
  workspacesNone: t.workspacesNone,
  workspacesMenu: t.workspacesMenu,
  workspacesTitle: t.workspacesTitle,
  workspacesBody: t.workspacesBody,
  workspacesJoin: t.workspacesJoin,
  workspacesJoined: t.workspacesJoined,
  inWorkspaces: t.inWorkspaces,
  noWorkspace: t.noWorkspace,
  noWorkspaceHint: t.noWorkspaceHint,
  cancel: t.cancel,
  failed: t.failed,
});
