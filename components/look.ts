import type { Look } from "next-app-kit-ui";

// How the kit's account cards and sign-in form look in Spanwire (Conversation): the same classes as the shadcn/ui components on the brand's tokens.
const BUTTON =
  "inline-flex cursor-pointer items-baseline justify-center gap-1.5 rounded-2xl border border-border bg-card px-3 py-2 tabular-nums text-label leading-4 font-medium tracking-[0.02em] text-foreground hover:bg-muted disabled:opacity-50";
const PRIMARY =
  "inline-flex cursor-pointer items-baseline justify-center gap-1.5 rounded-full border border-primary bg-primary px-4 py-2 text-[14px] leading-5 font-medium text-primary-foreground hover:bg-primary-hover disabled:opacity-50";

/** Class names by what each part of the kit's cards is for. */
export const LOOK: Look = {
  heading: "text-base leading-tight font-semibold",
  panel: "grid gap-3 rounded-2xl border border-border bg-card p-5",
  title: "text-[0.9375rem] leading-6 font-semibold tracking-[-0.01em]",
  intro: "text-sm text-muted-foreground",
  list: "divide-y divide-grid",
  row: "flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm",
  detail: "tabular-nums text-label text-muted-foreground",
  fields: "flex flex-wrap items-end gap-3",
  label: "flex flex-col gap-1.5 text-[0.8125rem] font-medium",
  field:
    "h-9 min-w-0 rounded-md border border-input bg-background px-3 py-1.5 text-sm font-normal text-foreground outline-none placeholder:text-faint focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring",
  button: BUTTON,
  primary: PRIMARY,
  link: "text-foreground underline underline-offset-4 hover:text-primary",
  note: "text-data text-muted-foreground",
  error: "text-data text-destructive",
  token: "block rounded-sm border border-warning bg-warning-soft p-2 font-mono text-data break-all",
  dialog: "m-auto w-[min(480px,calc(100vw-2rem))] rounded-lg border border-border bg-popover p-5 text-popover-foreground shadow-raised backdrop:bg-black/60",
  body: "grid gap-3 text-sm",
  actions: "flex justify-end gap-2",
  cancel: BUTTON,
  confirm:
    "inline-flex cursor-pointer items-baseline rounded-2xl border border-border bg-card px-3 py-2 tabular-nums text-label leading-4 font-medium text-destructive hover:bg-destructive-soft",
  stack: "flex flex-col gap-3",
};
