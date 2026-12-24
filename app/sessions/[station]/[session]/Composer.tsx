// The composer of a driven session's tab (#222, #239, #268): one place to write to the session, drawn as the Claude app's bar (#284): +
// (the mode and the model), the field, the microphone and the round send arrow; while the session works the field queues the prompt into
// its running turn and a round stop button cancels the turn. Messages from other agents come in through Spanwire and show in the
// conversation, marked. Return sends, Shift+Return and ⌘+Return (Ctrl+Return off the Mac) make a new line; on a touch device without a
// hardware keyboard Return is a new line and the send arrow sends (#303, composer-keys.ts). While the station is offline nothing can go in,
// and it says so.
import { ComposerPrimitive, useAui, useAuiState } from "@assistant-ui/react";
import { isSlashCommand } from "@/lib/slash";
import { useCallback, useState, type FormEvent, type ReactNode } from "react";
import type { DrivenView } from "@/client/types";
import { fill } from "@/components/fill";
import { cn } from "@/lib/utils";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { SessionCopy } from "./copy";
import { onReturn, useMac, useTouchOnly } from "./composer-keys";
import { useDictation } from "./dictation";
import { isWorking } from "./use-session-thread";

type Props = {
  session: DrivenView;
  name: string;
  maxText: number;
  settings: ReactNode;
  /** Sends the prompt; true once the session took it, so the field empties. */
  onSend: (text: string) => Promise<boolean>;
  onStop: () => Promise<void>;
  t: SessionCopy;
};

/** The composer's text, as assistant-ui keeps it, and a dictated phrase put after it, a space between. */
function useComposerText() {
  const aui = useAui();
  const text = useAuiState(s => s.composer.text);
  const add = useCallback(
    (more: string) => {
      const x = aui.composer.getState().text;
      aui.composer.setText(x.trim() ? `${x.trimEnd()} ${more}` : more);
    },
    [aui],
  );
  const clear = useCallback(() => aui.composer.setText(""), [aui]);
  return { text, add, clear };
}

type TextProps = { placeholder: string; off: boolean; slash: boolean; maxText: number };

/**
 * The prompt's field: one line that grows with the text, up to a part of the screen. One line is as tall as the round buttons (7 + 22 + 7 =
 * 36 px), so the text sits on their centre line, as in the Claude app; longer text grows upwards and the buttons stay at the foot.
 * assistant-ui keeps its text; the page's own form sends it, so a prompt goes into a running turn too (the station queues it there).
 */
function ComposerText({ placeholder, off, slash, maxText }: TextProps) {
  const touch = useTouchOnly();
  return (
    <ComposerPrimitive.Input
      id="composer-text"
      rows={1}
      className="max-h-[40vh] min-h-9 flex-1 resize-none rounded-none border-0 bg-transparent py-[7px] pr-1 pl-1.5 text-[15px] leading-[22px] shadow-none [field-sizing:content] outline-none placeholder:text-muted-foreground disabled:opacity-50"
      disabled={off}
      maxLength={maxText}
      placeholder={placeholder}
      submitMode="none"
      onKeyDown={onReturn(touch)}
      aria-describedby={slash ? "composer-slash" : undefined}
      aria-keyshortcuts={touch ? undefined : "Enter"}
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

type ButtonsProps = { text: string; working: boolean; off: boolean; refused: boolean; dictation: Dictation; onStop: () => Promise<void>; t: SessionCopy };

/** The send arrow's hint: the keys, where there is a hardware keyboard. */
function useSendHint(t: SessionCopy): string | undefined {
  const touch = useTouchOnly();
  const mac = useMac();
  if (touch) {
    return undefined;
  }
  return mac ? t.sendHintMac : t.sendHint;
}

/** The bar's end: the microphone while the field is empty or it listens, the round stop while it works, the round send arrow when there is something to send. */
function BarButtons({ text, working, off, refused, dictation, onStop, t }: ButtonsProps) {
  const empty = !text.trim();
  const hint = useSendHint(t);
  const [stopping, setStopping] = useState(false);
  const stop = () => {
    setStopping(true);
    const done = () => setStopping(false);
    onStop().then(done, done);
  };
  return (
    <>
      {(empty || dictation.listening) && <Mic dictation={dictation} off={off} t={t} />}
      {working && (
        <Button type="button" variant="secondary" size="icon" className={ROUND} disabled={stopping} aria-label={t.cancel} onClick={stop}>
          <Icon icon={ACTION_ICONS.stop} className={cn(CENTRED, "fill-current")} />
        </Button>
      )}
      {(!working || !empty) && (
        <Button type="submit" size="icon" className={ROUND} title={hint} aria-label={t.send} disabled={off || empty || refused}>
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

/** The composer, at the foot of the conversation. */
export function Composer({ session, name, maxText, settings, onSend, onStop, t }: Props) {
  const { text, add, clear } = useComposerText();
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
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          if (!slash && text.trim()) {
            onSend(text.trim()).then(
              sent => sent && clear(),
              () => {},
            );
          }
        }}
      >
        <label htmlFor="composer-text" className="sr-only">
          {t.composer}
        </label>
        <PlusMenu settings={settings} t={t} />
        <ComposerText placeholder={placeholder} off={off} slash={slash !== null} maxText={maxText} />
        <BarButtons text={text} working={working} off={off} refused={slash !== null} dictation={dictation} onStop={onStop} t={t} />
      </form>
      <Notes slash={slash} dictationError={dictation.error} offline={off ? session.station : null} t={t} />
    </div>
  );
}
