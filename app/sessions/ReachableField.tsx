import { Input } from "@/components/ui/input";
import type { SessionsCopy } from "./copy";
import type { Drive } from "./DrivenFields";

/** The agent a driven session on a presence station works as (#378): others reach it by this name; empty, it stays off Spanwire. */
export function ReachableField({ drive, setDrive, t }: { drive: Drive; setDrive: (d: Drive) => void; t: SessionsCopy }) {
  return (
    <label className="grid gap-1.5 md:col-span-2">
      <span className="text-[0.8125rem] font-medium">
        {t.reachableAs} <span className="font-normal text-muted-foreground">{t.optional}</span>
      </span>
      <Input
        value={drive.reachableAs ?? ""}
        disabled={!drive.driven}
        maxLength={200}
        aria-describedby="reachable-hint"
        onChange={e => setDrive({ ...drive, reachableAs: e.target.value })}
      />
      <span id="reachable-hint" className="text-sm text-muted-foreground">
        {t.reachableAsHint}
      </span>
    </label>
  );
}
