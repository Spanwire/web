// The page before loads above the turn being read, which stays where it was: in WebKit, the engine of Spanwire's app (e2e/session-earlier.ts).
import { test } from "./fixtures";
import { earlierKeepsPlace } from "./session-earlier";

test("scrolling up loads the page before, and the turn being read stays in place in WebKit (#268)", async ({ page, baseURL }) => {
  await earlierKeepsPlace(page, baseURL!, "webkit-reader@example.com");
});
