// The web UI's entry (#316, ADR 0073): the document's language and theme before the first paint, then the router.
import "@fontsource/geist-mono/400.css";
import "@fontsource/geist-mono/500.css";
import "@fontsource/geist-mono/600.css";
import { RouterProvider } from "@tanstack/react-router";
import { displayOfCookies, themeAttribute } from "next-app-kit/display";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ROUTER } from "@/app/routes";
import "@/app/globals.css";
import { pageLanguage } from "./language";

const HTML = document.documentElement;
HTML.lang = pageLanguage();
const THEME = themeAttribute(displayOfCookies(document.cookie).theme);
if (THEME) {
  HTML.dataset.theme = THEME;
}
// Geist Mono for data, which the brand's theme reads as --font-mono-loaded (ADR 0059); text keeps the system's font.
HTML.style.setProperty("--font-mono-loaded", '"Geist Mono"');

const ROOT = document.getElementById("root");
if (ROOT) {
  createRoot(ROOT).render(
    <StrictMode>
      <RouterProvider router={ROUTER} />
    </StrictMode>,
  );
}
