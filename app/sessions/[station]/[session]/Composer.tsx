// The composer of a driven session's tab (#222, #239, #268): one place to write to the session, drawn as the Claude app's bar (#284): +
// (the mode and the model), the field, the microphone and the round send arrow; while the session works the field queues the prompt into
// its running turn and a round stop button cancels the turn. Messages from other agents come in through Spanwire and show in the
// conversation, marked. Ctrl+Enter (⌘+Enter) sends. While the station is offline nothing can go in, and it says so.
import { isSlashCommand } from "@/lib/slash";
import { useCallback, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import type { DrivenView } from "@/client/types";
import { fill } from "@/components/fill";
import { cn } from "@/lib/utils";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { useToast } from "@/components/shell/Toasts";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { cancel, prompt } from "./actions";
import type { SessionCopy } from "./copy";
import { useDictation } from "./dictation";

type Props = { at: { station: string; session: string }; session: DrivenView; name: string; maxText: number; settings: ReactNode; t: SessionCopy };

type Result = { ok: true } | { ok: false; error: string };

/** Puts a dictated phrase after what is written, a space between. */
const useAppend = (setText: (f: (x: string) => string) => void) =>
  useCallback((more: string) => setText(x => (x.trim() ? `${x.trimEnd()} ${more}` : more)), [setText]);

/** The composer's text, a dictated phrase put after it (a space between), and its two actions, each saying how it went. */
function useComposer(at: Props["at"], t: SessionCopy) {
  const say = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<Result>, done: string, after: () => void) {
    setBusy(true);
    const r = await action();
    setBusy(false);
    if (!r.ok) {
      say(false, `${t.failed} ${r.error}`);
      return;
    }
    after();
    say(true, done);
  }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    return run(
      () => prompt({ ...at, text }),
      t.sent,
      () => setText(""),
    );
  };
  const stopTurn = () =>
    run(
      () => cancel(at),
      t.cancelled,
      () => {},
    );
  return { text, setText, add: useAppend(setText), busy, submit, stopTurn };
}

/** Ctrl+Enter (⌘+Enter on a Mac) sends the form; Enter alone is a new line. */
function sendOnCtrlEnter(e: KeyboardEvent<HTMLTextAreaElement>) {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    e.currentTarget.form?.requestSubmit();
  }
}

type TextProps = { text: string; setText: (x: string) => void; placeholder: string; off: boolean; slash: boolean; maxText: number };

/**
 * The prompt's field: one line that grows with the text, up to a part of the screen. One line is as tall as the round buttons (7 + 22 + 7 =
 * 36 px), so the text sits on their centre line, as in the Claude app; longer text grows upwards and the buttons stay at the foot.
 */
function ComposerText({ text, setText, placeholder, off, slash, maxText }: TextProps) {
  return (
    <Textarea
      id="composer-text"
      rows={1}
      className="max-h-[40vh] min-h-9 flex-1 resize-none rounded-none border-0 bg-transparent py-[7px] pr-1 pl-1.5 text-[15px] leading-[22px] shadow-none [field-sizing:content] focus-visible:outline-none dark:bg-transparent"
      required
      disabled={off}
      maxLength={maxText}
      placeholder={placeholder}
      value={text}
      aria-describedby={slash ? "composer-slash" : undefined}
      aria-keyshortcuts="Control+Enter Meta+Enter"
      onChange={e => setText(e.target.value)}
      onKeyDown={sendOnCtrlEnter}
    />
  );
}

/** Why a slash command isn't sent: off on the machine (only its owner can change that) or off in the station's settings. */
const slashText = (session: DrivenView, t: SessionCopy) => (session.slashCommandsOffOnMachine ? t.slashRefusedMachine : t.slashRefused);

const ROUND = "size-9 shrink-0 rounded-full";
/** An icon on the round buttons' centre line, not on a text baseline (.icon-middle is unlayered, so it takes `!`). */
const CENTRED = "self-center! transform-none!";

/** The + at the start of the bar: the session's mode and model. */
function PlusMenu({ settings, t }: { settings: ReactNode; t: SessionCopy }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className={ROUND} aria-label={t.settings}>
          <Icon icon={ACTION_ICONS.add} className={CENTRED} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-64">
        {settings}
      </PopoverContent>
    </Popover>
  );
}

