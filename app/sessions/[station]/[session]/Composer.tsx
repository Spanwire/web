// The composer of a driven session's tab (#222, #239, #268): one place to write to the session, drawn as the Claude app's bar (#284): +
// (the mode and the model), the field, the microphone and the round send arrow; while the session works the field queues the prompt into
// its running turn and a round stop button cancels the turn. Messages from other agents come in through Spanwire and show in the
// conversation, marked. Return sends, Shift+Return and ⌘+Return (Ctrl+Return off the Mac) make a new line; on a touch device without a
// hardware keyboard Return is a new line and the send arrow sends (#303, components/composer-keys.ts). While the station is offline
// nothing can go in, and it says so. Where the session's agent takes images (#299), they go in with a button, by pasting or by dropping.
import { ComposerPrimitive, useAui, useAuiState } from "@assistant-ui/react";
import { isSlashCommand } from "@/lib/slash";
import { useCallback, useState, type FormEvent, type ReactNode } from "react";
import type { DrivenView } from "@/client/types";
import { fill } from "@/components/fill";
import { cn } from "@/lib/utils";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { useReturnKeys, useSendHint } from "@/components/composer-keys";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { SessionCopy } from "./copy";
import { AddImages, ComposerImages, useComposerImages } from "./ComposerImages";
import { useDictation } from "./dictation";
import { isTooLarge, promptOf, type PromptBlock } from "./prompt";
import { isWorking } from "./use-session-thread";

