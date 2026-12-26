// The Set-up keys page's dialog that makes a key (#77): its name, owner, days until it ends and how many stations it may add; then the key,
// shown this once with a copy button, and the command each machine runs with it.
import { useState, type FormEvent } from "react";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { OwnerField } from "../sessions/AddStation";
import { Dialog, FormButtons } from "../sessions/SessionDialogs";
import { makeKey, setUpCommand, type MadeKey, type Org } from "./set-up-keys";
import type { SetUpKeysCopy } from "./SetUpKeysView";

/** A text in monospace with a button that copies it. */
function Copyable({ text, label, testId, t }: { text: string; label: string; testId: string; t: SetUpKeysCopy }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false); // the text stays selectable; "Copied" would lose a key that is shown only once
    }
  }
  return (
    <div className="flex items-start gap-2">
      <code data-testid={testId} className="block flex-1 rounded-2xl border border-border bg-card px-3 py-2 font-mono text-data break-all">
        {text}
      </code>
      <Button type="button" variant="secondary" size="sm" aria-label={label} onClick={copy}>
        <Icon icon={copied ? ACTION_ICONS.copied : ACTION_ICONS.copy} />
        {copied ? t.copied : t.copy}
      </Button>
    </div>
  );
}

/** The key just made, shown this once, with the command that uses it and where the key belongs. */
export function MadeKeyView({ made, origin, close, t }: { made: MadeKey; origin: string; close: () => void; t: SetUpKeysCopy }) {
  return (
    <div className="grid gap-3">
      <div className="grid gap-2 rounded-lg bg-warning-soft px-5 py-4">
        <strong>{t.shownOnce}</strong>
        <Copyable text={made.key} label={t.copyKey} testId="set-up-key" t={t} />
        <strong className="mt-2">{t.useIt}</strong>
        <span className="text-sm">{t.useHint}</span>
        <Copyable text={setUpCommand(made.key, origin)} label={t.copyCommand} testId="set-up-command" t={t} />
        <span className="text-sm text-warning">{t.vault}</span>
      </div>
      <div className="flex justify-end">
        <Button type="button" onClick={close}>
          {t.close}
        </Button>
      </div>
    </div>
  );
}

type NumberProps = { name: string; label: string; hint: string; min: number; max: number; value: number };

/** A whole number within min and max, with its default and a hint under it. */
function NumberField({ name, label, hint, min, max, value }: NumberProps) {
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.8125rem] font-medium">{label}</span>
      <Input name={name} type="number" required min={min} max={max} step={1} defaultValue={value} className="w-32 font-mono" />
      <span className="text-data text-muted-foreground">{hint}</span>
    </label>
  );
}

type FormProps = {
  orgs: Org[];
  error: string | null;
  pending: boolean;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
  t: SetUpKeysCopy;
};

/** The form of a new key; a refusal of the hub is shown above its buttons. */
export function NewKeyForm({ orgs, error, pending, onSubmit, onCancel, t }: FormProps) {
  return (
    <form className="grid gap-4" onSubmit={onSubmit}>
      <p className="text-sm text-muted-foreground">{t.newIntro}</p>
      <label className="grid gap-1.5">
        <span className="text-[0.8125rem] font-medium">{t.name}</span>
        <Input name="name" required maxLength={64} />
        <span className="text-data text-muted-foreground">{t.nameHint}</span>
      </label>
      {orgs.length > 0 && <OwnerField orgs={orgs} t={t} />}
      <NumberField name="days" label={t.days} hint={t.daysHint} min={1} max={90} value={30} />
      <NumberField name="maxStations" label={t.maxStations} hint={t.maxStationsHint} min={1} max={1000} value={50} />
      {error && (
        <p role="alert" className="text-destructive">
          {t.failed} {error}
        </p>
      )}
      <FormButtons cancel={t.cancel} onCancel={onCancel} submit={t.make} pending={pending} />
    </form>
  );
}

/** Makes the key the form describes; the key or the refusal comes back through the setters. */
async function makeFrom(form: HTMLFormElement, setMade: (m: MadeKey) => void, setError: (e: string) => void, setPending: (p: boolean) => void) {
  const f = new FormData(form);
  setPending(true);
  const r = await makeKey({
    name: String(f.get("name") ?? ""),
    orgId: String(f.get("orgId") ?? ""),
    expiresInDays: Number(f.get("days")),
    maxStations: Number(f.get("maxStations")),
  });
  setPending(false);
  if (r.ok) {
    setMade(r.value);
  } else {
    setError(r.error);
  }
}

/** The dialog that makes a set-up key and then shows it once; `origin` is the address the command points the machines to. */
export function NewSetUpKey({ open, onClose, orgs, origin, t }: { open: boolean; onClose: () => void; orgs: Org[]; origin: string; t: SetUpKeysCopy }) {
  const [made, setMade] = useState<MadeKey | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const close = () => {
    setMade(null);
    setError(null);
    onClose();
  };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await makeFrom(e.currentTarget, setMade, setError, setPending);
  }
  return (
    <Dialog open={open} onClose={close} labelledBy="new-key-h">
      <DialogTitle id="new-key-h">{made ? fill(t.madeTitle, { name: made.name }) : t.newTitle}</DialogTitle>
      {made ? (
        <MadeKeyView made={made} origin={origin} close={close} t={t} />
      ) : (
        <NewKeyForm orgs={orgs} error={error} pending={pending} onSubmit={submit} onCancel={close} t={t} />
      )}
    </Dialog>
  );
}
