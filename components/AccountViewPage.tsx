import { AccountLook, ConsentPage, SignInPage } from "next-app-kit-ui";
import type { ComponentProps } from "react";
import type { Language } from "@/client/language";
import { useAccountView } from "@/components/account-view";
import { copyFor } from "@/components/copy";
import { LOOK } from "@/components/look";
import { Centered } from "@/components/shell/Centered";

type SignInView = ComponentProps<typeof SignInPage>["view"];
type ConsentView = ComponentProps<typeof ConsentPage>["view"];

/** The kit's sign-in form, or an OAuth client's consent, in Spanwire's look (useAccountView). */
export function AccountViewPage({ lang, kind }: { lang: Language; kind: "sign-in" | "consent" }) {
  const t = copyFor(lang);
  const view = useAccountView<SignInView | ConsentView>(kind);
  return (
    <Centered lang={lang} t={t}>
      {view && (
        <div className="rounded-2xl border border-border bg-card p-6">
          <AccountLook lang={lang} look={LOOK}>
            {kind === "sign-in" ? <SignInPage appName="Spanwire" view={view as SignInView} /> : <ConsentPage appName="Spanwire" view={view as ConsentView} />}
          </AccountLook>
        </div>
      )}
    </Centered>
  );
}
