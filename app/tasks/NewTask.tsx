// Adding a task (#453): one field, "What should be done?", and its button; which station and which agent are folded away under Options,
// each "any that fits" until chosen. Ctrl+Enter or ⌘+Enter adds it too.
import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import type { StationView } from "@/client/types";
import { Icon, ACTION_ICONS } from "@/components/icons";
import { useToast } from "@/components/shell/Toasts";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { Done } from "../sessions/run-as";
import type { TasksCopy } from "./board";

/** The longest text a task takes (the hub's limit). */
export const MAX_TASK = 20_000;

type Add = (input: { text: string; station: string; agent: string }) => Promise<Done<unknown>>;

type ChoiceProps = { id: string; label: string; any: string; value: string; set: (v: string) => void; options: { id: string; name: string }[] };

/** One of the folded choices: "any" first. */
function Choice({ id, label, any, value, set, options }: ChoiceProps) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} value={value} onChange={e => set(e.target.value)}>
        <NativeSelectOption value="">{any}</NativeSelectOption>
        {options.map(o => (
          <NativeSelectOption key={o.id} value={o.id}>
            {o.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}

type Props = { t: TasksCopy; add: Add; stations: StationView[]; agents: { id: string; name: string }[]; disabled: boolean };

/** The form's state: the text and the choices, and adding it, which empties the text and says so. */
function useNewTask(add: Add, t: TasksCopy) {
  const say = useToast();
  const [text, setText] = useState("");
  const [station, setStation] = useState("");
  const [agent, setAgent] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!text.trim() || pending) {
      return;
    }
    setPending(true);
    const r = await add({ text: text.trim(), station, agent });
    setPending(false);
    setError(r.ok ? null : r.error);
    if (r.ok) {
      setText("");
      say(true, t.posted);
    }
  }
  return { text, setText, station, setStation, agent, setAgent, pending, error, submit };
}

type Form = ReturnType<typeof useNewTask>;

/** The folded choices: which station and which agent, each "any" until chosen. */
function Options({ id, f, t, stations, agents }: { id: string; f: Form; t: TasksCopy; stations: StationView[]; agents: { id: string; name: string }[] }) {
  return (
    <details className="group min-w-0 flex-1">
      <summary className="flex w-fit cursor-pointer list-none items-baseline gap-1 rounded-md text-sm text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <Icon icon={ACTION_ICONS.expand} className="group-open:rotate-90" />
        {t.options}
      </summary>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Choice id={`${id}-station`} label={t.station} any={t.anyStation} value={f.station} set={f.setStation} options={stations} />
        <Choice id={`${id}-agent`} label={t.agent} any={t.anyAgent} value={f.agent} set={f.setAgent} options={agents} />
      </div>
    </details>
  );
}

/** How to write a task, and after a refusal the hub's reason. */
function Hint({ id, error, t }: { id: string; error: string | null; t: TasksCopy }) {
  return (
    <>
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {t.newHint}
      </p>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}

/** The text with its hint and, after a refusal, the hub's reason; Ctrl+Enter or ⌘+Enter adds it. */
function TextField({ id, f, t }: { id: string; f: Form; t: TasksCopy }) {
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      void f.submit();
    }
  };
  return (
    <>
      <Textarea
        id={`${id}-text`}
        name="text"
        rows={3}
        required
        maxLength={MAX_TASK}
        value={f.text}
        placeholder={t.newPlaceholder}
        aria-describedby={`${id}-hint${f.error ? ` ${id}-error` : ""}`}
        aria-invalid={f.error ? true : undefined}
        onChange={e => f.setText(e.target.value)}
        onKeyDown={keys}
      />
      <Hint id={id} error={f.error} t={t} />
    </>
  );
}

/** The new task's form. */
export function NewTask({ t, add, stations, agents, disabled }: Props) {
  const id = useId();
  const f = useNewTask(add, t);
  return (
    <form onSubmit={e => void f.submit(e)} className="grid gap-3 rounded-2xl border border-border bg-card p-4" aria-labelledby={`${id}-label`}>
      <Label id={`${id}-label`} htmlFor={`${id}-text`} className="text-[0.9375rem] font-semibold">
        {t.newLabel}
      </Label>
      <TextField id={id} f={f} t={t} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Options id={id} f={f} t={t} stations={stations} agents={agents} />
        <Button type="submit" disabled={disabled || f.pending || !f.text.trim()}>
          {f.pending ? t.posting : t.post}
        </Button>
      </div>
    </form>
  );
}
