import Link from "@/components/Link";
import type { Copy } from "@/components/copy";
import { ACTION_ICONS, Icon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";

/**
 * The one empty Workspaces state (#64): the same card, with the same words, wherever a page shows that there is no workspace yet — the
 * start page and the Workspaces page. Its way in opens the Workspaces page with the New workspace dialog above it (`?new=workspace`).
 */
export function NoWorkspaceCard({ t }: { t: Copy }) {
  return (
    <Card className="max-w-2xl">
      <CardTitle>{t.grid.emptyTitle}</CardTitle>
      <CardDescription>{t.grid.emptyBody}</CardDescription>
      <div>
        <Button asChild>
          <Link href="/workspaces?new=workspace">
            <Icon icon={ACTION_ICONS.add} />
            {t.grid.makeWorkspace}
          </Link>
        </Button>
      </div>
    </Card>
  );
}
