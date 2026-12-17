import { useEffect, useState } from "react";

/** The list `read` answers for the chosen id, read again each round; empty while nothing is chosen. */
export function useListed<T>(chosenId: string | undefined, round: number, read: (id: string) => Promise<T[]>): T[] {
  const [listed, setListed] = useState<T[]>([]);
  useEffect(() => {
    let live = true;
    if (chosenId) {
      void read(chosenId).then(l => live && setListed(l));
    }
    return () => {
      live = false;
    };
  }, [chosenId, round, read]);
  return listed;
}
