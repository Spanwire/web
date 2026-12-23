// What a driven session waits on (#222): a permission prompt answered with one of its options, a question answered with its form.
// Permission prompts come as ACP's session/request_permission (acp-connection.ts) and go when answered here or elsewhere: the first answer
// wins (ADR 0055). Questions (ACP's elicitation, still unstable there) come from the session's state and are answered over /api/v1.
import { useState, type FormEvent } from "react";
import type { OpenRequest } from "@/client/types";
import type { Asking } from "./use-session-thread";
import { fill } from "@/components/fill";
import { useToast } from "@/components/shell/Toasts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useSessionSource } from "./session-source";
import type { SessionCopy } from "./copy";

type Property = { type?: string; title?: string; description?: string; enum?: string[]; oneOf?: { const: string; title?: string }[] };
type Form = { properties?: Record<string, Property>; required?: string[] };

/** Sends the answer and says how that went. */
function useAnswer(q: OpenRequest, t: SessionCopy) {
  const say = useToast();
  const source = useSessionSource();
  const [busy, setBusy] = useState(false);
  return {
    busy,
    send: async (a: { option?: string; values?: Record<string, unknown> }) => {
      setBusy(true);
      const r = await source.answer({ request: String(q.id), ...a });
      setBusy(false);
      say(r.ok, r.ok ? t.answered : `${t.failed} ${r.error}`);
    },
  };
}

/** A permission prompt: one button per option. */
function Permission({ a, t }: { a: Asking; t: SessionCopy }) {
  const say = useToast();
  return (
    <div className="flex flex-wrap gap-2">
      {a.request.options.map(o => (
        <Button
          key={o.optionId}
          type="button"
          size="sm"
          variant={o.kind.startsWith("reject") ? "secondary" : "default"}
          onClick={() => {
            a.answer(o.optionId);
            say(true, t.answered);
          }}
        >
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
function Question({ q, t }: { q: OpenRequest; t: SessionCopy }) {
  const { busy, send } = useAnswer(q, t);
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

/** How a question is answered: who did, or its form. */
function Answer({ q, t }: { q: OpenRequest; t: SessionCopy }) {
  if (q.answeredBy) {
    return <p className="text-sm text-muted-foreground">{fill(t.answeredBy, { name: q.answeredBy })}</p>;
  }
  return <Question q={q} t={t} />;
}

/** The permission prompts and questions the session waits on, newest last; nothing when it waits on none. */
export function NeedsYou({ asking, questions, t }: { asking: Asking[]; questions: OpenRequest[]; t: SessionCopy }) {
  const open = questions.filter(q => q.kind === "question");
  if (!asking.length && !open.length) {
    return null;
  }
  return (
    <section aria-labelledby="needs-h" className="grid gap-3 rounded-lg border border-warning bg-card px-5 py-4" data-testid="needs-you">
      <h2 id="needs-h" className="text-data font-semibold">
        {t.needsYou}
      </h2>
      {asking.map(a => (
        <div key={a.request.toolCall.toolCallId} className="grid gap-2" data-testid="request" data-kind="permission">
          <p className="text-sm font-medium break-words">{fill(t.permissionTitle, { title: a.request.toolCall.title ?? "" })}</p>
          <Permission a={a} t={t} />
        </div>
      ))}
      {open.map(q => (
        <div key={String(q.id)} className="grid gap-2" data-testid="request" data-kind="question">
          <p className="text-sm font-medium break-words">{fill(t.questionTitle, { title: q.title })}</p>
          <Answer q={q} t={t} />
        </div>
      ))}
    </section>
  );
}
