import { AccountLook, Assistants, Tokens } from "next-app-kit-ui";
import { useAccount } from "@/app/account/account";
import type { Language } from "@/client/language";
import { copyFor } from "@/components/copy";
import { NAV_ICONS } from "@/components/icons";
import { LOOK } from "@/components/look";
import { AppShell } from "@/components/shell/Shell";
import { PageHeader } from "@/components/shell/PageHeader";

/**
 * The person's tokens (Tokens in the account menu, issue #206): the kit's cards as they come, API tokens for /api/v1 and the assistants
 * (MCP clients) they allowed on /mcp, side by side from 1180px. What they show and do is useAccount's.
 */
export function TokensView({ lang }: { lang: Language }) {
  const t = copyFor(lang);
  const { account, actions } = useAccount();
  return (
    <AppShell lang={lang} place={{ here: t.nav.tokens }}>
      <main className="h-full overflow-auto">
        <PageHeader title={t.nav.tokens} icon={NAV_ICONS.tokens} />
        <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4 px-5 py-4 max-nav:px-3">
          <p className="text-[12px] text-muted-foreground max-nav:hidden">{t.tokensIntro}</p>
          {account && (
            <AccountLook lang={lang} look={LOOK}>
              <div className="grid items-start gap-4 wide:grid-cols-2">
                <Tokens account={account} actions={actions} endpoint="/api/v1" />
                <Assistants account={account} actions={actions} endpoint="/mcp" />
              </div>
            </AccountLook>
          )}
        </div>
      </main>
    </AppShell>
  );
}
