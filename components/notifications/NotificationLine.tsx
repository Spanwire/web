// One notification, in the bell and on the full page: its tone (icon and word), its sentence linking to what it is about, the failure's
// own words below, and when. An unread one is marked with a dot and the word.
import Link from "@/components/Link";
import type { Notification } from "@/client/types";
import { Icon, TONE_ICONS } from "@/components/icons";
import { cn } from "@/lib/utils";
import { detailBelow, headline, type NotificationsCopy } from "./text";

const TONE_LOOK: Record<Notification["tone"], string> = {
  done: "text-success",
  failed: "text-destructive",
  attention: "text-warning",
  info: "text-muted-foreground",
};

type LineProps = { n: Notification; t: NotificationsCopy; when: string; unread: boolean; onFollow?: () => void; compact?: boolean };

/** One notification as a row: the whole row links to what it is about. */
export function NotificationLine({ n, t, when, unread, onFollow, compact = false }: LineProps) {
  const detail = detailBelow(t, n);
  return (
    <Link
      href={n.path}
      onClick={onFollow}
      data-testid="notification"
      data-kind={n.kind}
      data-unread={unread}
      className={cn("grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2.5 gap-y-0.5 hover:bg-muted", compact ? "px-3.5 py-2.5" : "px-4 py-3")}
    >
      <span className={TONE_LOOK[n.tone]}>
        <Icon icon={TONE_ICONS[n.tone]} />
        <span className="sr-only">{`${t.tones[n.tone]}: `}</span>
      </span>
      <span className={cn("text-sm", unread && "font-medium")}>{headline(t, n)}</span>
      {detail && <span className={cn("col-start-2 text-data break-words text-muted-foreground", compact && "line-clamp-2")}>{detail}</span>}
      <span className="col-start-2 flex items-baseline gap-2 tabular-nums text-label text-faint">
        <time dateTime={n.createdAt}>{when}</time>
        {unread && (
          <span className="inline-flex items-baseline gap-1 text-warning">
            <span aria-hidden="true" className="icon-middle size-1.5 rounded-full bg-current" />
            {t.unread}
          </span>
        )}
      </span>
    </Link>
  );
}
