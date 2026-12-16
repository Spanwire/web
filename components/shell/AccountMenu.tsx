import Link from "@/components/Link";
import { signOut } from "./sign-out";
import { chooseLanguage, isLanguage } from "@/client/language";
import { ACTION_ICONS, Icon, NAV_ICONS } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { YOU } from "./nav";

type AccountCopy = {
  menu: string;
  signedInAs: string;
  account: string;
  tokens: string;
  organizations: string;
  language: string;
  signOut: string;
  /** Each language by its code, named in itself. */
  languages: Record<string, string>;
};

const MENU_LABEL = "flex items-baseline gap-2 tabular-nums text-label font-normal text-muted-foreground";

/** The pages about the person (account, tokens, organizations), under who is signed in; the workspaces are in the sidebar. */
function AccountLinks({ t }: { t: AccountCopy }) {
  const links = YOU.map(y => ({ href: y.href, icon: NAV_ICONS[y.key], text: t[y.key] }));
  return (
    <>
      <DropdownMenuLabel className={MENU_LABEL}>
        <Icon icon={ACTION_ICONS.account} />
        {t.signedInAs}
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      {links.map(l => (
        <DropdownMenuItem key={l.href} asChild>
          <Link href={l.href}>
            <Icon icon={l.icon} />
            {l.text}
          </Link>
        </DropdownMenuItem>
      ))}
    </>
  );
}

/** The languages to choose from, each named in itself. */
function LanguageChoice({ lang, onChoose, t }: { lang: string; onChoose: (value: string) => void; t: AccountCopy }) {
  return (
    <>
      <DropdownMenuLabel className={MENU_LABEL}>
        <Icon icon={ACTION_ICONS.language} />
        {t.language}
      </DropdownMenuLabel>
      <DropdownMenuRadioGroup value={lang} onValueChange={onChoose}>
        {Object.entries(t.languages).map(([code, name]) => (
          <DropdownMenuRadioItem key={code} value={code} lang={code}>
            {name}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}

/** The menu's last item: signing out. */
function SignOut({ signInPage, text }: { signInPage: string; text: string }) {
  return (
    <DropdownMenuItem onSelect={() => void signOut(signInPage)}>
      <Icon icon={ACTION_ICONS.signOut} />
      {text}
    </DropdownMenuItem>
  );
}

/** The button that opens the menu, at the foot of the side bar as in the Claude app: the handle's first letter in a round avatar, the handle and the email. */
function AccountButton({ handle, email, label }: { handle: string; email: string; label: string }) {
  return (
    <DropdownMenuTrigger
      aria-label={label}
      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] p-1.5 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring data-[state=open]:bg-muted"
    >
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-ring text-[13px] font-semibold text-background uppercase">
        {handle.slice(0, 1)}
      </span>
      <span aria-hidden="true" className="grid min-w-0 leading-tight">
        <span className="truncate text-[14px] font-medium">{handle}</span>
        <span className="truncate text-[12.5px] text-muted-foreground">{email}</span>
      </span>
    </DropdownMenuTrigger>
  );
}

/**
 * The account button (the handle's first letter) and its menu: who is signed in, the pages about the person (account, tokens,
 * organizations), the language (kept in a cookie, and the page shown again in it), and signing out.
 */
export function AccountMenu({ handle, email, lang, signInPage, t }: { handle: string; email: string; lang: string; signInPage: string; t: AccountCopy }) {
  const choose = (value: string) => {
    if (value !== lang && isLanguage(value)) {
      chooseLanguage(value);
    }
  };
  return (
    <>
      <DropdownMenu>
        <AccountButton handle={handle} email={email} label={t.menu} />
        <DropdownMenuContent align="start" side="top" className="min-w-60">
          <AccountLinks t={t} />
          <DropdownMenuSeparator />
          <LanguageChoice lang={lang} onChoose={choose} t={t} />
          <DropdownMenuSeparator />
          <SignOut signInPage={signInPage} text={t.signOut} />
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
