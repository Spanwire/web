// The bell in the top bar (ADR 0053): the unread count, and on opening the newest notifications, each linking to what it is about, and
// a link to all of them. What it shows and does is the shell's (bell.ts).
import Link from "@/components/Link";
import { useDates } from "next-app-kit-ui";
import type { Notification } from "@/client/types";
import type { Bell } from "./bell";
import { fill } from "@/components/fill";
import { Icon, NAV_ICONS } from "@/components/icons";
import { NotificationLine } from "@/components/notifications/NotificationLine";
import type { NotificationsCopy } from "@/components/notifications/text";
import { TOOL_BADGE, TOOL_BUTTON, TOOL_ICON } from "./tool";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** The button: the bell, and the unread count on its corner while there is one. */
function BellButton({ unread, t }: { unread: number; t: NotificationsCopy }) {
  return (
    <PopoverTrigger aria-label={unread ? fill(t.bellUnread, { n: unread }) : t.bell} data-testid="bell" className={TOOL_BUTTON}>
      <Icon icon={NAV_ICONS.notifications} className={TOOL_ICON} />
      {unread > 0 && (
        <span aria-hidden="true" className={TOOL_BADGE}>
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </PopoverTrigger>
  );
}

type ListProps = { recent: Notification[]; wasUnread: Set<number>; t: NotificationsCopy; close: () => void };

/** The newest notifications in the bell; those unread when it opened keep their mark while it is open. */
function BellList({ recent, wasUnread, t, close }: ListProps) {
  const time = useDates("short");
  if (!recent.length) {
    return <p className="px-3.5 py-4 text-sm text-muted-foreground">{t.none}</p>;
  }
  return (
    <ul className="grid">
      {recent.map(n => (
        <li key={n.id} className="border-b border-border last:border-b-0">
          <NotificationLine n={n} t={t} when={time(n.createdAt)} unread={wasUnread.has(n.id)} onFollow={close} compact />
        </li>
      ))}
    </ul>
  );
}

/** The bell and its list of the newest notifications. */
export function NotificationBell({ bell, t }: { bell: Bell; t: NotificationsCopy }) {
  const { state, open, setOpen, wasUnread, onOpenChange } = bell;
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <BellButton unread={state.unread} t={t} />
      <PopoverContent aria-label={t.bell}>
        <div className="flex items-baseline gap-3 border-b border-border px-3.5 py-2.5">
          <h2 className="text-sm font-semibold">{t.recent}</h2>
          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="ml-auto tabular-nums text-label text-muted-foreground hover:text-foreground hover:underline"
          >
            {t.all}
          </Link>
        </div>
        <BellList recent={state.recent} wasUnread={wasUnread} t={t} close={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
