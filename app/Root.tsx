import { Outlet } from "@tanstack/react-router";
import { DisplaySettings } from "next-app-kit-ui";
import { useDisplay } from "@/client/display";
import type { Language } from "@/client/language";
import { FORMAT } from "@/components/dates";
import { TooltipProvider } from "@/components/ui/tooltip";

/** Around every page: the display settings and the tooltips. */
export function Root({ lang }: { lang: Language }) {
  const display = useDisplay();
  return (
    <DisplaySettings lang={lang} display={display} format={FORMAT}>
      <TooltipProvider delayDuration={300}>
        <Outlet />
      </TooltipProvider>
    </DisplaySettings>
  );
}

/** An address no page answers. */
export function NotFound({ text }: { text: { title: string; body: string } }) {
  return (
    <main className="grid min-h-dvh place-items-center text-center">
      <div>
        <h1 className="text-2xl font-bold">{text.title}</h1>
        <p className="text-muted-foreground">{text.body}</p>
      </div>
    </main>
  );
}
