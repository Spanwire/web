// Starting a session on one of this machine's stations (#320, ADR 0065), under "This Mac": over the station's door, never through the hub.
// The same choices as the Sessions page's form, without an agent or workspaces, which only the hub gives a session.
import { useState, type FormEvent } from "react";
import type { LocalStation } from "@/client/local";
import { useRouter } from "@/client/navigation";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { SessionsCopy } from "./copy";
import { MAX_TEXT } from "../messages/messages";
import { localPageOf, startLocal } from "./local-start";
import { DrivenFields, PromptField, type Drive } from "./StartForm";

/** A local start begins driven, in the station's default mode and start folder, and without Remote Control: nothing leaves the machine unasked. */
const FIRST_DRIVE: Drive = { driven: true, mode: "", folder: "", remoteControl: false };

/** The station to start on: those whose door is open. */
function LocalStationField({ open, chosen, choose, t }: { open: LocalStation[]; chosen: string; choose: (name: string) => void; t: SessionsCopy }) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.8125rem] font-medium">{t.station}</span>
      <NativeSelect value={chosen} onChange={e => choose(e.target.value)} required>
        {open.map(s => (
          <NativeSelectOption key={s.name} value={s.name}>
            {s.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  );
}

/** The form's state and its start: a driven session opens on its local page, any other says it started; a refusal says why. */
function useLocalStart(open: LocalStation[], t: SessionsCopy) {
  const router = useRouter();
  const [station, setStation] = useState("");
  const [prompt, setPrompt] = useState("");
  const [drive, setDrive] = useState(FIRST_DRIVE);
  const [pending, setPending] = useState(false);
  const [said, setSaid] = useState("");
  const chosen = open.find(s => s.name === station) ?? open[0];
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!chosen) {
      return;
    }
    setPending(true);
    const r = await startLocal(chosen.name, prompt, drive);
    setPending(false);
    if (!r.ok) {
      setSaid(`${t.failed} ${r.error}`);
      return;
    }
    setPrompt("");
    if (r.value.sessionId) {
      router.push(localPageOf(chosen.name, r.value.sessionId));
      return;
    }
    setSaid(fill(t.started, { name: r.value.name, station: chosen.name }));
  }
  return { chosen, setStation, prompt, setPrompt, drive, setDrive, pending, said, submit };
}

/** The form that starts a session on one of this machine's stations; none while no station's door is open. */
export function LocalStart({ stations, t }: { stations: LocalStation[]; t: SessionsCopy }) {
  const open = stations.filter(s => !s.error && s.settings);
  const form = useLocalStart(open, t);
  if (!form.chosen) {
    return null;
  }
  return (
    <form aria-labelledby="local-start-h" className="grid items-end gap-3 md:grid-cols-4" onSubmit={form.submit} data-testid="local-start">
      <h3 id="local-start-h" className="text-data font-semibold md:col-span-4">
        {t.startTitle}
      </h3>
      <p className="text-sm text-muted-foreground md:col-span-4">{t.thisMacStart}</p>
      <LocalStationField open={open} chosen={form.chosen.name} choose={form.setStation} t={t} />
      <DrivenFields drive={form.drive} setDrive={form.setDrive} host={form.chosen.settings} t={t} />
      <PromptField prompt={form.prompt} setPrompt={form.setPrompt} maxText={MAX_TEXT} t={t} />
      <output className="text-sm md:col-span-3">{form.said}</output>
      <Button type="submit" disabled={form.pending} className="md:col-start-4 md:justify-self-end">
        <Icon icon={ACTION_ICONS.start} />
        {t.startButton}
      </Button>
    </form>
  );
}
