// The station's own page: what there is to say of its version (#487, #67) — which it runs and which is newer, how the last update went with
// the package manager's last lines, and the Update button; where the station can't update itself, why, and the command to run on its machine.
import { useState } from "react";
import { useDates } from "next-app-kit-ui";
import type { StationView } from "@/client/types";
import { copyText } from "@/components/copy-text";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import type { SessionsCopy } from "./copy";
import { isUpdating, updatesByHand } from "./station-update";
import { UpdateButton } from "./StationUpdates";

type Of = { s: StationView; t: SessionsCopy };

/** The command that updates the station on its machine, with a copy button and the restart line. */
function Command({ command, t }: { command: string; t: SessionsCopy }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    setCopied(await copyText(command));
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <code data-testid="update-command" className="min-w-0 flex-1 rounded-2xl border border-border bg-card px-3 py-2 font-mono text-data break-all">
          {command}
        </code>
        <Button type="button" variant="secondary" size="sm" onClick={copy}>
          <Icon icon={copied ? ACTION_ICONS.copied : ACTION_ICONS.copy} />
          {copied ? t.copied : t.copy}
        </Button>
      </div>
      <p className="text-muted-foreground">{t.updateRestart}</p>
    </>
  );
}

/** How the update asked for last goes or went: running until when, updated from which version, or why it failed (the station's own words). */
function Progress({ s, t }: Of) {
  const time = useDates("short");
  const { state, from, givesUpAt, message, output } = s.selfUpdate;
  return (
    <>
      {state === "running" && <p>{fill(t.updatingSince, { from: from ?? "—", until: givesUpAt ? time(givesUpAt) : "—" })}</p>}
      {state === "updated" && <p className="text-muted-foreground">{fill(t.updatedFrom, { from: from ?? "—" })}</p>}
      {state === "failed" && (
        <p className="text-destructive">
          {t.updateFailedWhy} <span lang="en">{message}</span>
        </p>
      )}
      {state !== null && output && (
        <div className="grid gap-1">
          <p className="text-muted-foreground">{t.updateOutput}</p>
          <pre
            data-testid="update-output"
            lang="en"
            className="rounded-2xl border border-border bg-card px-3 py-2 font-mono text-data break-all whitespace-pre-wrap"
          >
            {output}
          </pre>
        </div>
      )}
    </>
  );
}

/** Why the station isn't asked now; nothing where it can be, and nothing twice while Progress says that it runs. */
function Why({ s, t }: Of) {
  const { blocked, state } = s.selfUpdate;
  if (!blocked || (blocked === "running" && state === "running")) {
    return null;
  }
  return <p className="text-muted-foreground">{t.updateBlocked[blocked]}</p>;
}

/** The update notice on a station's own page; nothing while there is neither a newer version nor anything to say of an update. */
export function UpdateNotice({ s, t }: Of) {
  const { update, selfUpdate } = s;
  if (!update && !selfUpdate.state && !isUpdating(s) && selfUpdate.blocked !== "up_to_date") {
    return null;
  }
  return (
    <div className="grid basis-full gap-2 border-t border-border pt-2 text-sm">
      {update && <p className="text-muted-foreground">{fill(t.updateNotice, { current: s.host?.version ?? "—", latest: update.latest })}</p>}
      <Progress s={s} t={t} />
      {(update || isUpdating(s) || selfUpdate.blocked === "up_to_date") && <Why s={s} t={t} />}
      {update && updatesByHand(s) && <Command command={update.command} t={t} />}
      <div className="empty:hidden">
        <UpdateButton s={s} t={t} />
      </div>
    </div>
  );
}
