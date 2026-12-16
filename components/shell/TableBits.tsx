import Link from "@/components/Link";
import type { ReactNode } from "react";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";

/** The name in a table row, as the link that selects the row; inside a LinkedRow a click anywhere in the row opens it. */
export function RowLink({ href, children, current }: { href: string; children: ReactNode; current: boolean }) {
  return (
    <Link
      href={href}
      aria-current={current ? "true" : undefined}
      data-row-link
      className="tabular-nums font-medium underline-offset-4 group-hover:underline hover:underline"
    >
      {children}
    </Link>
  );
}

/** A filter over a table, in the address (?q=), so it survives selecting a row and works without script. */
export function FilterField({
  value,
  label,
  placeholder,
  clear,
  clearHref,
  keep,
}: {
  value: string;
  label: string;
  placeholder: string;
  clear: string;
  clearHref: string;
  keep?: Record<string, string>;
}) {
  return (
    <form role="search" method="get" className="flex flex-wrap items-baseline gap-2">
      {Object.entries(keep ?? {}).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label className="flex h-8 w-72 max-w-full items-baseline gap-2 rounded-md border border-input bg-background px-2.5 pt-[7px] tabular-nums text-data text-faint focus-within:outline-2 focus-within:outline-ring">
        <Icon icon={ACTION_ICONS.search} />
        <span className="sr-only">{label}</span>
        <input
          name="q"
          type="search"
          defaultValue={value}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-faint"
        />
      </label>
      {value && (
        <Button asChild variant="ghost" size="sm">
          <Link href={clearHref}>{clear}</Link>
        </Button>
      )}
    </form>
  );
}

/** What the inspector says while no row is selected. */
export function NothingSelected({ text }: { text: string }) {
  return <p className="text-data text-muted-foreground">{text}</p>;
}
