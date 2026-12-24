// The page before loads above the turn being read, which stays where it was: in Chromium (e2e/session-earlier.ts).
import { test } from "./fixtures";
import { earlierKeepsPlace } from "./session-earlier";

test("scrolling up loads the page before, and the turn being read stays in place (#268)", async ({ page, baseURL }) => {
  await earlierKeepsPlace(page, baseURL!, "reader@example.com");
});
