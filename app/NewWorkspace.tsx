import { useActionState, useEffect } from "react";
import type { Copy } from "@/components/copy";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useCloseDialog } from "@/components/shell/FormDialog";
import type { WorkspaceMade } from "./workspaces/workspaces";

/** The strings the form shows: plain text only, since a client component gets them serialized. */
export type NewWorkspaceCopy = Pick<Copy, "workspaceName" | "organization" | "newWorkspace" | "failed">;

/** Makes a workspace in one of the person's organizations, and says why when it is refused. */
export function NewWorkspace({
  t,
  orgs,
  make,
}: {
  t: NewWorkspaceCopy;
  orgs: { id: string; name: string }[];
  make: (previous: WorkspaceMade, form: FormData) => Promise<WorkspaceMade>;
}) {
  const [made, action, pending] = useActionState<WorkspaceMade, FormData>(make, null);
  const close = useCloseDialog();
  // Made: the dialog it is in closes, and the new workspace is in the list.
  useEffect(() => {
    if (made?.ok) {
      close();
    }
  }, [made, close]);
  return (
    <div className="grid gap-2">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <Label className="w-56">
          {t.workspaceName}
          <Input name="name" required maxLength={100} />
        </Label>
        <Label className="w-56">
          {t.organization}
          <NativeSelect name="orgId">
            {orgs.map(o => (
              <NativeSelectOption key={o.id} value={o.id}>
                {o.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Label>
        <Button disabled={pending}>
          <Icon icon={ACTION_ICONS.add} />
          {t.newWorkspace}
        </Button>
      </form>
      {made?.ok === false && (
        <p role="alert" className="text-data text-destructive">
          {t.failed} {made.error}
        </p>
      )}
    </div>
  );
}
