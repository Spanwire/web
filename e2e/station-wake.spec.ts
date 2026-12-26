// Waking a switched-off machine from the Stations page (#61, Spanwire/spanwire#322): the Wake button of an offline station whose machine
// can be woken, "Waking…" once it was asked, and the wake-up packet the hub sends through another online station in the same network.
import { expect, test } from "./fixtures";
import { FakeStation, fixture } from "../tests/fake-station";
import { addStation, connectDrivenStation, signInWithWorkspace } from "./seed";

test("the Stations page wakes a switched-off machine through a station in its network", async ({ page, baseURL }) => {
  await signInWithWorkspace(page, "wake@example.com", "Wake");
  // devbox connects with the driven snapshot, which names its network; bench joins the same network under another card's address.
  const devbox = await connectDrivenStation(page, baseURL!, "devbox");
  const snap = fixture<{ station: Record<string, unknown> }>("snapshot-driven.json");
  const bench = new FakeStation(req => fetch(req), baseURL!, await addStation(page, "bench"));
  expect((await bench.connect()).status).toBe(200);
  const network = { mac: "00:00:5e:00:53:02", address: "192.0.2.11/24", broadcast: "192.0.2.255", gatewayMac: "00:00:5e:00:53:fe" };
  expect((await bench.sendSnapshot({ ...snap, station: { ...snap.station, network } })).status).toBe(204);

  // devbox goes away: its row offers to wake it, and names no address.
  await devbox.disconnect();
  const row = page.getByTestId("station").filter({ hasText: "devbox" });
  const wake = row.getByRole("button", { name: "Wake devbox" });
  await expect(wake).toBeVisible();
  await expect(row).not.toContainText("192.0.2");

  // Asking sends the packet from bench, and the row waits for the machine.
  await wake.click();
  await expect(row).toContainText("Waking…");
  await expect
    .poll(() => bench.commands.filter(c => c.action === "wake_peer").map(c => c.args))
    .toEqual([{ mac: "00:00:5e:00:53:01", broadcast: "192.0.2.255" }]);
});
