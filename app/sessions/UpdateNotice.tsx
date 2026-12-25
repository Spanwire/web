// The station's own page: a block for a station that has an update (#487), like the presenceIntro one — which version it runs, which is
// newer, the command that updates it in a <code> you can select, a button that copies it, and the line that its service has to be restarted
// after the update. It calls nothing of the hub; the command comes from the station's own `update`.
import { useState } from "react";
import type { StationView } from "@/client/types";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import type { SessionsCopy } from "./copy";

/** The update notice on a station's own page: the versions, the command with a copy button, and the restart line. */
export function UpdateNotice({ s, t }: { s: StationView; t: SessionsCopy }) {
  const update = s.update;
  const [copied, setCopied] = useState(false);
  if (!update) {
    return null;
  }
  const command = update.command;
  async function copy() {
    await navigator.clipboard?.writeText(command).catch(() => {});
    setCopied(true);
  }
  return (
    <div className="grid basis-full gap-2 border-t border-border pt-2 text-sm">
      <p className="text-muted-foreground">{fill(t.updateNotice, { current: s.host?.version ?? "—", latest: update.latest })}</p>
      <div className="flex flex-wrap items-center gap-2">
        <code data-testid="update-command" className="min-w-0 flex-1 rounded-2xl border border-border bg-card px-3 py-2 font-mono text-data break-all">
          {update.command}
        </code>
        <Button type="button" variant="secondary" size="sm" onClick={copy}>
          <Icon icon={copied ? ACTION_ICONS.copied : ACTION_ICONS.copy} />
          {copied ? t.copied : t.copy}
        </Button>
      </div>
      <p className="text-muted-foreground">{t.updateRestart}</p>
    </div>
  );
}
