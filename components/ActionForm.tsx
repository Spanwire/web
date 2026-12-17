// A form over one server action: its fields come from the page, its answer is shown under it (a note, an error, or a secret shown once).
// With `confirm`, the first press asks again with that text, so a destructive action takes two deliberate presses.
import { useActionState, useState, type ReactNode } from "react";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** What a server action answers: a note or a secret shown once, an error, or nothing yet. */
export type ActionResult = { ok: true; note?: string; secret?: string } | { ok: false; error: string } | null;
/** A server action as a form calls it, with the previous answer and the form's fields. */
export type FormAction = (prev: ActionResult, form: FormData) => Promise<ActionResult>;

/** What the form needs: its action and button, its fields, and the words for a refusal, a confirmation and a secret. */
export type ActionFormProps = {
  action: FormAction;
  submit: string;
  /** An action from the icon map, by name: a server page can't hand a client component the icon itself. */
  icon?: keyof typeof ACTION_ICONS;
  children?: ReactNode;
  failed: string;
  confirm?: string;
  cancel?: string;
  secretNote?: string;
  danger?: boolean;
  className?: string;
};

type ButtonsProps = {
  label: ReactNode;
  confirm?: string;
  cancel?: string;
  danger?: boolean;
  asking: boolean;
  setAsking: (asking: boolean) => void;
  pending: boolean;
};

/** The submit button, or with `confirm` first a button that asks, then the question with the real button and a way back. */
function Buttons({ label, confirm, cancel, danger, asking, setAsking, pending }: ButtonsProps) {
  if (confirm && !asking) {
    return (
      <Button type="button" variant={danger ? "destructive" : "secondary"} onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  }
  return (
    <span className={cn("flex flex-wrap items-baseline gap-2", confirm && "rounded-md bg-muted px-2 py-1.5")}>
      {confirm && <span className="text-data">{confirm}</span>}
      <Button disabled={pending} variant={danger ? "destructive" : "default"}>
        {label}
      </Button>
      {confirm && (
        <Button type="button" variant="ghost" onClick={() => setAsking(false)}>
          {cancel}
        </Button>
      )}
    </span>
  );
}

/** The action's answer under the form: the refusal as an alert, a note, or a secret with what to do with it, announced as they come. */
function Answer({ result, failed, secretNote }: { result: ActionResult; failed: string; secretNote?: string }) {
  if (!result) {
    return null;
  }
  if (!result.ok) {
    return (
      <p role="alert" className="text-data text-destructive">
        {failed} {result.error}
      </p>
    );
  }
  return (
    <>
      {result.note && <output className="block text-data text-success">{result.note}</output>}
      {result.secret && (
        <output className="grid gap-1.5 rounded-md border border-warning bg-warning-soft p-3">
          {secretNote && <span className="block text-data text-foreground">{secretNote}</span>}
          <code className="block rounded-sm bg-card p-2 font-mono text-data break-all" data-testid="secret">
            {result.secret}
          </code>
        </output>
      )}
    </>
  );
}

/** A form over one server action, with its answer under it. */
export function ActionForm({
  action,
  submit,
  icon,
  children,
  failed,
  confirm,
  cancel,
  secretNote,
  danger,
  className = "flex flex-wrap items-end gap-3",
}: ActionFormProps) {
  const [result, run, pending] = useActionState(action, null);
  const [asking, setAsking] = useState(false);
  const label = (
    <>
      {icon && <Icon icon={ACTION_ICONS[icon]} />}
      {submit}
    </>
  );
  return (
    <div className="grid gap-2">
      <form action={run} className={className} onSubmit={() => setAsking(false)}>
        {children}
        <Buttons label={label} confirm={confirm} cancel={cancel} danger={danger} asking={asking} setAsking={setAsking} pending={pending} />
      </form>
      <Answer result={result} failed={failed} secretNote={secretNote} />
    </div>
  );
}
