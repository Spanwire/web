import Link from "@/components/Link";
import type { ReactNode } from "react";
import { Mark } from "@/brand/Logo";
import type { Language } from "@/client/language";
import type { Copy } from "@/components/copy";
import { LanguageMenu } from "./LanguageMenu";
import { ThemeMenu } from "./ThemeMenu";

/**
 * The frame of the pages before and around signing in (sign-in, consent): a bar like the side bar's head (the mark, then the theme and
 * language switches as icon buttons), the page in a narrow column.
 */
export function Centered({ lang, t, children }: { lang: Language; t: Copy; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr]">
      <header
        data-tauri-drag-region
        className="window-top flex min-h-[calc(3.5rem+var(--safe-top))] items-center gap-1.5 border-b border-border bg-card pt-[calc(0.625rem+var(--safe-top))] pr-[calc(0.75rem+var(--safe-right))] pb-2.5 pl-[calc(1rem+var(--safe-left))]"
      >
        <Link href="/" aria-label={t.shell.home} className="flex items-center gap-2 rounded-md text-[17px] font-semibold tracking-[-0.01em]">
          <Mark className="h-5 w-auto" />
          <span aria-hidden="true">{t.shell.brand}</span>
        </Link>
        <ThemeMenu className="ml-auto" t={{ label: t.shell.theme, light: t.shell.themeLight, dark: t.shell.themeDark, system: t.shell.themeSystem }} />
        <LanguageMenu lang={lang} label={t.language} languages={t.languages} />
      </header>
      <main className="mx-auto w-full max-w-md px-4 pt-12 pb-[calc(3rem+var(--safe-bottom))]">{children}</main>
    </div>
  );
}
