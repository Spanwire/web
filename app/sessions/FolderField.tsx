// The start form's Folder (#301): empty for the station's default folder; it offers the default and the allowed folders to pick from, takes
// any folder inside them (a repository below an allowed folder), and marks one outside them before Start, which the station would refuse.
import { fill } from "@/components/fill";
import { Input } from "@/components/ui/input";
import type { SessionsCopy } from "./copy";
import { folderChoices, insideAllowed } from "./folders";
import type { Drive, DriveHost } from "./DrivenFields";

type Props = { drive: Drive; setDrive: (d: Drive) => void; host: DriveHost; t: SessionsCopy };

/** The hints under the field: which folders are allowed, and that the typed one is outside them. */
function Hints({ roots, outside, t }: { roots: string[]; outside: string | null; t: SessionsCopy }) {
  return (
    <>
      {roots.length > 0 && (
        <span id="folder-allowed" className="font-mono text-xs text-muted-foreground">
          {fill(t.folderAllowed, { folders: roots.join(", ") })}
        </span>
      )}
      {outside && (
        <span id="folder-outside" className="text-xs text-destructive">
          {fill(t.folderOutside, { folder: outside })}
        </span>
      )}
    </>
  );
}

/** The folder a session starts in, with the station's default and allowed folders to pick from. */
export function FolderField({ drive, setDrive, host, t }: Props) {
  const choices = folderChoices(host);
  const roots = host?.roots ?? [];
  const typed = drive.folder.trim();
  const outside = typed !== "" && !insideAllowed(typed, roots) ? typed : null;
  const hints = [roots.length > 0 && "folder-allowed", outside && "folder-outside"].filter(Boolean).join(" ");
  return (
    <label className="grid gap-1.5 md:col-span-2">
      <span className="text-[0.8125rem] font-medium">
        {t.folder} <span className="font-normal text-muted-foreground">{t.optional}</span>
      </span>
      <Input
        name="folder"
        className="font-mono"
        list={choices.length ? "folder-choices" : undefined}
        value={drive.folder}
        placeholder={host?.startDir ? fill(t.folderPlaceholder, { folder: host.startDir }) : t.folderPlaceholderNone}
        aria-invalid={outside ? true : undefined}
        aria-describedby={hints || undefined}
        onChange={e => setDrive({ ...drive, folder: e.target.value })}
      />
      <datalist id="folder-choices">
        {choices.map(c => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <Hints roots={roots} outside={outside} t={t} />
    </label>
  );
}
