// A driven session's page's actions (#222, #316): each one call to the hub's API, which checks the input against the same fields as the
// MCP tools and runs the same domain operation (backend/domain/drive.ts) as the person signed in.
import { call } from "@/client/hub";
import type { AnswerSessionBody } from "@/client/hub-types";
import { done } from "../../run-as";

type At = { station: string; session: string };

/** The session in the path, its station in the body. */
const at = ({ station, session }: At) => ({ params: { session }, body: { station } });

/** A page of the session's history before `before` (null: the newest), and the seq the live stream goes on after. */
export async function history(input: At & { before: string | null }) {
  const query = { station: input.station, ...(input.before ? { before: input.before } : {}) };
  return done(call("readSession", { params: { session: input.session }, query }), r => ({ page: r.page, seq: r.seq }));
}

/** Sends the session a prompt. */
export async function prompt(input: At & { text: string }) {
  return done(call("promptSession", { params: { session: input.session }, body: { station: input.station, text: input.text } }));
}

/** Cancels the session's turn. */
export async function cancel(input: At) {
  return done(call("cancelSession", at(input)));
}

/** Answers a request the session waits on: a permission option, or a question's values (or "decline"). */
export async function answer(input: At & { request: string; option?: string; values?: Record<string, unknown> }) {
  const { station, session, values, ...rest } = input;
  // The hub checks the values against the question's fields (FIELDS.formValues).
  const body = { station, ...rest, ...(values && { values: values as AnswerSessionBody["values"] }) };
  return done(call("answerSession", { params: { session }, body }));
}

/** Switches the session's permission mode. */
export async function mode(input: At & { mode: string }) {
  return done(call("setSessionMode", { params: { session: input.session }, body: { station: input.station, mode: input.mode } }));
}

/** Reloads the session: its station restarts it so it reads its plugins, skills and MCP servers again (#245). */
export async function reload(input: At) {
  return done(call("reloadSession", at(input)));
}
