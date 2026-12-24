// Pairing a station with a code, the whole way (#398, Spanwire ADR 0080): a station installed without a token starts a pairing, the
// person opens the link it prints, checks the code and approves (or refuses), and the station's next poll brings its token, with which it
// connects like any station.
import { readFileSync } from "node:fs";
import { FakeStation } from "../tests/fake-station";
import { expect, test } from "./fixtures";
import { signInWithWorkspace } from "./seed";

/** The wire protocol the fixtures are written for (wire/fixtures/README.md). */
const PROTOCOL = "10";

type Started = { deviceCode: string; userCode: string; verificationUri: string; verificationUriComplete: string; interval: number };
type Poll = { status: string; token?: string; name?: string; approvedBy?: { handle: string; org: unknown } };

/** What a station without a token sends: no authorization, only its protocol. */
function wire(base: string, path: string, body: unknown): Promise<Response> {
  return fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json", "station-protocol": PROTOCOL },
    body: JSON.stringify(body),
  });
}

/** Starts a pairing as the station in wire/fixtures/pairing-request.json reports itself. */
async function start(base: string): Promise<Started> {
  const res = await wire(base, "/station/v1/pairing", JSON.parse(readFileSync("wire/fixtures/pairing-request.json", "utf8")));
  expect(res.status).toBe(200);
  return (await res.json()) as Started;
}

/** Polls until the pairing is decided, as the station does: a `slow_down` or `pending` waits and asks again. */
async function decided(base: string, deviceCode: string): Promise<Poll> {
  for (let tries = 0; tries < 20; tries++) {
    const res = await wire(base, "/station/v1/pairing/poll", { deviceCode });
    expect(res.status).toBe(200);
    const poll = (await res.json()) as Poll;
    if (poll.status !== "pending" && poll.status !== "slow_down") {
      return poll;
    }
    await new Promise(done => setTimeout(done, 1000));
  }
  throw new Error("the pairing was never decided");
}

test("a station without a token pairs: the person approves its code and the station gets its token and connects", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "pair@example.com", "Pairing");
  const pairing = await start(baseURL!);
  expect(pairing.userCode).toMatch(/^[A-Z]{4}-[A-Z]{4}$/);
  expect(pairing.verificationUriComplete).toBe(`${pairing.verificationUri}?code=${pairing.userCode}`);
  expect((await (await wire(baseURL!, "/station/v1/pairing/poll", { deviceCode: pairing.deviceCode })).json()).status).toBe("pending");

  // The person types the code as they read it off the terminal: small letters, no dash.
  await page.goto("/pair");
  const enter = page.getByRole("form", { name: "Enter the station's code" });
  await enter.getByRole("textbox", { name: "Code", exact: true }).fill(pairing.userCode.replace("-", "").toLowerCase());
  await enter.getByRole("button", { name: "Continue" }).click();
  const form = page.getByRole("form", { name: "devbox asks to join Spanwire" });
  await expect(form).toBeVisible();
  await expect(page.getByTestId("pair-code")).toHaveText(pairing.userCode);
  await expect(page.getByText("Only approve if this code is on a terminal in front of you.")).toBeVisible();
  await expect(page.getByText("/home/you/projects").first()).toBeVisible();
  await expect(form.getByRole("textbox", { name: "Name in Spanwire", exact: true })).toHaveValue("devbox");
  await form.getByRole("textbox", { name: "Name in Spanwire", exact: true }).fill("paired-box");
  await form.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText(/^Added\. On the station's terminal, confirm that @\S+ approved it/)).toBeVisible();

  const approved = await decided(baseURL!, pairing.deviceCode);
  expect(approved).toMatchObject({ status: "approved", name: "paired-box", approvedBy: { org: null } });
  expect(approved.token).toMatch(/^sta_/);
  await expect(page.getByText(`@${approved.approvedBy!.handle} approved it`)).toBeVisible();

  // The token is the station's own: it connects with it and shows online under the name the person gave it.
  const st = new FakeStation(req => fetch(req), baseURL!, approved.token!, PROTOCOL);
  expect((await st.connect()).status).toBe(200);
  await page.getByRole("link", { name: "Open paired-box" }).click();
  await expect(page.getByTestId("station")).toHaveAttribute("data-online", "true");
  await st.disconnect();
});

test("a refused code tells the station so, and the link it printed opens the page on that code", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "refuse@example.com", "Refusing");
  const pairing = await start(baseURL!);
  const link = new URL(pairing.verificationUriComplete);
  await page.goto(link.pathname + link.search);
  const form = page.getByRole("form", { name: "devbox asks to join Spanwire" });
  await form.getByRole("button", { name: "Refuse" }).click();
  await expect(page.getByText("Refused. The station hears so and stops; nothing was added.")).toBeVisible();
  expect(await decided(baseURL!, pairing.deviceCode)).toEqual({ status: "refused" });
});
