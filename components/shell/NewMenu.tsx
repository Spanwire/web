import Link from "@/components/Link";
import { useState } from "react";
import { ACTION_ICONS, Icon, ITEM_ICONS, NAV_ICONS } from "@/components/icons";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

/** New's words: the button, and each choice with what it makes. */
export type NewWords = {
  label: string;
  message: string;
  messageHint: string;
  session: string;
  sessionHint: string;
  agent: string;
  agentHint: string;
};

/**
 * New, the side bar's first row (ADR 0059): a dialog with what a person can start, each with what it makes, as the Claude app's new chat
 * is its first button. A message opens Messages' new conversation, a session a station's Start session, an agent the New agent dialog.
 */
export function NewMenu({ t, sessionHref, className }: { t: NewWords; sessionHref: string; className: string }) {
  const [open, setOpen] = useState(false);
  const choices = [
    { href: "/messages?with=new", icon: ITEM_ICONS.chat, title: t.message, hint: t.messageHint },
    { href: sessionHref, icon: ITEM_ICONS.session, title: t.session, hint: t.sessionHint },
    { href: "/agents?new=agent", icon: NAV_ICONS.agents, title: t.agent, hint: t.agentHint },
  ];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${className} font-medium`}>
        <Icon icon={ACTION_ICONS.compose} className="self-center! transform-none! text-muted-foreground" />
        {t.label}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined} className="sm:max-w-[520px]">
          <DialogTitle>{t.label}</DialogTitle>
          <ul className="grid gap-2">
            {choices.map(c => (
              <li key={c.title}>
                <Link href={c.href} onClick={() => setOpen(false)} className="flex items-start gap-3 rounded-xl border border-border p-3.5 hover:bg-muted">
                  <Icon icon={c.icon} className="mt-0.5 self-start! transform-none! text-muted-foreground" />
                  <span className="grid gap-0.5">
                    <b className="font-semibold">{c.title}</b>
                    <small className="text-[13px] text-muted-foreground">{c.hint}</small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
