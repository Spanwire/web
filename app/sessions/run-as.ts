// What the Stations pages' actions share (#316): one hub call's answer as the components take it, its refusal in the page's language
// (components/failure.ts), and empty optional fields left out of what is sent.
import type { Answer } from "@/client/hub";
import { isLanguage } from "@/client/language";
import { copyFor } from "@/components/copy";
import { hubRefusalText } from "@/components/failure";

/** What an action answered: its value, or the error in the person's language. */
export type Done<T> = { ok: true; value: T } | { ok: false; error: string };

/** The page's copy, by the language the page is in (<html lang>). */
function pageCopy() {
  const lang = typeof document === "undefined" ? "en" : document.documentElement.lang;
  return copyFor(isLanguage(lang) ? lang : "en");
}

/** The hub's answer as Done, its value through `map` when given. */
export async function done<T, U = T>(answer: Promise<Answer<T>>, map?: (value: T) => U): Promise<Done<U>> {
  const r = await answer;
  if (!r.ok) {
    return { ok: false, error: hubRefusalText(pageCopy(), r) };
  }
  return { ok: true, value: map ? map(r.value) : (r.value as unknown as U) };
}

/** The fields that were given: undefined and empty text left out. */
export function given<T extends object>(input: T): Partial<T> {
  return Object.fromEntries(Object.entries(input).filter(([, x]) => x !== undefined && !(typeof x === "string" && !x.trim()))) as Partial<T>;
}
