// Notifications through Web Push (#285, ADR 0064), in Chromium: a person turns notifications on for this device on the Account page, the
// test notification reaches the device's push service, and a driven session's permission prompt does too, with the link to its page; the
// service worker shows what a push carries. The browser's push service is a local one: headless Chromium has none, so the page's
// PushManager hands out a subscription to it, with keys made here, and the spec decrypts what Spanwire sends as the device would.
import { createECDH, randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import { createRequire } from "node:module";
import type { CDPSession } from "@playwright/test";
import { expect, test, type Page } from "./fixtures";
import { connectDrivenStation } from "./seed";
import { fixture } from "../tests/fake-station";

// The full Chromium in its new headless mode: the headless shell Playwright uses by default denies every notification.
test.use({ channel: "chromium" });

/** web-push's own decrypter (RFC 8188), as on the device. */
const ECE = createRequire(import.meta.url)("http_ece") as {
  decrypt: (body: Buffer, p: { version: string; privateKey: ReturnType<typeof createECDH>; authSecret: string }) => Buffer;
};
/** The fixture's driven session and its permission request's title. */
const SESSION = "8b0c6f2e-4d1a-4c3b-9e7f-2a5d1c0b9e84";
const PERMISSION = "git push -u origin fix-login";
/** Where the card says whether push is on. */
const STATE = "push-state";

type Push = { title: string; body: string; url: string; tag: string };
type Received = { authorization: string; push: Push };

/** A push service on a free local port that takes every push (201) and decrypts it with the device's keys. */
/** The port the hub pushes to, the same inside its container (e2e/compose.yaml) and here. */
const PUSH_PORT = Number(process.env.E2E_PUSH_PORT ?? "3102");

async function pushService() {
  const device = createECDH("prime256v1");
  device.generateKeys();
  const auth = randomBytes(16).toString("base64url");
  const received: Received[] = [];
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", c => chunks.push(c));
    req.on("end", () => {
      const plain = ECE.decrypt(Buffer.concat(chunks), { version: "aes128gcm", privateKey: device, authSecret: auth });
      received.push({ authorization: String(req.headers.authorization), push: JSON.parse(plain.toString("utf8")) });
      res.writeHead(201).end();
    });
  });
  // The hub runs in a container (e2e/compose.yaml) and pushes over plain http only to 127.0.0.1 there: the stack's `push` sidecar shares
  // its network and forwards that port to this service, where the tests run (E2E_PUSH_HOST).
  await new Promise<void>(r => server.listen(PUSH_PORT, "0.0.0.0", r));
  const endpoint = `http://127.0.0.1:${PUSH_PORT}/push/${randomBytes(8).toString("hex")}`;
  return { endpoint, p256dh: device.getPublicKey().toString("base64url"), auth, received, close: () => server.close() };
}

/** Makes the page's PushManager subscribe to the local push service. */
async function usePushService(page: Page, s: { endpoint: string; p256dh: string; auth: string }) {
  await page.addInitScript(({ endpoint, p256dh, auth }) => {
    let current: unknown = null;
    const subscription = () => ({
      endpoint,
      options: {},
      toJSON: () => ({ endpoint, expirationTime: null, keys: { p256dh, auth } }),
      unsubscribe: async () => {
        current = null;
        return true;
      },
    });
    PushManager.prototype.subscribe = async function () {
      current = subscription();
      return current as PushSubscription;
    };
    PushManager.prototype.getSubscription = async function () {
      return current as PushSubscription | null;
    };
  }, s);
}

/** The service worker's registration id, through the DevTools protocol. */
async function registrationOf(cdp: CDPSession, origin: string): Promise<string> {
  const found = new Promise<string>(resolve => {
    cdp.on("ServiceWorker.workerRegistrationUpdated", e => {
      const r = e.registrations.find(x => x.scopeURL.startsWith(origin) && !x.isDeleted);
      if (r) {
        resolve(r.registrationId);
      }
    });
  });
  await cdp.send("ServiceWorker.enable");
  return found;
}

/** A notification Chromium displayed, as DevTools records it. */
type Displayed = { registrationId: string; tag: string; title: string; body: string };

