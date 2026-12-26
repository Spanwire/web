// The Account page's hook (#316): the person's handle (for deleting the account), their sign-in account with the kit's cards' actions,
// push on this device, and the setting for how many sessions an agent's task starts at once (Spanwire #477), read and saved through
// account.ts.
import { useCallback, useEffect, useState } from "react";
import type { Copy } from "@/components/copy";
import { useToast } from "@/components/shell/Toasts";
import { readWhoami, saveAgentTasks, useAccount } from "./account";
import { usePush, type PushCopy } from "./push";

/** The push card's strings, without the push's own text (the hub writes that). */
export function pushCopy({ testTitle: _title, testBody: _body, ...card }: Copy["notifications"]["push"]): PushCopy {
  return card;
}

/** The setting for sessions an agent's task starts: the number as the hub has it (null until read), whether a save runs, and the save. */
export type AgentTasks = { atOnce: number | null; busy: boolean; save: (n: number) => void };

/** What the Account page shows and does. */
export function useAccountPage(t: Copy, lang: string) {
  const [handle, setHandle] = useState("");
  const [atOnce, setAtOnce] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const say = useToast();
  useEffect(() => {
    void readWhoami().then(who => {
      if (who) {
        setHandle(who.handle);
        setAtOnce(who.agentTasksAtOnce);
      }
    });
  }, []);
  const save = useCallback(
    (n: number) => {
      setBusy(true);
      void saveAgentTasks(n).then(saved => {
        setBusy(false);
        if (saved.ok) {
          setAtOnce(saved.atOnce);
          say(true, t.agentTasksSaved);
        } else {
          say(false, `${t.failed} ${saved.error}`);
        }
      });
    },
    [t, say],
  );
  const { account, actions } = useAccount();
  const push = usePush(pushCopy(t.notifications.push), lang);
  return { handle, account, actions, push, agentTasks: { atOnce, busy, save } };
}
