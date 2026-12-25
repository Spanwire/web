// What the signed-in pages' frame shows (ADR 0059, #316): who is signed in, their sessions and chats for the side bar, the bell, and the
// search, all from the hub's API and live streams. Someone signed out goes to the sign-in, and back here after it.
import { useCallback, useEffect, useState } from "react";
import { call, CHANGED } from "@/client/hub";
import { useLocalStations } from "@/client/local";
import type { Conversation, Me, SessionsList } from "@/client/types";
import type { Copy } from "@/components/copy";
import { useBell, type Bell } from "./bell";
import { useHasTasks } from "./has-tasks";
import type { Place } from "./nav";
import { searchEverything, type Found } from "./search";
import { hereOf, sideLists, type SideLists } from "./side-lists";

/** Where someone signed out goes: the sign-in, then back to this page. */
export const SIGN_IN_PAGE = "/sign-in";

/** The shell's state. */
export type Shell = {
  you: Me | null;
  lists: SideLists;
  here: string | undefined;
  bell: Bell;
  search: (q: string) => Promise<Found>;
  /** Whether the hub has tasks (#453), so the side bar shows Tasks. */
  tasks: boolean;
};

/** The sessions and chats the side bar lists: read once per page, and again after a change made here. */
function useSideData() {
  const [listed, setListed] = useState<SessionsList>({ stations: [], sessions: [] });
  const [chats, setChats] = useState<Conversation[]>([]);
  // Read once per page and again after a change made here, as the side bar always was: only the bell follows its stream, so two tabs
  // stay under the browser's connections.
  useEffect(() => {
    let live = true;
    const read = () => {
      call("listSessions").then(r => live && r.ok && setListed(r.value));
      call("readChat").then(r => live && r.ok && setChats(r.value.conversations));
    };
    read();
    window.addEventListener(CHANGED, read);
    return () => {
      live = false;
      window.removeEventListener(CHANGED, read);
    };
  }, []);
  return { listed, chats };
}

/** The shell for a page at `place`, in the words of `t`. */
export function useShell(t: Copy, place: Place): Shell {
  const [you, setYou] = useState<Me | null>(null);
  const { listed, chats } = useSideData();
  const bell = useBell();
  useEffect(() => {
    call("whoami").then(r => {
      if (r.ok) {
        setYou(r.value);
      } else if (r.status === 401) {
        window.location.assign(`${SIGN_IN_PAGE}?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      }
    });
  }, []);
  const search = useCallback((q: string) => searchEverything(q, you?.handle ?? "", listed.sessions), [you, listed]);
  const doors = useLocalStations();
  const tasks = useHasTasks();
  return { tasks, you, lists: sideLists(listed.sessions, chats, listed.stations, t, doors), here: hereOf(place), bell, search };
}
