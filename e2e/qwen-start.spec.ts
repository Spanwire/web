// Starting a Qwen Code session (#443): on a station that offers Claude Code and Qwen Code (protocol 13, the driven fixture's `agents`) the
// start form asks which one; for Qwen Code it shows the station's model, offers its modes, says what Auto does without asking, and has no
// Remote Control or connectors. The start reaches the station as session/new naming the agent in `spanwire.app/agent`, and the session
// then says its agent and model in the list and on its page.
import { expect, test } from "./fixtures";
import { FakeStation, acpDefault, fixture, type Acp } from "../tests/fake-station";
import { addStation, openStart, signInWithWorkspace } from "./seed";

const MODEL = "qwen4-35b-a3b";
const AGENT_AND_MODEL = `Qwen Code · ${MODEL}`;
const QWEN_SESSION = { sessionId: "5e0a7c31-2b84-4f19-9d6e-7a3c1b0f8e52", shortId: "5e0a7c31", name: "devbox-qw01" };

type Snapshot = { station: Record<string, unknown>; sessions: Record<string, unknown>[] };

/** The station's answer: the new session under its own id, its default for everything else. */
function respond(m: Acp) {
  if (m.method === "session/new") {
    return [{ jsonrpc: "2.0", id: m.id, result: { sessionId: QWEN_SESSION.sessionId, _meta: { "spanwire.app/name": QWEN_SESSION.name } } }];
  }
  return acpDefault(m);
}

/** The driven fixture with the Qwen Code session in it, idle, as the station reports it once started. */
function withQwenSession(): Snapshot {
  const snapshot = fixture<Snapshot>("snapshot-driven.json");
  const like = snapshot.sessions[0]!;
  const qwen = {
    ...like,
    ...QWEN_SESSION,
    status: "idle",
    state: "done",
    stateReason: "",
    firstRequest: "tidy the changelog",
    agent: "qwen-code",
    model: MODEL,
    mode: "auto",
    modes: [],
    requests: [],
    remoteControl: false,
    selection: "all",
  };
  return { ...snapshot, sessions: [...snapshot.sessions, qwen] };
}

test("a Qwen Code session starts from the form and says its agent and model", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "qwen@example.com", "Qwens");
  const st = new FakeStation(req => fetch(req), baseURL!, await addStation(page, "qwen-box"), "13");
  expect((await st.connect()).status).toBe(200);
  expect((await st.sendSnapshot(fixture("snapshot-driven.json"))).status).toBe(204);
  st.respond = respond;

  const dialog = await openStart(page, "qwen-box");
  const form = dialog.getByRole("form", { name: "Start a session" });
  const agent = form.getByRole("combobox", { name: "Works with" });
  await expect(agent).toHaveValue("claude-code");
  await expect(form.getByRole("checkbox", { name: /Remote Control/ })).toBeVisible();
  await agent.selectOption({ label: "Qwen Code" });

  await expect(form.getByRole("textbox", { name: "Model" })).toHaveValue(MODEL);
  await expect(form.getByRole("checkbox", { name: /Remote Control/ })).toHaveCount(0);
  await expect(form.getByTestId("connector-ticks")).toHaveCount(0);
  const mode = form.getByRole("combobox", { name: "Permission mode" });
  await expect(mode.getByRole("option", { name: "Auto edit" })).toHaveCount(1);
  await expect(form.getByTestId("unasked-warning")).toHaveCount(0);
  await mode.selectOption({ label: "Auto" });
  await expect(form.getByTestId("unasked-warning")).toContainText("without asking you first");

  await form.getByLabel(/first request/i).fill("tidy the changelog");
  await form.getByRole("button", { name: "Start session" }).click();
  await expect
    .poll(() => st.acp.find(m => m.method === "session/new")?.params?._meta)
    .toMatchObject({
      "spanwire.app/agent": "qwen-code",
      "spanwire.app/mode": "auto",
      "spanwire.app/remoteControl": false,
    });

  expect((await st.sendSnapshot(withQwenSession())).status).toBe(204);
  const row = page.getByTestId("session").filter({ hasText: QWEN_SESSION.name });
  await expect(row.getByTestId("session-agent")).toHaveText(AGENT_AND_MODEL);
  await expect(page.getByTestId("session").filter({ hasText: "devbox-4b19" }).getByTestId("session-agent")).toHaveText("Claude Code · claude-opus-5-5");

  await row.getByTestId("session-link").click();
  await expect(page.getByText(`On qwen-box · ${AGENT_AND_MODEL}`, { exact: false })).toBeVisible();
  await st.disconnect();
});
