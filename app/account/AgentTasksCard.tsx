// The account's setting for sessions an agent's task starts (Spanwire #477): how many at once, 0 to 100; 0 switches it off, and an
// agent's task then waits until an agent takes it. What it does is useAccountPage's.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { AgentTasks } from "./useAccountPage";

/** The setting's strings, plain. */
export type AgentTasksCopy = { title: string; hint: string; save: string };

/** How many sessions an agent's task starts at once: the number field and its save button. */
export function AgentTasksCard({ t, agentTasks }: { t: AgentTasksCopy; agentTasks: AgentTasks }) {
  const { atOnce, busy, save } = agentTasks;
  // The field shows what the hub has until the person types their own number.
  const [typed, setTyped] = useState<string | null>(null);
  const value = typed ?? (atOnce !== null ? String(atOnce) : "");
  const n = Number(value);
  const valid = value !== "" && Number.isInteger(n) && n >= 0 && n <= 100;
  return (
    <Card data-testid="agent-tasks-card">
      <CardTitle>{t.title}</CardTitle>
      <CardDescription>{t.hint}</CardDescription>
      <form
        className="flex flex-wrap items-baseline gap-3"
        onSubmit={e => {
          e.preventDefault();
          if (valid) {
            save(n);
          }
        }}
      >
        <Input
          aria-label={t.title}
          type="number"
          inputMode="numeric"
          min={0}
          max={100}
          step={1}
          className="w-24"
          value={value}
          disabled={busy || atOnce === null}
          onChange={e => setTyped(e.target.value)}
        />
        <Button type="submit" variant="outline" disabled={busy || !valid}>
          {t.save}
        </Button>
      </form>
    </Card>
  );
}
