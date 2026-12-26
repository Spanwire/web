// What a driven session waits on (#222): a permission prompt answered with one of its options, a question answered with its form.
// Permission prompts come as ACP's session/request_permission (acp-connection.ts) and go when answered here or elsewhere: the first answer
// wins (ADR 0055). Questions (ACP's elicitation, still unstable there) come from the session's state and are answered over /api/v1.
import { LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { OpenRequest } from "@/client/types";
import type { Asking, Taken } from "./use-session-thread";
import { fill } from "@/components/fill";
import { useToast } from "@/components/shell/Toasts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useSessionSource } from "./session-source";
import type { SessionCopy } from "./copy";

type Property = { type?: string; title?: string; description?: string; enum?: string[]; oneOf?: { const: string; title?: string }[] };
type Form = { properties?: Record<string, Property>; required?: string[] };

/** Sends the answer; `onAnswered` once the session took it, a toast when it failed. */
function useAnswer(q: OpenRequest, onAnswered: () => void, t: SessionCopy) {
  const say = useToast();
  const source = useSessionSource();
  const [busy, setBusy] = useState(false);
  return {
    busy,
    send: async (a: { option?: string; values?: Record<string, unknown> }) => {
      setBusy(true);
      const r = await source.answer({ request: String(q.id), ...a });
      setBusy(false);
      if (r.ok) {
        onAnswered();
      } else {
        say(false, `${t.failed} ${r.error}`);
      }
    },
  };
}

/** A permission prompt: one button per option, all disabled while the one picked is sent; the page says how sending the answer went. */
function Permission({ a }: { a: Asking }) {
  return (
    <div className="flex flex-wrap gap-2" aria-busy={a.sending !== null}>
      {a.request.options.map(o => (
        <Button
          key={o.optionId}
          type="button"
          size="sm"
          variant={o.kind.startsWith("reject") ? "secondary" : "default"}
          disabled={a.sending !== null}
          data-sending={a.sending === o.optionId || undefined}
          onClick={() => a.answer(o.optionId)}
        >
          {a.sending === o.optionId && <LoaderCircle aria-hidden="true" className="animate-spin" />}
          {o.name}
        </Button>
      ))}
    </div>
  );
}

/** One field of a question's form. */
function Field({ name, p, required }: { name: string; p: Property; required: boolean }) {
  const choices = p.enum?.map(c => ({ value: c, label: c })) ?? p.oneOf?.map(o => ({ value: o.const, label: o.title ?? o.const }));
  const label = p.title || name;
  if (p.type === "boolean") {
    return (
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name={name} /> {label}
      </label>
    );
  }
  return (
    <label className="grid gap-1 text-sm">
      <span className="font-medium">{label}</span>
      {p.description && <span className="text-label text-muted-foreground">{p.description}</span>}
      {choices ? (
        <NativeSelect name={name} required={required}>
          {choices.map(c => (
            <NativeSelectOption key={c.value} value={c.value}>
              {c.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      ) : (
        <Input name={name} required={required} type={p.type === "number" || p.type === "integer" ? "number" : "text"} />
      )}
    </label>
  );
}

/** The form's values, typed as the schema says. */
function valuesOf(form: Form, data: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [name, p] of Object.entries(form.properties ?? {})) {
    const raw = data.get(name);
    if (p.type === "boolean") {
      out[name] = raw === "on";
    } else if (typeof raw === "string" && raw !== "") {
      out[name] = p.type === "number" || p.type === "integer" ? Number(raw) : raw;
    }
  }
  return out;
}

/** A question: its form, answered or declined. */
function Question({ q, onAnswered, t }: { q: OpenRequest; onAnswered: () => void; t: SessionCopy }) {
  const { busy, send } = useAnswer(q, onAnswered, t);
  const form = (q.schema ?? {}) as Form;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    send({ values: valuesOf(form, new FormData(e.currentTarget)) });
  }
  return (
    <form className="grid gap-2" onSubmit={submit}>
      {Object.entries(form.properties ?? {}).map(([name, p]) => (
        <Field key={name} name={name} p={p} required={(form.required ?? []).includes(name)} />
      ))}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy}>
          {t.answer}
        </Button>
        <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => send({ option: "decline" })}>
          {t.decline}
        </Button>
      </div>
    </form>
  );
}

/** What a request asks, as its line says it. */
const titleOf = (kind: string, title: string, t: SessionCopy) => fill(kind === "question" ? t.questionTitle : t.permissionTitle, { title });

/** An answered request as one quiet line: what was asked, cut short where it is long, and who answered it first (ADR 0055) when the hub says. */
function Answered({ x, t }: { x: Taken; t: SessionCopy }) {
  const title = titleOf(x.kind, x.title, t);
  return (
    <p className="flex min-w-0 px-3 text-[12px] text-muted-foreground" data-testid="answered" data-kind={x.kind}>
      <span className="truncate" title={title}>
        {title}
      </span>
      <span className="max-w-[60%] shrink-0 truncate whitespace-pre">{` · ${x.by ? fill(t.answeredBy, { name: x.by }) : t.answered}`}</span>
    </p>
  );
}

type WaitingProps = { asking: Asking[]; open: OpenRequest[]; onAnswered: () => void; t: SessionCopy };

/** The permission prompts and questions still to be answered, newest last, in the frame that says they need the person. */
function Waiting({ asking, open, onAnswered, t }: WaitingProps) {
  return (
    <section aria-labelledby="needs-h" className="grid gap-3 rounded-lg border border-warning bg-card px-5 py-4" data-testid="needs-you">
      <h2 id="needs-h" className="text-data font-semibold">
        {t.needsYou}
      </h2>
      {asking.map(a => (
        <div key={a.request.toolCall.toolCallId} className="grid gap-2" data-testid="request" data-kind="permission">
          <p className="text-sm font-medium break-words">{titleOf("permission", a.request.toolCall.title ?? "", t)}</p>
          <Permission a={a} />
        </div>
      ))}
      {open.map(q => (
        <div key={String(q.id)} className="grid gap-2" data-testid="request" data-kind="question">
          <p className="text-sm font-medium break-words">{titleOf("question", q.title, t)}</p>
          <Question q={q} onAnswered={onAnswered} t={t} />
        </div>
      ))}
    </section>
  );
}

type Props = { asking: Asking[]; questions: OpenRequest[]; taken: Taken[]; onAnswered: () => void; t: SessionCopy };

/**
 * What the session waits on, and over it, a line each, what someone answered, here or on another client: an answered request leaves the
 * ones to answer and stays as a line, so whoever was about to answer it sees why, and nothing says it still needs them (#56).
 */
export function NeedsYou({ asking, questions, taken, onAnswered, t }: Props) {
  const done = new Set(taken.map(x => x.id));
  const open = questions.filter(q => q.kind === "question" && !done.has(String(q.id)));
  return (
    <>
      {taken.map(x => (
        <Answered key={x.id} x={x} t={t} />
      ))}
      {(asking.length > 0 || open.length > 0) && <Waiting asking={asking} open={open} onAnswered={onAnswered} t={t} />}
    </>
  );
}
