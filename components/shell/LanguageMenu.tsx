// The language switch in the bar of the pages before signing in, beside the theme switch and in its look; signed in, the language is in the
// account menu. The choice is kept in a cookie, and the page shown again in it.
import { chooseLanguage, isLanguage } from "@/client/language";
import { ACTION_ICONS, Icon } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { TOOL_BUTTON, TOOL_ICON } from "./tool";

/** The languages, each named in itself, the current one ticked. */
function LanguageChoice({ lang, languages, onChoose }: { lang: string; languages: Record<string, string>; onChoose: (value: string) => void }) {
  return (
    <DropdownMenuRadioGroup value={lang} onValueChange={onChoose}>
      {Object.entries(languages).map(([code, name]) => (
        <DropdownMenuRadioItem key={code} value={code} lang={code}>
          {name}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}

/** An icon button that opens the languages. */
export function LanguageMenu({ lang, label, languages, className }: { lang: string; label: string; languages: Record<string, string>; className?: string }) {
  const choose = (value: string) => {
    if (value !== lang && isLanguage(value)) {
      chooseLanguage(value);
    }
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger aria-label={`${label}: ${languages[lang]}`} className={cn(TOOL_BUTTON, className)}>
          <Icon icon={ACTION_ICONS.language} className={TOOL_ICON} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuLabel className="tabular-nums text-label font-normal text-muted-foreground">{label}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <LanguageChoice lang={lang} languages={languages} onChoose={choose} />
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
