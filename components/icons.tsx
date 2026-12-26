// Spanwire's things and their Lucide icons, one map (conventions: icons). An icon only ever repeats the word beside it, so every icon here is
// drawn aria-hidden; an icon-only control names itself with aria-label. A thing the map doesn't know gets the neutral Package.
import {
  Archive,
  ArchiveRestore,
  Eye,
  EyeOff,
  MessageCircle,
  SquareTerminal,
  SquarePen,
  PinOff,
  Pin,
  Ellipsis,
  Pencil,
  Terminal,
  ArrowRight,
  ArrowUpRight,
  ArrowUp,
  Mic,
  Ban,
  Bell,
  BellOff,
  BellRing,
  Binary,
  Bot,
  Boxes,
  Building2,
  CircleDashed,
  CircleHelp,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  CircleX,
  Copy,
  Database,
  ImagePlus,
  Info,
  KeyRound,
  Languages,
  LayoutGrid,
  ListTodo,
  LogOut,
  Menu,
  Monitor,
  Moon,
  MessagesSquare,
  Package,
  PanelRight,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  Send,
  Server,
  UserCog,
  Square,
  Sun,
  Trash2,
  UserRound,
  X,
  type LucideIcon,
  type LucideProps,
  Settings2,
  TextCursorInput,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** The sidebar's entries and the other places a page can be. */
export const NAV_ICONS = {
  overview: LayoutGrid,
  agents: Bot,
  messages: MessagesSquare,
  stations: Server,
  tokens: KeyRound,
  account: UserCog,
  workspaces: Boxes,
  organizations: Building2,
  notifications: Bell,
  tasks: ListTodo,
} satisfies Record<string, LucideIcon>;

/** What a person does. */
export const ACTION_ICONS = {
  send: Send,
  submit: ArrowUp,
  dictate: Mic,
  rotate: RotateCw,
  revoke: Ban,
  delete: Trash2,
  dismiss: EyeOff,
  undismiss: Eye,
  archive: Archive,
  unarchive: ArchiveRestore,
  pause: Pause,
  resume: Play,
  start: Play,
  stop: Square,
  search: Search,
  menu: Menu,
  details: PanelRight,
  rain: Binary,
  close: X,
  add: Plus,
  addImage: ImagePlus,
  copy: Copy,
  copied: Check,
  refresh: RefreshCw,
  to: ArrowRight,
  external: ArrowUpRight,
  account: UserRound,
  language: Languages,
  signOut: LogOut,
  sortUp: ChevronUp,
  sortDown: ChevronDown,
  expand: ChevronRight,
  collapse: ChevronDown,
  back: ChevronLeft,
  compose: SquarePen,
  help: CircleHelp,
  pin: Pin,
  unpin: PinOff,
  more: Ellipsis,
  settings: Settings2,
  rename: TextCursorInput,
  edit: Pencil,
  install: Terminal,
  notifyOn: BellRing,
  notifyOff: BellOff,
  undo: Undo2,
} satisfies Record<string, LucideIcon>;

/** What a row in the side bar is: a session on a station, or a chat with an agent. */
export const ITEM_ICONS = { session: SquareTerminal, chat: MessageCircle } satisfies Record<string, LucideIcon>;

/** How a notification went: done, failed, needs the person, or just so they know (ADR 0053). */
export const TONE_ICONS = { done: CircleCheck, failed: CircleX, attention: CircleAlert, info: Info } satisfies Record<string, LucideIcon>;

/** A pull request's checks: passing, failing or still running. */
export const CHECK_ICONS = { passing: CircleCheck, failing: CircleX, pending: CircleDashed } satisfies Record<string, LucideIcon>;

/** The theme switch's choices. */
export const THEME_ICONS = { light: Sun, dark: Moon, system: Monitor } satisfies Record<string, LucideIcon>;

/** An agent's kind (free text, set by its owner); person agents are people writing as themselves. */
const KIND_ICONS: Record<string, LucideIcon> = { person: UserRound, agent: Bot, connector: Database, "ai-client": Bot };

/** Marks on a thing: a workspace someone from another company is in. */
export const MARK_ICONS = { otherCompany: Building2 } satisfies Record<string, LucideIcon>;

/** The icon of an agent's kind, the neutral package for a kind without one. */
export const kindIcon = (kind: string | null | undefined): LucideIcon => (kind && KIND_ICONS[kind.toLowerCase()]) || Package;

/** An icon beside its word: hidden from screen readers, centred on the capitals of the text (the .icon-middle rule). */
export function Icon({ icon: Glyph, className, ...props }: { icon: LucideIcon } & Omit<LucideProps, "ref">) {
  return <Glyph aria-hidden="true" strokeWidth={1.75} className={cn("icon-middle size-[1.15em] shrink-0", className)} {...props} />;
}
