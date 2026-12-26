import { AccountLook, Passkeys, Profile, Sessions } from "next-app-kit-ui";
import type { AccountActions, AccountData } from "next-app-kit/account";
import type { Language } from "@/client/language";
import { copyFor, type Copy } from "@/components/copy";
import { NAV_ICONS } from "@/components/icons";
import { LOOK } from "@/components/look";
import { AppShell } from "@/components/shell/Shell";
import { PageHeader } from "@/components/shell/PageHeader";
import { SIGN_IN_PAGE } from "@/components/shell/useShell";
import { deleteAccount } from "./account";
import { AgentTasksCard } from "./AgentTasksCard";
import { DeleteAccount } from "./DeleteAccount";
import { OldTokenLinks } from "./OldTokenLinks";
import { PushCard } from "./PushCard";
import { pushCopy, useAccountPage } from "./useAccountPage";

type CardsProps = { account: AccountData; actions: AccountActions; t: Copy; handle: string };

/** The kit's cards as they come (never rebuilt here), in two columns from 1180px, and deleting the account. */
function AccountCards({ account, actions, t, handle }: CardsProps) {
  return (
    <div className="grid items-start gap-4 wide:grid-cols-2">
      <div className="grid gap-4">
        <Profile account={account} actions={actions} />
        <Passkeys account={account} actions={actions} />
      </div>
      <div className="grid gap-4">
        <Sessions account={account} actions={actions} signInPage={SIGN_IN_PAGE} />
        <DeleteAccount t={{ title: t.deleteAccount, intro: t.deleteAccountIntro, confirm: t.typeHandle(handle), failed: t.failed }} remove={deleteAccount} />
      </div>
    </div>
  );
}

/**
 * A person's own page (Account in the account menu): notifications on this device (ADR 0064), the setting for sessions an agent's task
 * starts (Spanwire #477), the kit's cards (name and time zone, passkeys, sign-ins), and deleting the account. The tokens have their own
 * page; an old link to them here goes on there.
 */
export function AccountView({ lang }: { lang: Language }) {
  const t = copyFor(lang);
  const { handle, account, actions, push, agentTasks } = useAccountPage(t, lang);
  return (
    <AppShell lang={lang} place={{ here: t.nav.account }}>
      <main className="h-full overflow-auto">
        <PageHeader title={t.account} icon={NAV_ICONS.account} />
        <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-4 px-5 py-4 max-nav:px-3">
          <OldTokenLinks />
          <PushCard t={pushCopy(t.notifications.push)} push={push} />
          <AgentTasksCard t={{ title: t.agentTasksAtOnce, hint: t.agentTasksAtOnceHint, save: t.agentTasksSave }} agentTasks={agentTasks} />
          {account && (
            <AccountLook lang={lang} look={LOOK}>
              <AccountCards account={account} actions={actions} t={t} handle={handle} />
            </AccountLook>
          )}
        </div>
      </main>
    </AppShell>
  );
}
