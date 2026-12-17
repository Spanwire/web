import { useActionState } from "react";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AccountDeleted } from "./account";

/** Deletes the account once the handle is typed again; the server refuses while the person is an organization's last admin. */
export function DeleteAccount({
  t,
  remove,
}: {
  t: { title: string; intro: string; confirm: string; failed: string };
  remove: (previous: AccountDeleted, form: FormData) => Promise<AccountDeleted>;
}) {
  const [refused, action, pending] = useActionState<AccountDeleted, FormData>(remove, null);
  return (
    <Card className="border-destructive">
      <CardTitle>{t.title}</CardTitle>
      <CardDescription>{t.intro}</CardDescription>
      <form action={action} className="flex flex-wrap items-end gap-3">
        <Label className="w-72">
          {t.confirm}
          <Input name="handle" required autoComplete="off" />
        </Label>
        <Button disabled={pending} variant="destructive">
          <Icon icon={ACTION_ICONS.delete} />
          {t.title}
        </Button>
      </form>
      {refused && (
        <p role="alert" className="text-data text-destructive">
          {t.failed} {refused.error}
        </p>
      )}
    </Card>
  );
}
