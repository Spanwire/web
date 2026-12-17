// The chat's composer (#239): the text, a workspace when the recipients share several with the person, and Send; Ctrl+Enter (⌘+Enter on
// a Mac) sends, Enter is a new line. Sending goes through send_message as the person (actions.ts).
import { useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import type { Party } from "@/client/types";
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

/** Whether the reader is on a Mac, where ⌘ takes Ctrl's place; known only after hydration. */
function useMac(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => /Mac|iPhone|iPad/.test(navigator.platform),
    () => false,
  );
}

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
function ComposerBar({ mac, ready, pending, t, children }: { mac: boolean; ready: boolean; pending: boolean; t: Copy["chat"]; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {children}
      <span className="text-[11px] text-faint max-nav:hidden">{mac ? t.sendHintMac : t.sendHint}</span>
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
  const mac = useMac();
  const hydrated = useHydrated();
  const ready = hydrated && to.length > 0 && text.trim().length > 0 && !s.pending;
  async function send() {
    if (ready && (await s.send(text))) {
      setText("");
    }
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  };
  return (
    <form
      className="grid gap-1.5 border-t border-border bg-card p-3"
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
        onKeyDown={onKey}
        disabled={!hydrated}
        className="max-h-48 min-h-14 resize-none"
        data-testid="composer"
      />
      {s.error && (
        <p role="alert" className="text-[12px] text-destructive">
          {s.error}
        </p>
      )}
      <ComposerBar mac={mac} ready={ready} pending={s.pending} t={t}>
        <WorkspacePick workspaces={workspaces} value={s.workspace} onChange={s.setWorkspace} t={t} />
      </ComposerBar>
    </form>
  );
}
