// The images of a prompt still being written (Spanwire #299), drawn with assistant-ui's attachment primitives: the button that picks them,
// and a thumbnail of each over the field, which can be removed. Pasting into the field and dropping on the page add them too.
import { AttachmentPrimitive, ComposerPrimitive, useAui, useAuiEvent, useAuiState } from "@assistant-ui/react";
import { fill } from "@/components/fill";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { useToast } from "@/components/shell/Toasts";
import { Button } from "@/components/ui/button";
import type { SessionCopy } from "./copy";
import { imagesOf } from "./image-attachments";

/** The images added to the prompt, and `clear`, once it is sent. One that can't be added is said, and doesn't stay. */
export function useComposerImages(t: SessionCopy) {
  const aui = useAui();
  const say = useToast();
  const attachments = useAuiState(s => s.composer.attachments);
  useAuiEvent("composer.attachmentAddError", e => {
    say(false, e.reason === "not-accepted" ? t.imageWrongType : t.imageUnreadable);
    if (e.attachmentId) {
      aui.composer.attachment({ id: e.attachmentId }).remove();
    }
  });
  const clear = () => {
    aui.composer.clearAttachments().catch(() => undefined);
  };
  return { ...imagesOf(attachments), count: attachments.length, clear };
}

/** The button that picks images from the device; assistant-ui opens the file dialog. */
export function AddImages({ className, icon, off, t }: { className: string; icon: string; off: boolean; t: SessionCopy }) {
  return (
    <ComposerPrimitive.AddAttachment asChild>
      <Button type="button" variant="ghost" size="icon" className={className} disabled={off} aria-label={t.addImages} title={t.addImages}>
        <Icon icon={ACTION_ICONS.addImage} className={icon} />
      </Button>
    </ComposerPrimitive.AddAttachment>
  );
}

/** One image added: its thumbnail, once it is ready, and the button that takes it out again. */
function Thumbnail({ t }: { t: SessionCopy }) {
  const name = useAuiState(s => s.attachment.name);
  const url = useAuiState(s => imagesOf([s.attachment]).urls[0]);
  return (
    <AttachmentPrimitive.Root asChild>
      <li className="relative size-16" data-testid="composer-image">
        {url ? (
          <img src={url} alt={name} className="size-full rounded-xl border border-border object-cover" />
        ) : (
          <span className="grid size-full place-items-center rounded-xl border border-border bg-muted text-label text-muted-foreground">
            {t.imagePreparing}
          </span>
        )}
        <AttachmentPrimitive.Remove asChild>
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="absolute -top-2 -right-2 size-7 rounded-full border border-border"
            aria-label={fill(t.removeImage, { name })}
            onClick={() => document.getElementById("composer-text")?.focus()}
          >
            <Icon icon={ACTION_ICONS.close} className="self-center! transform-none!" />
          </Button>
        </AttachmentPrimitive.Remove>
      </li>
    </AttachmentPrimitive.Root>
  );
}

/** The images added so far, over the field; how many there are is read out as it changes. */
export function ComposerImages({ count, t }: { count: number; t: SessionCopy }) {
  const said = count === 1 ? t.oneImage : fill(t.manyImages, { n: String(count) });
  return (
    <>
      <p className="sr-only" aria-live="polite">
        {count > 0 && said}
      </p>
      {count > 0 && (
        <ul aria-label={t.images} className="flex flex-wrap gap-3 px-2 pt-2 pb-1">
          <ComposerPrimitive.Attachments>{() => <Thumbnail t={t} />}</ComposerPrimitive.Attachments>
        </ul>
      )}
    </>
  );
}