/**
 * Records every notification Chromium displays for the page's origin (DevTools' background services, the Application panel's
 * "Notifications"). Chromium logs one when it hands it to the platform, after the service worker's showNotification wrote it.
 *
 * Not `registration.getNotifications()`: Chromium answers it from its notification database synchronized with what the platform says is on
 * display, and deletes every entry written before the call that the platform doesn't list (PlatformNotificationContextImpl, `content/`). It
 * writes a notification to the database first and displays it a task or two later; a poll that lands in between deletes the notification for
 * good, and every later poll answers `[]` (#27).
 */
async function displayedNotifications(cdp: CDPSession): Promise<Displayed[]> {
  const displayed: Displayed[] = [];
  cdp.on("BackgroundService.backgroundServiceEventReceived", ({ backgroundServiceEvent: e }) => {
    if (e.service === "notifications" && e.eventName === "Notification displayed") {
      const meta = Object.fromEntries(e.eventMetadata.map(m => [m.key, m.value]));
      displayed.push({ registrationId: e.serviceWorkerRegistrationId, tag: e.instanceId, title: meta.Title ?? "", body: meta.Body ?? "" });
    }
  });
  await cdp.send("BackgroundService.setRecording", { shouldRecord: true, service: "notifications" });
  await cdp.send("BackgroundService.startObserving", { service: "notifications" });
  return displayed;
}

/**
 * Hands `push` to the page's service worker as its push service would, and waits until Chromium displays what the worker shows. Where a tap
 * leads (the notification's `data.url`) is tests/sw.test.ts's; here the push's `url` is checked as the hub sent it.
 */
async function shown(cdp: CDPSession, displayed: Displayed[], registrationId: string, origin: string, push: Push) {
  await cdp.send("ServiceWorker.deliverPushMessage", { origin, registrationId, data: JSON.stringify(push) });
  await expect.poll(() => displayed.filter(d => d.tag === push.tag)).toEqual([{ registrationId, tag: push.tag, title: push.title, body: push.body }]);
}

test("a device turned on gets the test notification and a session's permission prompt, which links to the session", async ({ page, baseURL }) => {
  const service = await pushService();
  const origin = new URL(baseURL!).origin;
  await page.context().grantPermissions(["notifications"], { origin });
  await usePushService(page, service);
  const cdp = await page.context().newCDPSession(page);
  const registration = registrationOf(cdp, origin);
  const displayed = await displayedNotifications(cdp);

  await page.goto(`/api/test/sign-in?email=${encodeURIComponent("pia@example.com")}&next=/account`);
  const card = page.getByTestId("push-card");
  await expect(card.getByTestId(STATE)).toHaveText("Off for this device");
  await card.getByRole("button", { name: "Turn on" }).click();
  await expect(card.getByTestId(STATE)).toHaveText("On for this device");

  await card.getByRole("button", { name: "Send a test notification" }).click();
  await expect.poll(() => service.received.length).toBe(1);
  expect(service.received[0]).toEqual({
    authorization: expect.stringMatching(/^vapid t=.+, k=/),
    push: { title: "Spanwire", body: "Notifications reach this device.", url: "/account", tag: "push.test" },
  });
  await shown(cdp, displayed, await registration, origin, service.received[0]!.push);
  await card.getByRole("button", { name: "Turn off" }).click();
  await expect(card.getByTestId(STATE)).toHaveText("Off for this device");
  await card.getByRole("button", { name: "Turn on" }).click();
  await expect(card.getByTestId(STATE)).toHaveText("On for this device");

  // The station is added in a second tab: the page's coverage keeps only the scripts of the page it ends on (e2e/fixtures.ts), the
  // Account page here. Its snapshot's open permission request is pushed at once, the batch's question after it.
  const other = await page.context().newPage();
  const st = await connectDrivenStation(other, baseURL!, "push-box");
  expect((await st.postACP(fixture("acp-batch.json"))).status).toBe(204);
  await expect
    .poll(() => service.received.map(r => r.push.body).sort())
    .toEqual(["Which branch should the pull request go to?", PERMISSION, "Notifications reach this device."].sort());
  const prompt = service.received.find(r => r.push.body === PERMISSION)!.push;
  expect(prompt.title).toMatch(/ on push-box needs you$/);
  expect(prompt.url).toMatch(new RegExp(`^/sessions/[0-9a-f-]+/${SESSION}$`));
  await shown(cdp, displayed, await registration, origin, prompt);

  // Where a tap leads: the session's page, with the prompt to answer.
  await other.goto(prompt.url);
  await expect(other.getByText(PERMISSION).first()).toBeVisible();
  await other.close();
  await st.disconnect();
  service.close();
});
