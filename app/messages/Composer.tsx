// The chat's composer (#239): the text, a workspace when the recipients share several with the person, and Send. Return sends, Shift+Return
// and ⌘+Return (Ctrl+Return off the Mac) make a new line; on a touch device without a hardware keyboard Return is a new line and Send sends
// (#303, components/composer-keys.ts). Sending goes through send_message as the person (actions.ts).
import { useState, type ReactNode } from "react";
import type { Party } from "@/client/types";
import { useReturnKeys, useSendHint } from "@/components/composer-keys";
import type { Copy } from "@/components/copy";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { sendChat } from "./messages";
import { useHydrated } from "./hydrated";

type Props = {
  to: Party[];
  workspaces: { id: string; name: string }[];
  label: string;
  maxText: number;
  onSent: (text: string) => void;
  t: Copy["chat"];
};

/** The workspace to send in, asked only when the recipients share more than one with the person. */
function WorkspacePick({ workspaces, value, onChange, t }: { workspaces: Props["workspaces"]; value: string; onChange: (v: string) => void; t: Copy["chat"] }) {
  if (workspaces.length < 2) {
    return null;
  }
  return (
    <label className="flex items-center gap-2 text-[12px] text-muted-foreground">
      {t.workspace}
      <NativeSelect value={value} onChange={e => onChange(e.target.value)} className="h-7 w-auto py-0 text-[12px]">
        {workspaces.map(w => (
          <NativeSelectOption key={w.id} value={w.id}>
            {w.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  );
}

/** Sends the text to the recipients, in the chosen workspace; says why it didn't go, and hands a sent line on. */
function useSend({ to, workspaces, onSent }: Props) {
  const [workspace, setWorkspace] = useState(workspaces[0]?.id ?? "");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function send(text: string): Promise<boolean> {
    setPending(true);
    const r = await sendChat({ to, text, ...(workspaces.length > 1 && { workspace }) });
    setPending(false);
    setError(r.ok ? "" : r.error);
    if (r.ok) {
      onSent(text);
    }
    return r.ok;
  }
  return { workspace, setWorkspace, error, pending, send };
}

/** The composer's bottom line: what it asks besides the text, the send hint, and Send. */
function ComposerBar({ ready, pending, t, children }: { ready: boolean; pending: boolean; t: Copy["chat"]; children: ReactNode }) {
  const hint = useSendHint(t);
  return (
    <div className="flex flex-wrap items-center gap-3">
      {children}
      {hint && <span className="text-[11px] text-faint max-nav:hidden">{hint}</span>}
      <Button type="submit" size="sm" disabled={!ready} className="ml-auto">
        <Icon icon={ACTION_ICONS.send} />
        {pending ? t.sending : t.send}
      </Button>
    </div>
  );
}

/** The composer pinned under a thread (or a new message's To field). */
export function Composer(props: Props) {
  const { to, workspaces, label, maxText, t } = props;
  const [text, setText] = useState("");
  const s = useSend(props);
  const keys = useReturnKeys();
  const hydrated = useHydrated();
  const ready = hydrated && to.length > 0 && text.trim().length > 0 && !s.pending;
  async function send() {
    if (ready && (await s.send(text))) {
      setText("");
    }
  }
  return (
    <form
      className="grid gap-1.5 border-t border-border bg-card p-3 pb-[calc(0.75rem+var(--safe-bottom))]"
      onSubmit={async e => {
        e.preventDefault();
        await send();
      }}
    >
      <Textarea
        aria-label={label}
        placeholder={t.composerPlaceholder}
        value={text}
        maxLength={maxText}
        rows={2}
        onChange={e => setText(e.target.value)}
        {...keys}
        disabled={!hydrated}
        className="max-h-48 min-h-14 resize-none"
        data-testid="composer"
      />
      {s.error && (
        <p role="alert" className="text-[12px] text-destructive">
          {s.error}
        </p>
      )}
      <ComposerBar ready={ready} pending={s.pending} t={t}>
        <WorkspacePick workspaces={workspaces} value={s.workspace} onChange={s.setWorkspace} t={t} />
      </ComposerBar>
    </form>
  );
}
