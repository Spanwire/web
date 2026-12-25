import { Suspense, type ReactNode } from "react";
import type { Language } from "@/client/language";
import { copyFor, type Copy } from "@/components/copy";
import { fill } from "@/components/fill";
import type { Me } from "@/client/types";
import { AccountMenu } from "./AccountMenu";
import { Drawer } from "./Drawer";
import { NotificationBell } from "./NotificationBell";
import type { Place } from "./nav";
import { ShellCopy } from "./ShellCopy";
import { Sidebar } from "./Sidebar";
import { ThemeMenu } from "./ThemeMenu";
import { Toasts } from "./Toasts";
import { SIGN_IN_PAGE, useShell, type Shell } from "./useShell";

/** The account menu's strings, about the person signed in (blank until the hub said who). */
function accountCopy(t: Copy, you: Me | null) {
  return {
    menu: fill(t.shell.accountMenu, { handle: you?.handle ?? "" }),
    signedInAs: fill(t.shell.signedInAs, { email: you?.email ?? "" }),
    account: t.nav.account,
    tokens: t.nav.tokens,
    organizations: t.nav.organizations,
    language: t.language,
    signOut: t.signOut,
    languages: t.languages,
  };
}

/** The side bar with the shell's lists, bell, search and account menu. */
function ShellSide({ t, lang, place, shell }: { t: Copy; lang: Language; place: Place; shell: Shell }) {
  const theme = { label: t.shell.theme, light: t.shell.themeLight, dark: t.shell.themeDark, system: t.shell.themeSystem };
  return (
    <Sidebar
      t={t}
      here={{ nav: place.nav, href: shell.here }}
      tasks={shell.tasks}
      lists={shell.lists}
      search={shell.search}
      top={<NotificationBell bell={shell.bell} t={t.notifications} />}
      foot={
        <>
          <AccountMenu handle={shell.you?.handle ?? ""} email={shell.you?.email ?? ""} lang={lang} signInPage={SIGN_IN_PAGE} t={accountCopy(t, shell.you)} />
          <ThemeMenu t={theme} />
        </>
      }
    />
  );
}

/**
 * The signed-in pages' frame (ADR 0059), laid out as the Claude and ChatGPT apps are: the side bar on the left (New, Search, the places,
 * pinned, the sessions by state and the chats, the account at the bottom) and the page beside it. On a phone the side
 * bar is a drawer from the left, opened by the menu button in the page's header or a swipe. Only the page scrolls, and nothing scrolls
 * sideways. The page brings its own <main>, and a page with a selected thing its inspector beside it.
 */
export function AppShell({ lang, place, children }: { lang: Language; place: Place; children: ReactNode }) {
  const t = copyFor(lang);
  const shell = useShell(t, place);
  const side = <ShellSide t={t} lang={lang} place={place} shell={shell} />;
  return (
    <ShellCopy value={{ openSideBar: t.shell.openSideBar }}>
      <Toasts closeLabel={t.notifications.toastClose} label={t.notifications.bell}>
        <Suspense>
          <Drawer title={t.shell.sideBar} closeLabel={t.shell.closeSideBar} side={side}>
            <div className="relative grid h-dvh overflow-hidden nav:grid-cols-[272px_minmax(0,1fr)]">
              <aside aria-label={t.shell.sideBar} className="hidden min-h-0 border-r border-border nav:block">
                {side}
              </aside>
              <div className="relative min-h-0 min-w-0 overflow-hidden bg-background">{children}</div>
            </div>
          </Drawer>
        </Suspense>
      </Toasts>
    </ShellCopy>
  );
}
