// The display settings of next-app-kit (ADR 0048) in the browser (#316): the theme this browser pinned, and the zone dates are shown in,
// the person's choice on the Account page, else the browser's.
import { displayOfCookies, resolveTimeZone, type Display } from "next-app-kit/display";
import { useEffect, useState } from "react";
import { call, CHANGED } from "./hub";

const browserZone = () => new Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The display settings, read again after a change (the zone is set on the Account page); signed out, the browser's zone. */
export function useDisplay(): Display {
  const [display, setDisplay] = useState<Display>(() => ({ ...displayOfCookies(document.cookie), timeZone: resolveTimeZone(null, browserZone()) }));
  useEffect(() => {
    const read = () =>
      void call("readMyAccount").then(r =>
        setDisplay({ ...displayOfCookies(document.cookie), timeZone: resolveTimeZone(r.ok ? r.value.timeZone : null, browserZone()) }),
      );
    read();
    window.addEventListener(CHANGED, read);
    return () => window.removeEventListener(CHANGED, read);
  }, []);
  return display;
}
