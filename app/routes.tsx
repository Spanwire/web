// The pages (#316, ADR 0073): one route per address, each a view over its .ts hook. The language is the page's, not the address's
// (conventions: language), so no route carries it.
/// <reference types="vite/client" />
import { createRootRoute, createRoute, createRouter, type AnyRoute } from "@tanstack/react-router";
import { createElement, type ComponentType } from "react";
import { pageLanguage } from "@/client/language";
import { AccountViewPage } from "@/components/AccountViewPage";
import { NativeSignIn } from "@/components/NativeSignIn";
import { copyFor } from "@/components/copy";
import { AccountView } from "./account/AccountView";
import { AgentsView } from "./agents/AgentsView";
import { MessagesView } from "./messages/MessagesView";
import { NotificationsView } from "./notifications/NotificationsView";
import { OrganizationsView } from "./organizations/OrganizationsView";
import { OverviewView } from "./OverviewView";
import { PairView } from "./pair/PairView";
import { NotFound, Root } from "./Root";
import { DrivenSessionView } from "./sessions/[station]/[session]/DrivenSessionView";
import { LocalSessionView } from "./sessions/[station]/[session]/LocalSessionView";
import { SessionsPageView } from "./sessions/SessionsPageView";
import { TokensView } from "./tokens/TokensView";
import { WorkspacesView } from "./workspaces/WorkspacesView";

const LANG = pageLanguage();

/** Whether this is the build Spanwire's app bundles (`vite build --mode native`). */
const NATIVE = import.meta.env.MODE === "native";

const ROOT = createRootRoute({
  component: () => <Root lang={LANG} />,
  notFoundComponent: () => <NotFound text={copyFor(LANG).noPage} />,
});

/** A page that takes only the language. */
const page = (path: string, view: ComponentType<{ lang: typeof LANG }>): AnyRoute =>
  createRoute({
    getParentRoute: () => ROOT,
    path,
    component: () => createElement(view, { lang: LANG }),
  });

const STATION = createRoute({
  getParentRoute: () => ROOT,
  path: "/sessions/$station",
});
const STATION_PAGE = createRoute({
  getParentRoute: () => STATION,
  path: "/",
  component: StationPage,
});
const SESSION_PAGE = createRoute({
  getParentRoute: () => STATION,
  path: "$session",
  component: SessionPage,
});
// A session of one of this machine's stations, over its local door (#320); only the app has a way to it.
const LOCAL_SESSION_PAGE = createRoute({
  getParentRoute: () => ROOT,
  path: "/local/$station/$session",
  component: LocalSessionPage,
});

function StationPage() {
  return <SessionsPageView lang={LANG} station={STATION_PAGE.useParams().station} />;
}

function SessionPage() {
  const { station: id, session } = SESSION_PAGE.useParams();
  return <DrivenSessionView lang={LANG} station={id} session={session} />;
}

function LocalSessionPage() {
  const { station, session } = LOCAL_SESSION_PAGE.useParams();
  return <LocalSessionView lang={LANG} station={station} session={session} />;
}

const TREE = ROOT.addChildren([
  page("/", OverviewView),
  page("/account", AccountView),
  page("/agents", AgentsView),
  page("/messages", MessagesView),
  page("/notifications", NotificationsView),
  page("/organizations", OrganizationsView),
  page("/tokens", TokensView),
  page("/workspaces", WorkspacesView),
  page("/sessions", SessionsPageView),
  // Where a station installed without a token is approved by the code it printed (#398, Spanwire ADR 0080); its link is /pair?code=….
  page("/pair", PairView),
  // The app's build (`vite build --mode native`, Spanwire/native) signs in through the app, in the browser, and has no consent page: the
  // hub's own sign-in and consent pages are the browser's there, and never shown in the app's web view.
  ...(NATIVE
    ? [page("/sign-in", NativeSignIn)]
    : [
        page("/sign-in", ({ lang }) => <AccountViewPage lang={lang} kind="sign-in" />),
        page("/consent", ({ lang }) => <AccountViewPage lang={lang} kind="consent" />),
      ]),
  STATION.addChildren([STATION_PAGE, SESSION_PAGE]),
  LOCAL_SESSION_PAGE,
]);

/** The app's router. */
export const ROUTER = createRouter({ routeTree: TREE, defaultNotFoundComponent: () => <NotFound text={copyFor(LANG).noPage} /> });
