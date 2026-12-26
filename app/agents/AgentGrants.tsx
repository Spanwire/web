// What an agent may do for its person on sessions (Spanwire #289, ADR 0110), in the agent's settings: four switches, off by default, each
// with what it allows in one sentence, and all but starting with whose sessions. A change is saved at once.
import type { SetAgentGrantsBody } from "@/client/hub-types";
import type { AgentGrants as Grants } from "@/client/types";
import type { Copy } from "@/components/copy";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { GRANTS, isOn, turned, useGrants, type GrantName } from "./grants";

type Change = (change: SetAgentGrantsBody) => void;
type Words = Copy["agentGrants"];

/** Whose sessions a switch covers: the agent's own, or all of the person's. */
function Reach({ name, value, change, t }: { name: Exclude<GrantName, "start">; value: Grants["read"]; change: Change; t: Words }) {
  return (
    <label className="flex flex-wrap items-center gap-2 pt-1 pl-6 text-data">
      {t.reach}
      <NativeSelect
        value={value}
        wrapperClassName="w-60"
        aria-label={`${t.reach} ${t[name].label}`}
        onChange={e => change({ [name]: e.target.value as Grants["read"] })}
      >
        <NativeSelectOption value="own">{t.own}</NativeSelectOption>
        <NativeSelectOption value="all">{t.all}</NativeSelectOption>
      </NativeSelect>
    </label>
  );
}

/** One switch: what it is called, what it allows, and once it is on, whose sessions. */
function Grant({ name, grants, change, t }: { name: GrantName; grants: Grants; change: Change; t: Words }) {
  const on = isOn(grants, name);
  const hint = `grant-${name}-hint`;
  return (
    <li className="grid gap-0.5">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" name={`grant-${name}`} checked={on} aria-describedby={hint} onChange={e => change(turned(name, e.target.checked))} />
        {t[name].label}
      </label>
      <p id={hint} className="pl-6 text-data text-muted-foreground">
        {t[name].hint}
      </p>
      {on && name !== "start" && <Reach name={name} value={grants[name]} change={change} t={t} />}
    </li>
  );
}

/** The switches over what the agent `agentId` may do for its person; `after` runs once a change is saved. */
export function AgentGrants({ agentId, first, after, t }: { agentId: string; first: Grants; after: () => void; t: Copy }) {
  const { grants, change } = useGrants(agentId, first, after, t);
  const g = t.agentGrants;
  return (
    <section className="grid gap-3 border-t border-border pt-3" aria-labelledby="grants-h" data-testid="agent-grants">
      <h3 id="grants-h" className="text-[0.9375rem] font-semibold">
        {g.title}
      </h3>
      <p className="text-sm text-muted-foreground">{g.intro}</p>
      <ul className="grid gap-3.5">
        {GRANTS.map(name => (
          <Grant key={name} name={name} grants={grants} change={c => void change(c)} t={g} />
        ))}
      </ul>
      <p className="text-data text-muted-foreground">{g.ownMeans}</p>
    </section>
  );
}
