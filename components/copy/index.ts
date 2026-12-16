import type { Language } from "@/client/language";
import { DE } from "./de";
import { EN, type Copy } from "./en";

const COPY: Record<Language, Copy> = { en: EN, de: DE };

/** The strings of one language. */
export const copyFor = (lang: Language): Copy => COPY[lang];
export type { Copy };
