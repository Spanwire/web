// Your agents' sort (#287): picking one remembers it for the person and puts it into the page's address, which the hub orders by.
import { useRouter } from "@/client/navigation";
import { useTransition } from "react";
import type { AgentSort } from "@/client/agent-order";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

type Props = {
  sort: AgentSort;
  /** The page's address with each sort, the filter and the search kept. */
  hrefs: Record<AgentSort, string>;
  labels: Record<AgentSort, string>;
  label: string;
  /** Remembers the pick for the person. */
  remember: (sort: AgentSort) => Promise<void>;
};

/** The sort picker: a choice remembers it and moves the page to it. */
export function AgentsSort({ sort, hrefs, labels, label, remember }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const pick = (next: AgentSort) =>
    start(async () => {
      await remember(next);
      router.replace(hrefs[next]);
    });
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <NativeSelect value={sort} disabled={pending} onChange={e => pick(e.target.value as AgentSort)}>
        {(Object.keys(labels) as AgentSort[]).map(s => (
          <NativeSelectOption key={s} value={s}>
            {labels[s]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  );
}
