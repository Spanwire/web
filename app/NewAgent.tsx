import { useActionState } from "react";
import type { Copy } from "@/components/copy";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { AgentMade } from "./agents/agents";

/** The strings it shows: plain text only, since a client component gets them serialized. */
export type NewAgentCopy = Pick<Copy, "agentName" | "inWorkspace" | "noWorkspace" | "newAgent" | "failed" | "tokenOnce">;

/** What making the agent answered: the refusal as an alert, or the new agent's name and token, announced as it comes. */
function Made({ made, t }: { made: AgentMade; t: NewAgentCopy }) {
  if (!made) {
    return null;
  }
  if (!made.ok) {
    return (
      <p role="alert" className="text-data text-destructive">
        {t.failed} {made.error}
      </p>
    );
  }
  return (
    <output className="grid gap-1.5 rounded-md border border-warning bg-warning-soft p-3">
      <span className="block text-data">{t.tokenOnce}</span>
      <span className="block tabular-nums font-semibold">{made.name}</span>
      <code className="block rounded-sm bg-card p-2 font-mono text-data break-all" data-testid="agent-token">
        {made.token}
      </code>
    </output>
  );
}

type Props = { t: NewAgentCopy; workspaces: { id: string; name: string }[]; make: (previous: AgentMade, form: FormData) => Promise<AgentMade> };

/** Makes an agent and shows its token this once. */
export function NewAgent({ t, workspaces, make }: Props) {
  const [made, action, pending] = useActionState<AgentMade, FormData>(make, null);
  return (
    <div className="grid gap-3">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <Label className="w-56">
          {t.agentName}
          <Input name="name" required maxLength={64} />
        </Label>
        <Label className="w-56">
          {t.inWorkspace}
          <NativeSelect name="workspaceId">
            <NativeSelectOption value="">{t.noWorkspace}</NativeSelectOption>
            {workspaces.map(w => (
              <NativeSelectOption key={w.id} value={w.id}>
                {w.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Label>
        <Button disabled={pending}>
          <Icon icon={ACTION_ICONS.add} />
          {t.newAgent}
        </Button>
      </form>
      <Made made={made} t={t} />
    </div>
  );
}