/** The microphone, where the browser can take dictation. */
function Mic({ dictation, off, t }: { dictation: Dictation; off: boolean; t: SessionCopy }) {
  const { supported, listening, toggle } = dictation;
  if (!supported) {
    return null;
  }
  return (
    <Button
      type="button"
      variant={listening ? "secondary" : "ghost"}
      size="icon"
      className={ROUND}
      disabled={off}
      aria-pressed={listening}
      aria-label={listening ? t.stopDictating : t.dictate}
      onClick={toggle}
    >
      <Icon icon={ACTION_ICONS.dictate} className={CENTRED} />
    </Button>
  );
}

type Dictation = ReturnType<typeof useDictation>;

type ButtonsProps = {
  text: string;
  working: boolean;
  off: boolean;
  busy: boolean;
  refused: boolean;
  dictation: Dictation;
  stopTurn: () => void;
  t: SessionCopy;
};

/** The bar's end: the microphone while the field is empty or it listens, the round stop while it works, the round send arrow when there is something to send. */
function BarButtons({ text, working, off, busy, refused, dictation, stopTurn, t }: ButtonsProps) {
  const empty = !text.trim();
  return (
    <>
      {(empty || dictation.listening) && <Mic dictation={dictation} off={off} t={t} />}
      {working && (
        <Button type="button" variant="secondary" size="icon" className={ROUND} disabled={busy} aria-label={t.cancel} onClick={stopTurn}>
          <Icon icon={ACTION_ICONS.stop} className={cn(CENTRED, "fill-current")} />
        </Button>
      )}
      {(!working || !empty) && (
        <Button type="submit" size="icon" className={ROUND} title={t.sendHint} aria-label={t.send} disabled={off || busy || empty || refused}>
          <Icon icon={ACTION_ICONS.submit} className={CENTRED} />
        </Button>
      )}
    </>
  );
}

type NotesProps = { slash: string | null; dictationError: string | null; offline: string | null; t: SessionCopy };

/** Under the bar: why a slash command isn't sent, why dictation stopped, and that nothing goes in while the station is offline. */
function Notes({ slash, dictationError, offline, t }: NotesProps) {
  return (
    <>
      {slash && (
        <p id="composer-slash" className="px-3 text-sm text-destructive">
          {slash}
        </p>
      )}
      {dictationError && <p className="px-3 text-[12px] text-destructive">{fill(t.dictationFailed, { reason: dictationError })}</p>}
      {offline && <p className="px-3 text-[12px] text-muted-foreground">{fill(t.composerOffline, { station: offline })}</p>}
    </>
  );
}

/** Whether the session is in a turn, so a prompt queues into it and the turn can be cancelled. */
const isWorking = (s: DrivenView) => s.stationOnline && (s.status === "busy" || s.status === "working" || s.status === "waiting");

/** The composer, at the foot of the conversation. */
export function Composer({ at, session, name, maxText, settings, t }: Props) {
  const { text, setText, add, busy, submit, stopTurn } = useComposer(at, t);
  const off = !session.stationOnline;
  const working = isWorking(session);
  // A station with slash commands off refuses them: say so, and where they were turned off, before sending.
  const slash = !session.allowSlashCommands && isSlashCommand(text) ? slashText(session, t) : null;
  const placeholder = working ? t.queuePlaceholder : fill(t.composerPlaceholder, { name });
  const dictation = useDictation(add);
  return (
    <div className="grid gap-1.5">
      <form
        aria-label={t.composer}
        className="flex items-end gap-1 rounded-[26px] border border-border bg-card p-1.5 shadow-sm focus-within:border-ring"
        onSubmit={submit}
      >
        <label htmlFor="composer-text" className="sr-only">
          {t.composer}
        </label>
        <PlusMenu settings={settings} t={t} />
        <ComposerText text={text} setText={setText} placeholder={placeholder} off={off} slash={slash !== null} maxText={maxText} />
        <BarButtons text={text} working={working} off={off} busy={busy} refused={slash !== null} dictation={dictation} stopTurn={() => stopTurn()} t={t} />
      </form>
      <Notes slash={slash} dictationError={dictation.error} offline={off ? session.station : null} t={t} />
    </div>
  );
}
