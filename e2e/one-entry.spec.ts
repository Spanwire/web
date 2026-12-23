// One entry per session (#341): two stations on one machine both report every session in its shared ~/.claude. The Sessions page lists
// each once; Continue in Spanwire reaches the station whose folders hold it, and says so when no station's folders do.
import { expect, test, type Page } from "./fixtures";
import { FakeStation, fixture, type WireResult } from "../tests/fake-station";
import { addStation, pickAction } from "./seed";

const sideBar = (page: Page) => page.getByRole("complementary", { name: "Side bar" });

const CONTINUE = "Continue in Spanwire";
const DEV = { id: "22222222-0000-4000-8000-000000000001", name: "dev-terminal", cwd: "/root/coordinator/work/x" };
const BIZ = { id: "22222222-0000-4000-8000-000000000002", name: "biz-terminal", cwd: "/root/business" };
const NOWHERE = { id: "22222222-0000-4000-8000-000000000003", name: "tmp-terminal", cwd: "/tmp" };

type Snap = { station: Record<string, unknown>; sessions: Record<string, unknown>[] };

/** What each station on the machine reports: the same three sessions, with its own folders. */
function snapshot(roots: string[]): Snap {
  const snap = fixture<Snap>("snapshot.json");
  const terminal = snap.sessions[0]!;
  return {
    ...snap,
    station: { ...snap.station, hostname: "shared-box", roots },
    // No first request, so each is labelled by its name (#404).
    sessions: [DEV, BIZ, NOWHERE].map(x => ({ ...terminal, sessionId: x.id, name: x.name, cwd: x.cwd, firstRequest: null })),
  };
}

/** Adds a station on the Sessions page and connects a fake one for it with `roots`. */
async function station(page: Page, baseURL: string, name: string, roots: string[]): Promise<FakeStation> {
  const st = new FakeStation(req => fetch(req), baseURL, await addStation(page, name), "5");
  const takeOver = { shortId: DEV.id.slice(0, 8), name: DEV.name, sessionId: DEV.id };
  st.answer = async c => ({ ok: true, result: (c.action === "take_over" && takeOver) || null }) as WireResult;
  expect((await st.connect()).status).toBe(200);
  expect((await st.sendSnapshot(snapshot(roots))).status).toBe(204);
  return st;
}

test("two stations on one machine show each session once and Continue reaches the right one", async ({ page, baseURL }) => {
  await page.goto(`/api/test/sign-in?email=${encodeURIComponent("uma@example.com")}&next=/sessions`);
  const dev = await station(page, baseURL!, "dev-box", ["/root/coordinator"]);
  const biz = await station(page, baseURL!, "biz-box", ["/root/business"]);

  // The side bar lists each session once, and each station's page only the sessions that belong to it.
  await page.goto("/sessions");
  const nav = sideBar(page).getByRole("navigation", { name: "Navigation" });
  for (const x of [DEV, BIZ, NOWHERE]) {
    await expect(nav.getByRole("link", { name: new RegExp(x.name) })).toHaveCount(1);
  }
  const rows = (name: string) => page.getByTestId("session").filter({ hasText: name });
  await page.goto("/sessions/biz-box");
  await expect(rows(BIZ.name)).toHaveCount(1);
  await expect(rows(DEV.name)).toHaveCount(0);
  await page.goto("/sessions/dev-box");
  await expect(rows(DEV.name)).toHaveCount(1);
  await expect(rows(BIZ.name)).toHaveCount(0);

  await pickAction(rows(DEV.name), CONTINUE);
  const dialog = page.getByRole("dialog", { name: `Continue ${DEV.name} in Spanwire?` });
  await dialog.getByRole("button", { name: CONTINUE }).click();
  await expect.poll(() => dev.commands.filter(c => c.action === "take_over").map(c => c.args.sessionId)).toEqual([DEV.id]);
  expect(biz.commands.filter(c => c.action === "take_over")).toEqual([]);

  // In no station's roots, it stays with the station first by name.
  await page.goto("/sessions/biz-box");
  await pickAction(rows(NOWHERE.name), CONTINUE);
  const outside = page.getByRole("dialog", { name: `Continue ${NOWHERE.name} in Spanwire?` });
  await expect(outside).toContainText("It runs on biz-box, in /tmp, which is outside its folders (/root/business)");
  await expect(outside.getByRole("button", { name: CONTINUE })).toHaveCount(0);
  await dev.disconnect();
  await biz.disconnect();
});
