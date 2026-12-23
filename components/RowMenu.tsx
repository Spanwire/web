// The ⋯ button at the end of a row or card that holds the row's actions (ADR 0059): one place for them, so a row shows only what it is.
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

/** One action in the menu; `danger` marks one that stops or deletes something; `checked` makes it an on/off item with its tick. */
export type RowAction = { label: string; icon?: LucideIcon; onSelect: () => void; disabled?: boolean; danger?: boolean; checked?: boolean };

/** The ⋯ button named `label`, with the actions that are there; nothing when there are none. */
export function RowMenu({ label, actions, extra }: { label: string; actions: (RowAction | false | null | undefined)[]; extra?: ReactNode }) {
  const shown = actions.filter((a): a is RowAction => Boolean(a));
  if (!shown.length && !extra) {
    return null;
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={label}>
          <Icon icon={ACTION_ICONS.more} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {shown.map(a =>
          a.checked === undefined ? (
            <DropdownMenuItem key={a.label} disabled={a.disabled} variant={a.danger ? "destructive" : "default"} onSelect={a.onSelect}>
              {a.icon && <Icon icon={a.icon} />}
              {a.label}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuCheckboxItem key={a.label} disabled={a.disabled} checked={a.checked} onSelect={a.onSelect}>
              {a.label}
            </DropdownMenuCheckboxItem>
          ),
        )}
        {extra}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
