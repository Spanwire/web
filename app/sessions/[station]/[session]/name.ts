// A driven session's name, the same on its page as in the Stations list, and why it stopped (#222).
import type { DrivenView } from "@/client/types";
import { fill } from "@/components/fill";
import { labelOf } from "../../session-text";
import type { SessionCopy } from "./copy";

/** The session's name, the same as in the side bar and the Stations list: the title Claude Code gives it, else the station's name (#270). */
export const nameOf = (s: DrivenView) => labelOf(s);

/** Why the session stopped, when the station said more than that it was stopped. */
export const stoppedText = (s: DrivenView, t: SessionCopy) =>
  s.stoppedReason && s.stoppedReason !== "stopped" ? fill(t.stopped, { reason: s.stoppedReason }) : t.stoppedPlain;
