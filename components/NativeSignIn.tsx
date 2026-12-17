import type { Language } from "@/client/language";
import { copyFor } from "@/components/copy";
import { useNativeSignIn } from "@/components/native-sign-in";
import { Centered } from "@/components/shell/Centered";
import { Button } from "@/components/ui/button";

/** The /sign-in page of Spanwire's app: signing in happens in the browser (useNativeSignIn). */
export function NativeSignIn({ lang }: { lang: Language }) {
  const t = copyFor(lang);
  const { signIn, start } = useNativeSignIn();
  return (
    <Centered lang={lang} t={t}>
      <div className="grid gap-4 rounded-2xl border border-border bg-card p-6">
        <h1 className="text-xl font-semibold">{t.nativeSignIn.title}</h1>
        <p className="text-muted-foreground">{signIn.state === "waiting" ? t.nativeSignIn.waiting : t.nativeSignIn.body}</p>
        {signIn.state === "failed" && (
          <p role="alert" className="text-destructive">
            {t.nativeSignIn.failed} {signIn.error}
          </p>
        )}
        <Button onClick={start} disabled={signIn.state === "waiting"}>
          {signIn.state === "waiting" ? t.nativeSignIn.again : t.signIn}
        </Button>
      </div>
    </Centered>
  );
}
