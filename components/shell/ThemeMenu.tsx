// The theme switch: light, dark or the device's setting, in Spanwire's look; next-app-kit keeps it in a cookie per browser and pins it on
// <html> at once (setTheme).
import { setTheme, useDisplaySettings } from "next-app-kit-ui";
import { useState } from "react";
import { Icon, THEME_ICONS as ICONS } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TOOL_BUTTON, TOOL_ICON } from "./tool";
import { cn } from "@/lib/utils";

import type { Theme } from "next-app-kit/display";

/** The theme switch's strings. */
export type ThemeCopy = { label: string; light: string; dark: string; system: string };

/** The three themes to choose from, each with its icon. */
function ThemeChoice({ theme, onChoose, t }: { theme: Theme; onChoose: (value: string) => void; t: ThemeCopy }) {
  return (
    <DropdownMenuRadioGroup value={theme} onValueChange={onChoose}>
      {(["light", "dark", "system"] as const).map(v => (
        <DropdownMenuRadioItem key={v} value={v}>
          <Icon icon={ICONS[v]} />
          {t[v]}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}

/** The theme switch in the top bar: shows the chosen theme and offers light, dark and the device's. */
export function ThemeMenu({ t, className }: { t: ThemeCopy; className?: string }) {
  const pinned = useDisplaySettings()?.theme ?? "system";
  const [theme, setShown] = useState<Theme>(pinned);
  const choose = (value: string) => {
    const next = value as Theme;
    setShown(next);
    setTheme(next);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`${t.label}: ${t[theme]}`} className={cn(TOOL_BUTTON, className)}>
        <Icon icon={ICONS[theme]} className={TOOL_ICON} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuLabel className="tabular-nums text-label font-normal text-muted-foreground">{t.label}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <ThemeChoice theme={theme} onChoose={choose} t={t} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
