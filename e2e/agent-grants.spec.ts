// What an agent may do for its person (#72, Spanwire #289): off until switched on in the agent's settings, kept by the hub, and a call the
// agent wasn't allowed stands in its log.
import { expect, test } from "./fixtures";
import { makeAgent, signInWithWorkspace } from "./seed";

const PROTOCOL = "2026-07-28";
const TOOL = "stop_session";

/** The agent calls TOOL at /mcp with its token; whether the hub refused it. */
async function stopRefused(baseURL: string, token: string): Promise<boolean> {
  const res = await fetch(`${baseURL}/mcp`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": PROTOCOL,
      "mcp-method": "tools/call",
      "mcp-name": TOOL,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: TOOL,
        arguments: { session: "none" },
        _meta: {
          "io.modelcontextprotocol/protocolVersion": PROTOCOL,
          "io.modelcontextprotocol/clientInfo": { name: "e2e", version: "0" },
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });
  const { result } = (await res.json()) as { result?: { isError?: boolean } };
  return result?.isError === true;
}

test("an agent's switches are off, stay as they are set, and what it tried is in its log", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "granter@example.com", "Granting");
  await page.goto("/agents");
  const dialog = await makeAgent(page, "Granting", "lead");
  const token = (await dialog.getByTestId("agent-token").textContent())!.trim();
  expect(await stopRefused(baseURL!, token)).toBe(true);

  await page.goto("/agents");
  await page.getByTestId("agent-row").getByRole("link", { name: "lead" }).click();
  const grants = page.getByTestId("agent-grants");
  await expect(grants.getByRole("checkbox")).toHaveCount(4);
  await expect(grants.getByRole("checkbox", { checked: true })).toHaveCount(0);
  const call = page.getByTestId("agent-call");
  await expect(call).toHaveCount(1);
  await expect(call).toContainText("Stop a session");
  await expect(call).toContainText("Refused");

  await grants.getByRole("checkbox", { name: "Start sessions" }).check();
  await grants.getByRole("checkbox", { name: "Read sessions and write to them" }).check();
  const reach = grants.getByRole("combobox", { name: "Which sessions: Read sessions and write to them" });
  await expect(reach).toHaveValue("own");
  const saved = page.waitForResponse(r => r.request().method() === "PATCH" && r.request().postData() === '{"read":"all"}');
  await reach.selectOption("all");
  expect((await saved).status()).toBe(200);

  await page.reload();
  await expect(grants.getByRole("checkbox", { name: "Start sessions" })).toBeChecked();
  await expect(reach).toHaveValue("all");
  await expect(grants.getByRole("checkbox", { checked: true })).toHaveCount(2);
});
