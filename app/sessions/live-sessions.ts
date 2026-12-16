// The Sessions page's live list (#316): /api/live/sessions through the hub client, the whole list on every change.
import { useEffect, useRef, useState } from "react";
import { follow, type StreamState } from "@/client/hub";
import type { SessionsList } from "@/client/types";

/** How the list's stream is: connecting, live or lost. */
export type Live = StreamState;

/** How long the stream may be down before the page says it is lost. */
const LOST_AFTER_MS = 20_000;

/** The live list from `initial` on; `lost` once the stream has been down for 20 seconds, until `reconnect`. */
export function useLiveSessions(initial: SessionsList) {
  const [data, setData] = useState<SessionsList>(initial);
  const [live, setLive] = useState<StreamState>("connecting");
  const [updated, setUpdated] = useState<number>(() => Date.now());
  const [attempt, setAttempt] = useState(0);
  const now = useRef<StreamState>("connecting");
  useEffect(() => {
    const state = (s: StreamState) => {
      now.current = s;
      setLive(s);
    };
    const stop = follow(
      "/api/live/sessions",
      {
        sessions: list => {
          setData(list);
          setUpdated(Date.now());
          state("live");
        },
      },
      {},
      state,
    );
    const lost = setInterval(() => {
      if (now.current !== "live") {
        setLive("lost");
      }
    }, LOST_AFTER_MS);
    return () => {
      clearInterval(lost);
      stop();
    };
  }, [attempt]);
  return { data, setData, live, updated, reconnect: () => setAttempt(a => a + 1) };
}
