// The Sessions page's dialog that adds a station: its name, start folder, Claude command and configuration folder and owner, then the
// install command, shown once. Also the install fields the edit dialog reuses.
import { useState, type FormEvent } from "react";
import type { StationInstall } from "@/client/types";
import { copyText } from "@/components/copy-text";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { add } from "./actions";
import type { SessionsCopy } from "./copy";
import { Dialog } from "./SessionDialogs";

type Org = { id: string; name: string };
type Made = { name: string; install: string };

/** The install command of the station just added, with a button that copies it. */
export function InstallCommand({ made, close, t }: { made: Made; close: () => void; t: SessionsCopy }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    setCopied(await copyText(made.install));
  }
  return (
    <div className="grid gap-3">
      <div className="grid gap-2 rounded-lg bg-warning-soft px-5 py-4">
        <strong>{t.installOnce}</strong>
        <code data-testid="install-command" className="block rounded-2xl border border-border bg-card px-3 py-2 font-mono text-data break-all">
          {made.install}
        </code>
        <span className="text-sm text-warning">{t.installHint}</span>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={copy}>
          <Icon icon={copied ? ACTION_ICONS.copied : ACTION_ICONS.copy} />
          {copied ? t.copied : t.copy}
        </Button>
        <Button type="button" onClick={close}>
          {t.close}
        </Button>
      </div>
    </div>
  );
}

/** The owner of a new station or set-up key (#77): the person, or one of the organizations they are an admin of. */
export function OwnerField({ orgs, t }: { orgs: Org[]; t: Pick<SessionsCopy, "owner" | "ownerYou"> }) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.8125rem] font-medium">{t.owner}</span>
      <NativeSelect name="orgId" defaultValue="">
        <NativeSelectOption value="">{t.ownerYou}</NativeSelectOption>
        {orgs.map(o => (
          <NativeSelectOption key={o.id} value={o.id}>
            {o.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  );
}

type PathProps = { name: string; label: string; placeholder: string; hint: string; value?: string | null };

/** An optional text field of a station's install command, in monospace, with its default as placeholder and a hint under it. */
function PathField({ name, label, placeholder, hint, value }: PathProps) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.8125rem] font-medium">{label}</span>
      <Input name={name} maxLength={1000} className="font-mono" placeholder={placeholder} defaultValue={value ?? ""} />
      <span className="text-data text-muted-foreground">{hint}</span>
    </label>
  );
}

/** The start folder, Claude command and configuration folder a station's install command carries, filled with `install` when editing. */
export function InstallFields({ t, install }: { t: SessionsCopy; install?: StationInstall }) {
  return (
    <>
      <PathField name="startDir" label={t.startDir} placeholder={t.startDirPlaceholder} hint={t.startDirHint} value={install?.startDir} />
      <PathField
        name="claudeCommand"
        label={t.claudeCommand}
        placeholder={t.claudeCommandPlaceholder}
        hint={t.claudeCommandHint}
        value={install?.claudeCommand}
      />
      <PathField
        name="claudeConfigDir"
        label={t.claudeConfigDir}
        placeholder={t.claudeConfigDirPlaceholder}
        hint={t.claudeConfigDirHint}
        value={install?.claudeConfigDir}
      />
    </>
  );
}

/** The fields of a new station: its name, its start folder, and the Claude command and configuration folder it uses. */
function StationFields({ t }: { t: SessionsCopy }) {
  return (
    <>
      <label className="grid gap-1.5">
        <span className="text-[0.8125rem] font-medium">{t.stationName}</span>
        <Input name="name" required maxLength={64} placeholder={t.stationNamePlaceholder} />
      </label>
      <InstallFields t={t} />
    </>
  );
}

type AddProps = { orgs: Org[]; error: string | null; setError: (e: string) => void; setMade: (m: Made) => void; close: () => void; t: SessionsCopy };

/** Adds the station the form describes; the install command or the error comes back through the setters. */
async function addFrom(form: HTMLFormElement, setMade: (m: Made) => void, setError: (e: string) => void, setPending: (p: boolean) => void) {
  const f = new FormData(form);
  setPending(true);
  const text = (key: string) => String(f.get(key) ?? "");
  const r = await add({
    name: text("name"),
    orgId: text("orgId"),
    startDir: text("startDir"),
    claudeCommand: text("claudeCommand"),
    claudeConfigDir: text("claudeConfigDir"),
  });
  setPending(false);
  if (r.ok) {
    setMade(r.value);
  } else {
    setError(r.error);
  }
}

/** The form that adds a station; the install command comes back through `setMade`. */
function AddForm({ orgs, error, setError, setMade, close, t }: AddProps) {
  const [pending, setPending] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await addFrom(e.currentTarget, setMade, setError, setPending);
  }
  return (
    <form className="grid gap-4" onSubmit={submit}>
      <p className="text-sm text-muted-foreground">{t.addIntro}</p>
      <StationFields t={t} />
      {orgs.length > 0 && <OwnerField orgs={orgs} t={t} />}
      {error && (
        <p role="alert" className="text-destructive">
          {t.failed} {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={close}>
          {t.cancel}
        </Button>
        <Button type="submit" disabled={pending}>
          {t.add}
        </Button>
      </div>
    </form>
  );
}

/** The dialog that adds a station and then shows its install command once. */
export function AddStation({ open, onClose, t, orgs }: { open: boolean; onClose: () => void; t: SessionsCopy; orgs: Org[] }) {
  const [made, setMade] = useState<Made | null>(null);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setMade(null);
    setError(null);
    onClose();
  };
  return (
    <Dialog open={open} onClose={close} labelledBy="add-h">
      <DialogTitle id="add-h">{made ? fill(t.addedTitle, { name: made.name }) : t.addTitle}</DialogTitle>
      {made ? (
        <InstallCommand made={made} close={close} t={t} />
      ) : (
        <AddForm orgs={orgs} error={error} setError={setError} setMade={setMade} close={close} t={t} />
      )}
    </Dialog>
  );
}
