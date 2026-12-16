// A form's action over the hub (#316): the form's fields become one call, a refusal the form's error in the reader's language, and a
// success the form's `done` note, after which the page reads again.
import type { ActionResult, FormAction } from "@/components/ActionForm";
import type { Copy } from "@/components/copy";
import { hubRefusalText } from "@/components/failure";
import type { Answer } from "@/client/hub";

/** A form field as text, "" when missing. */
export const field = (form: FormData, name: string): string => String(form.get(name) ?? "");

/** What a success shows by default: the form's `done` note. */
const noted = (_value: unknown, form: FormData): ActionResult => ({ ok: true, note: field(form, "done") });

/** The form's action: `ask` the hub, then `after` on success (reading the page again), answering as `done` says. */
export function hubAction<T>(
  t: Copy,
  ask: (form: FormData) => Promise<Answer<T>>,
  after: () => void,
  done: (value: T, form: FormData) => ActionResult = noted,
): FormAction {
  return async (_previous, form) => {
    const r = await ask(form);
    if (!r.ok) {
      return { ok: false, error: hubRefusalText(t, r) };
    }
    after();
    return done(r.value, form);
  };
}
