// The Account page's hook (#316): the person's handle (for deleting the account), their sign-in account with the kit's cards' actions,
// and push on this device.
import { useEffect, useState } from "react";
import { call } from "@/client/hub";
import type { Copy } from "@/components/copy";
import { useAccount } from "./account";
import { usePush, type PushCopy } from "./push";

/** The push card's strings, without the push's own text (the hub writes that). */
export function pushCopy({ testTitle: _title, testBody: _body, ...card }: Copy["notifications"]["push"]): PushCopy {
  return card;
}

/** What the Account page shows and does. */
export function useAccountPage(t: Copy, lang: string) {
  const [handle, setHandle] = useState("");
  useEffect(() => {
    void call("whoami").then(r => r.ok && setHandle(r.value.handle));
  }, []);
  const { account, actions } = useAccount();
  const push = usePush(pushCopy(t.notifications.push), lang);
  return { handle, account, actions, push };
}
