// The languages the pages speak (#316): the UI's own copy of the list, which the hub keeps too (backend/language.ts) for its mails.

/** The languages, the first the default. */
export const LANGUAGES = ["en", "de"] as const;
/** One of the languages the pages speak. */
export type Language = (typeof LANGUAGES)[number];
/** The cookie that keeps the language the person picked. */
export const LANGUAGE_COOKIE = "lang";

/** Whether a string is one of the languages the pages speak. */
export const isLanguage = (s: string): s is Language => (LANGUAGES as readonly string[]).includes(s);

/** The language the pages speak here: the one the person picked, else the first of the browser's they speak, else the first. */
export function pageLanguage(cookie = document.cookie, asked: readonly string[] = navigator.languages): Language {
  const picked = cookie.match(new RegExp(`(?:^|;\\s*)${LANGUAGE_COOKIE}=([^;]*)`))?.[1];
  const found = [picked, ...asked.map(tag => tag.slice(0, 2).toLowerCase())].find(x => x !== undefined && isLanguage(x));
  return (found as Language | undefined) ?? LANGUAGES[0];
}

/** Keeps the person's pick in a cookie (the hub's mails read it too) and shows the page again in it. */
export function chooseLanguage(lang: Language): void {
  document.cookie = `${LANGUAGE_COOKIE}=${lang};path=/;max-age=31536000;samesite=lax`;
  location.reload();
}
