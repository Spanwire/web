// The side bar's search (ADR 0059): it searches the person's sessions and messages as they type, a moment after they stop, and shows
// what it found in place of the side bar's lists; Enter opens every matching message on the Messages page. "/" puts the cursor in it.
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { Found } from "./search";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { cn } from "@/lib/utils";
import { SearchResults, type ResultWords } from "./SearchResults";

/** How long after the last key the search runs. */
const DEBOUNCE_MS = 250;

/** Whether a key press lands in something the person types into, where the shortcut is just a character. */
function typingIn(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

/** Puts the cursor in `field` when `shortcut` is pressed anywhere outside a field, without modifier keys. */
function useShortcut(shortcut: string, field: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== shortcut || e.metaKey || e.ctrlKey || e.altKey || typingIn(e.target)) {
        return;
      }
      e.preventDefault();
      field.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut, field]);
}

/** Searches `query` a moment after it last changed; a slower answer to an older query is dropped. */
function useFound(query: string, search: (q: string) => Promise<Found>) {
  const [found, setFound] = useState<{ q: string; found: Found } | null>(null);
  const latest = useRef("");
  const q = query.trim();
  useEffect(() => {
    latest.current = q;
    // Only the answer to the latest query is shown: an older one arriving late is dropped.
    const show = (r: Found) => {
      if (latest.current === q) {
        setFound({ q, found: r });
      }
    };
    const timer = setTimeout(() => {
      if (q) {
        void search(q).then(show);
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [q, search]);
  const fresh = found?.q === q;
  return { found: found ? found.found : null, busy: !!q && !fresh };
}

type Props = {
  label: string;
  placeholder: string;
  shortcut: string;
  className?: string;
  search: (q: string) => Promise<Found>;
  states: Record<string, string>;
  words: ResultWords;
  /** The side bar's lists, shown while the field is empty. */
  children: ReactNode;
};

/**
 * Search, the side bar's second row (ADR 0059): a field that looks like the row above it. While it has words, what it found takes the
 * place of the lists below it; Escape empties it. Enter goes to the Messages page with every matching message; "/" focuses it.
 */
export function SearchField({ label, placeholder, shortcut, className, search, states, words, children }: Props) {
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const { found, busy } = useFound(query, search);
  useShortcut(shortcut, field);
  return (
    <>
      <form role="search" action="/messages" method="get" className="px-2 pb-1">
        <label className={cn(className, "cursor-text focus-within:bg-muted focus-within:outline-2 focus-within:outline-ring")}>
          <Icon icon={ACTION_ICONS.search} className="self-center! transform-none! text-muted-foreground" />
          <span className="sr-only">{label}</span>
          <input
            ref={field}
            name="q"
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === "Escape" && setQuery("")}
            placeholder={placeholder}
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-sidebar-foreground"
          />
          <kbd aria-hidden="true" className="rounded-[4px] border border-border px-1.5 font-mono text-label text-muted-foreground max-nav:hidden">
            {shortcut}
          </kbd>
        </label>
      </form>
      {query.trim() ? <SearchResults query={query} found={found} busy={busy} states={states} words={words} onOpen={() => setQuery("")} /> : children}
    </>
  );
}
