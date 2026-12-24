import { type FormEvent, type ReactNode } from "react";
import { useDates } from "next-app-kit-ui";
import type { Language } from "@/client/language";
import { copyFor, type Copy } from "@/components/copy";
import { hubRefusalText } from "@/components/failure";
import { fill } from "@/components/fill";
import { Icon, NAV_ICONS, TONE_ICONS } from "@/components/icons";
import Link from "@/components/Link";
import { Page } from "@/components/shell/AppShell";
import { AppShell } from "@/components/shell/Shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { addedText, usePair, type Org, type Pairing, type PairStep } from "./pair";

const CARD = "rounded-2xl border border-border bg-card";
type PairCopy = Copy["pair"];

/** A labelled field with its hint under it, outside the label so the field's name stays short; the hint is its description. */
function Field({ label, hint, hintId, children }: { label: string; hint: string; hintId: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label className="grid gap-1.5">
        <span className="text-[0.8125rem] font-medium">{label}</span>
        {children}
      </label>
      <span id={hintId} className="text-data text-muted-foreground">
        {hint}
      </span>
    </div>
  );
}

/** What went wrong in a form, read out as it appears. */
function Problem({ text }: { text: string | null }) {
  if (!text) {
    return null;
  }
  return (
    <p role="alert" className="text-destructive">
      {text}
    </p>
  );
}

/** The code's field: in capitals and monospace as the station prints it, never corrected by the browser. */
function CodeInput({ typed, shape }: { typed: string; shape: boolean }) {
  return (
    <Input
      name="code"
      required
      maxLength={20}
      defaultValue={typed}
      autoComplete="off"
      autoCapitalize="characters"
      spellCheck={false}
      aria-invalid={shape || undefined}
      aria-describedby="pair-code-hint"
      className="font-mono tracking-[0.12em] uppercase"
    />
  );
}

/** The field for a code, when the address brought none or one that can't be a code. */
function EnterCode({ typed, shape, lookUp, t }: { typed: string; shape: boolean; lookUp: (typed: string) => void; t: PairCopy }) {
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    lookUp(String(new FormData(e.currentTarget).get("code") ?? ""));
  }
  return (
    <form aria-labelledby="pair-enter" className={`${CARD} grid max-w-md gap-3 p-4`} onSubmit={submit}>
      <h2 id="pair-enter" className="font-semibold">
        {t.enterTitle}
      </h2>
      <Field label={t.code} hint={t.codeHint} hintId="pair-code-hint">
        <CodeInput typed={typed} shape={shape} />
      </Field>
      <Problem text={shape ? t.codeShape : null} />
      <div>
        <Button type="submit">{t.lookUp}</Button>
      </div>
    </form>
  );
}

/** One line of what the station reports: its label and its value. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

const MONO = "font-mono text-data";

/** The folders the station's sessions may run in, one per line. */
export function Folders({ roots, none }: { roots: string[]; none: string }) {
  if (!roots.length) {
    return none;
  }
  return (
    <ul className="grid gap-0.5">
      {roots.map(r => (
        <li key={r} className={MONO}>
          {r}
        </li>
      ))}
    </ul>
  );
}

/** What the station reports of itself, as it reported it, and when its code runs out. */
function Report({ pairing, t }: { pairing: Pairing; t: PairCopy }) {
  const clock = useDates("clock");
  return (
    <section aria-labelledby="pair-details" className={`${CARD} grid gap-3 p-4`}>
      <h3 id="pair-details" className="text-sm font-semibold">
        {t.details}
      </h3>
      <dl className="grid gap-2">
        <Fact label={t.code}>
          <span data-testid="pair-code" className="font-mono text-lg font-semibold tracking-[0.12em]">
            {pairing.userCode}
          </span>
        </Fact>
        <Fact label={t.localName}>{pairing.name}</Fact>
        <Fact label={t.hostname}>{pairing.hostname}</Fact>
        <Fact label={t.os}>{pairing.os}</Fact>
        <Fact label={t.version}>{pairing.version}</Fact>
        <Fact label={t.roots}>
          <Folders roots={pairing.roots} none={t.noRoots} />
        </Fact>
        <Fact label={t.startDir}>{pairing.startDir ? <span className={MONO}>{pairing.startDir}</span> : t.homeFolder}</Fact>
        <Fact label={t.boundary}>{pairing.boundary === "presence" ? t.boundaryPresence : t.boundaryConnected}</Fact>
        <Fact label={t.expires}>
          <time dateTime={pairing.expiresAt}>{fill(t.expiresAt, { time: clock(pairing.expiresAt) })}</time>
        </Fact>
      </dl>
    </section>
  );
}

