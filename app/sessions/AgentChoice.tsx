// Which agent a driven start runs (#443), in the start form: shown only where the station offers more than one, such as Claude Code and Qwen
// Code. Picking one starts its mode, Remote Control and connectors over from that agent's entry.
import { useId, useState } from "react";
import type { CodingAgent, StationView } from "@/client/types";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { agentsOf, chosenOf, freshDrive } from "./coding-agents";
import type { SessionsCopy } from "./copy";
import type { Drive } from "./DrivenFields";

/** The station's agents and the one chosen: Claude Code (or the first) for each station chosen, until the person picks another. */
export function useCodingAgent(station: StationView | null, drive: Drive, setDrive: (d: Drive) => void) {
  const [picked, setPicked] = useState<{ station: string; agent: string } | null>(null);
  const agents = agentsOf(station);
  const chosen = chosenOf(agents, station && picked?.station === station.id ? picked.agent : null);
  function choose(agent: string) {
    if (station) {
      setPicked({ station: station.id, agent });
    }
    setDrive(freshDrive(drive));
  }
  return { agents, chosen, choose };
}

type ChoiceProps = { agents: CodingAgent[]; chosen: CodingAgent | null; onChoose: (id: string) => void; t: SessionsCopy };

/** The agent to run, out of the station's; nothing while it offers one or none. */
export function AgentChoice({ agents, chosen, onChoose, t }: ChoiceProps) {
  const hint = useId();
  if (agents.length < 2) {
    return null;
  }
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.8125rem] font-medium">{t.codingAgent}</span>
      <NativeSelect value={chosen?.id ?? ""} onChange={e => onChoose(e.target.value)} aria-describedby={hint} data-testid="coding-agent">
        {agents.map(a => (
          <NativeSelectOption key={a.id} value={a.id}>
            {a.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <span id={hint} className="sr-only">
        {t.codingAgentHint}
      </span>
    </label>
  );
}