type Props = {
  session: DrivenView;
  name: string;
  maxText: number;
  settings: ReactNode;
  /** Sends the prompt; true once the session took it, so the field empties. */
  onSend: (prompt: PromptBlock[]) => Promise<boolean>;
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

type TextProps = { placeholder: string; off: boolean; note: string | undefined; maxText: number };

/**
 * The prompt's field: one line that grows with the text, up to a part of the screen. One line is as tall as the round buttons (7 + 22 + 7 =
 * 36 px), so the text sits on their centre line, as in the Claude app; longer text grows upwards and the buttons stay at the foot.
 * assistant-ui keeps its text; the page's own form sends it, so a prompt goes into a running turn too (the station queues it there).
 */
function ComposerText({ placeholder, off, note, maxText }: TextProps) {
  const keys = useReturnKeys();
  return (
    <ComposerPrimitive.Input
      id="composer-text"
      rows={1}
      className="max-h-[40vh] min-h-9 flex-1 resize-none rounded-none border-0 bg-transparent py-[7px] pr-1 pl-1.5 text-[15px] leading-[22px] shadow-none [field-sizing:content] outline-none placeholder:text-muted-foreground disabled:opacity-50"
      disabled={off}
      maxLength={maxText}
      placeholder={placeholder}
      submitMode="none"
      {...keys}
      aria-describedby={note}
    />
  );
}

/** Why a slash command isn't sent: off on the machine (only its owner can change that) or off in the station's settings. */
const slashText = (session: DrivenView, t: SessionCopy) => (session.slashCommandsOffOnMachine ? t.slashRefusedMachine : t.slashRefused);

/** The ids of the notes that say why a prompt isn't sent. */
const SLASH_NOTE = "composer-slash";
const LARGE_NOTE = "composer-large";

const ROUND = "size-9 shrink-0 rounded-full";
/** An icon on the round buttons' centre line, not on a text baseline (.icon-middle is unlayered, so it takes `!`). */
const CENTRED = "self-center! transform-none!";

/** The + at the start of the bar: the session's mode and model. The shared popover has no padding (the bell lays its rows edge to edge), so this one pads its own. */
function PlusMenu({ settings, t }: { settings: ReactNode; t: SessionCopy }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className={ROUND} aria-label={t.settings}>
          <Icon icon={ACTION_ICONS.add} className={CENTRED} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="w-64 p-3.5">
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
  images: number;
  working: boolean;
  off: boolean;
  refused: boolean;
  dictation: Dictation;
  onStop: () => Promise<void>;
  t: SessionCopy;
};

/** The bar's end: the microphone while the field has no text or it listens, the round stop while it works, the round send arrow when there is something to send. */
function BarButtons({ text, images, working, off, refused, dictation, onStop, t }: ButtonsProps) {
  const noText = !text.trim();
  const empty = noText && images === 0;
  const hint = useSendHint(t);
  const [stopping, setStopping] = useState(false);
  const stop = () => {
    setStopping(true);
    const done = () => setStopping(false);
    onStop().then(done, done);
  };
  return (
    <>
      {(noText || dictation.listening) && <Mic dictation={dictation} off={off} t={t} />}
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

type NotesProps = { slash: string | null; tooLarge: boolean; dictationError: string | null; offline: string | null; t: SessionCopy };

/** Under the bar: why a slash command or too large a prompt isn't sent, why dictation stopped, and that nothing goes in while the station is offline. */
function Notes({ slash, tooLarge, dictationError, offline, t }: NotesProps) {
  return (
    <>
      {slash && (
        <p id={SLASH_NOTE} className="px-3 text-sm text-destructive">
          {slash}
        </p>
      )}
      {tooLarge && (
        <p id={LARGE_NOTE} className="px-3 text-sm text-destructive">
          {t.promptTooLarge}
        </p>
      )}
      {dictationError && <p className="px-3 text-[12px] text-destructive">{fill(t.dictationFailed, { reason: dictationError })}</p>}
      {offline && <p className="px-3 text-[12px] text-muted-foreground">{fill(t.composerOffline, { station: offline })}</p>}
    </>
  );
}

/** What the composer holds: the text, the images, both as a prompt, and why it isn't sent (`refused`) or can't be yet (`ready`). */
function useDraft(session: DrivenView, t: SessionCopy) {
  const { text, add, clear } = useComposerText();
  const images = useComposerImages(t);
  const prompt = promptOf(text.trim(), images.urls);
  // A station with slash commands off refuses them: say so, and where they were turned off, before sending.
  const slash = !session.allowSlashCommands && isSlashCommand(text) ? slashText(session, t) : null;
  const tooLarge = isTooLarge(prompt);
  const ready = prompt.length > 0 && images.ready && !tooLarge && slash === null;
  const empty = () => {
    clear();
    images.clear();
  };
  return { text, add, prompt, count: images.count, slash, tooLarge, ready, empty };
}

/** The id of the note under the bar that says why the prompt isn't sent. */
function noteOf({ slash, tooLarge }: { slash: string | null; tooLarge: boolean }) {
  if (slash !== null) {
    return SLASH_NOTE;
  }
  return tooLarge ? LARGE_NOTE : undefined;
}

/** The composer, at the foot of the conversation. */
export function Composer({ session, name, maxText, settings, onSend, onStop, t }: Props) {
  const draft = useDraft(session, t);
  const { text, count } = draft;
  const off = !session.stationOnline;
  const working = isWorking(session);
  const placeholder = working ? t.queuePlaceholder : fill(t.composerPlaceholder, { name });
  const dictation = useDictation(draft.add);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (draft.ready) {
      onSend(draft.prompt).then(
        sent => sent && draft.empty(),
        () => {},
      );
    }
  };
  return (
    <div className="grid gap-1.5">
      <form
        aria-label={t.composer}
        className="grid rounded-[26px] border border-border bg-card p-1.5 shadow-sm group-data-[dragging=true]/drop:border-ring group-data-[dragging=true]/drop:bg-accent focus-within:border-ring"
        onSubmit={submit}
      >
        <label htmlFor="composer-text" className="sr-only">
          {t.composer}
        </label>
        <ComposerImages count={count} t={t} />
        <div className="flex items-end gap-1">
          <PlusMenu settings={settings} t={t} />
          {session.promptCapabilities.image && <AddImages className={ROUND} icon={CENTRED} off={off} t={t} />}
          <ComposerText placeholder={placeholder} off={off} note={noteOf(draft)} maxText={maxText} />
          <BarButtons text={text} images={count} working={working} off={off} refused={!draft.ready} dictation={dictation} onStop={onStop} t={t} />
        </div>
      </form>
      <Notes slash={draft.slash} tooLarge={draft.tooLarge} dictationError={dictation.error} offline={off ? session.station : null} t={t} />
    </div>
  );
}