/** The owner of the station: the person, or one of the organizations they are an admin of; shown only when there is a choice. */
function OwnerField({ orgs, t }: { orgs: Org[]; t: PairCopy }) {
  if (!orgs.length) {
    return null;
  }
  return (
    <label className="grid gap-1.5">
      <span className="text-[0.8125rem] font-medium">{t.owner}</span>
      <NativeSelect name="orgId" defaultValue="">
        <NativeSelectOption value="">{t.ownerYou}</NativeSelectOption>
        {orgs.map(o => (
          <NativeSelectOption key={o.id} value={o.id}>
            {o.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </label>
  );
}

/** The check before approving: the code on the person's own terminal is what ties the station to them. */
function Check({ t }: { t: PairCopy }) {
  return (
    <div role="note" className="grid gap-1 rounded-lg bg-warning-soft px-5 py-4">
      <strong className="flex items-baseline gap-2">
        <Icon icon={TONE_ICONS.attention} className="text-warning" />
        {t.check}
      </strong>
      <span className="text-sm text-warning">{t.checkWhy}</span>
    </div>
  );
}

type AskingProps = {
  step: Extract<PairStep, { step: "asking" }>;
  error: string | null;
  pending: boolean;
  approve: (name: string, orgId: string) => void;
  refuse: () => void;
  c: Copy;
};

/** The form that approves the station (its name in Spanwire, its owner) or refuses it. */
function Decide({ step, error, pending, approve, refuse, c }: AskingProps) {
  const t = c.pair;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    approve(String(f.get("name") ?? ""), String(f.get("orgId") ?? ""));
  }
  return (
    <form aria-label={fill(t.askingTitle, { name: step.pairing.name })} className={`${CARD} grid gap-4 p-4`} onSubmit={submit}>
      <Field label={t.name} hint={t.nameHint} hintId="pair-name-hint">
        <Input name="name" required maxLength={64} defaultValue={step.pairing.name} aria-describedby="pair-name-hint" />
      </Field>
      <OwnerField orgs={step.orgs} t={t} />
      <Problem text={error && `${c.failed} ${error}`} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {t.approve}
        </Button>
        <Button type="button" variant="secondary" disabled={pending} onClick={refuse}>
          {t.refuse}
        </Button>
      </div>
    </form>
  );
}

/** A station asking: the check, what it reports, and the form that decides. */
function Asking(props: AskingProps) {
  const t = props.c.pair;
  return (
    <div className="grid max-w-2xl gap-4">
      <h2 className="text-lg font-semibold">{fill(t.askingTitle, { name: props.step.pairing.name })}</h2>
      <Check t={t} />
      <Report pairing={props.step.pairing} t={t} />
      <Decide {...props} />
    </div>
  );
}

/** How the page ended: a line in its tone, and where to go from there. */
function Ended({ tone, text, children }: { tone: keyof typeof TONE_ICONS; text: string; children?: ReactNode }) {
  return (
    <div className={`${CARD} grid max-w-2xl gap-3 p-4`}>
      <output className="flex items-baseline gap-2">
        <Icon icon={TONE_ICONS[tone]} className={tone === "done" ? "text-success" : "text-muted-foreground"} />
        {text}
      </output>
      {children && <div>{children}</div>}
    </div>
  );
}

/** A link back to the field, for another code. */
export function Another({ t }: { t: PairCopy }) {
  return (
    <Button asChild variant="secondary">
      <Link href="/pair">{t.another}</Link>
    </Button>
  );
}

type End = Exclude<PairStep, { step: "enter" | "reading" | "asking" }>;

/** The end the page came to: the station added (and a link to it), refused, gone, too many tries, signed out, or refused by the hub. */
export function Ending({ step, c }: { step: End; c: Copy }) {
  const t = c.pair;
  if (step.step === "added") {
    return (
      <Ended tone="done" text={addedText(t, step.handle)}>
        <Button asChild>
          <Link href={`/sessions/${encodeURIComponent(step.station.id)}`}>{fill(t.openStation, { name: step.station.name })}</Link>
        </Button>
      </Ended>
    );
  }
  if (step.step === "failed") {
    return (
      <Ended tone="failed" text={`${c.failed} ${hubRefusalText(c, step.refusal)}`}>
        <Another t={t} />
      </Ended>
    );
  }
  if (step.step === "gone") {
    return (
      <Ended tone="attention" text={t.gone}>
        <Another t={t} />
      </Ended>
    );
  }
  return <Ended tone={step.step === "limited" ? "attention" : "info"} text={t[step.step]} />;
}

type BodyProps = Omit<ReturnType<typeof usePair>, "error"> & { error: string | null; c: Copy };

/** What the page shows at its step. */
function Body({ step, error, pending, lookUp, approve, refuse, c }: BodyProps) {
  if (step.step === "enter") {
    return <EnterCode key={step.typed} typed={step.typed} shape={step.shape} lookUp={lookUp} t={c.pair} />;
  }
  if (step.step === "reading") {
    return <output className="block text-sm text-muted-foreground">{c.pair.reading}</output>;
  }
  if (step.step === "asking") {
    return <Asking step={step} error={error} pending={pending} approve={approve} refuse={refuse} c={c} />;
  }
  return <Ending step={step} c={c} />;
}

/**
 * The Pair page (#398, Spanwire ADR 0080): a station installed without a token prints a code and a link here. The person compares the code,
 * reads what the station reports, and approves it (its name, and an organization as owner where they may) or refuses it. What it shows is
 * usePair's.
 */
export function PairView({ lang }: { lang: Language }) {
  const c = copyFor(lang);
  const { error, ...pair } = usePair();
  return (
    <AppShell lang={lang} place={{ nav: "stations", here: c.pair.title }}>
      <Page title={c.pair.title} icon={NAV_ICONS.stations} intro={c.pair.intro}>
        <Body {...pair} error={error ? hubRefusalText(c, error) : null} c={c} />
      </Page>
    </AppShell>
  );
}
