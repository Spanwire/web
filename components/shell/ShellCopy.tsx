import { createContext, useContext, type ReactNode } from "react";

/** The shell's words its client parts need wherever a page renders them (the menu button in a page's header), handed down once by AppShell. */
export type ShellWords = { openSideBar: string };

const WORDS = createContext<ShellWords>({ openSideBar: "Open the side bar" });

/** Hands the shell's words to its client parts below. */
export function ShellCopy({ value, children }: { value: ShellWords; children: ReactNode }) {
  return <WORDS.Provider value={value}>{children}</WORDS.Provider>;
}

/** The shell's words, in the person's language. */
export const useShellCopy = () => useContext(WORDS);
