# Spanwire's live streams

The views that change while someone looks at them come as server-sent events (`text/event-stream`), next to the REST API that `openapi.json` describes. A native app follows them as the pages do (ADR 0065, #313).

## Who may follow them

- `Authorization: Bearer <token>` with what `/api/v1` takes: an API token (`swp_…`) or an OAuth access token for `/api/v1`. An agent's token (`sw_…`) is refused (ADR 0039).
- Without an `Authorization` header, the page's session cookie.
- A request with a token goes by the token alone: a token that is refused is refused even next to a valid cookie.
- Refused: `401` with `{"error": "sign in first"}` and no stream. While a stream runs, the hub asks again every so often who it is for, and ends the stream when the token or the session no longer holds.

## How every stream behaves

- It opens with the comment `: connected`, and sends `: ping` every 15 seconds so that proxies keep it open.
- Each sends its whole view as one event when it opens, again when something it shows changes (at most every 250 ms), and on a timer anyway (only when the view changed since the last event).
- `data` is one line of JSON, as `live.schema.json` describes it for each stream and event (`streams.<path>.<event>`, JSON Schema; written by `npm run generate`).

## The streams

| Path                                        | Event(s)                               | What `data` holds                                                                                                                                                                                                                                          |
| ------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/live/sessions`                    | `sessions`                             | The caller's stations and sessions, as the Sessions page shows them.                                                                                                                                                                                       |
| `GET /api/live/notifications`               | `notifications`                        | The unread count and the newest notifications.                                                                                                                                                                                                             |
| `GET /api/live/messages`                    | `chat`                                 | The Messages page's conversations in the caller's workspaces.                                                                                                                                                                                              |
| `GET /api/live/workspace?id=<workspaceId>`  | `workspace`                            | A workspace's wire graph and message log; `404` when the caller can't see the workspace.                                                                                                                                                                   |
| `GET /api/live/session?station=…&session=…` | `session`, `acp`, `answered`, `reload` | A driven session: its state and open requests (`session`); each ACP message the station relays (`acp`, with `id: <seq>`); each answer to a request (`answered`); `reload` when the history must be read again. `404` for a session the caller can't drive. |

## Picking up where a stream left off

`/api/live/session` numbers its `acp` events (`id: <seq>`). A client that reconnects sends `Last-Event-ID: <seq>` (an `EventSource` does it on its own) or, on its first connection, `?after=<seq>` (the seq its history page ends at), and gets only what came after. The other streams send their whole view each time and need neither.

## The sign-in and consent pages' views

Not streams, but also outside `openapi.json`, because nobody is signed in yet: what the sign-in and consent pages show, as next-app-kit's `signInView` and `consentView` answer it (#316). Each is `GET` with the page's query as it came (the signed OAuth query included) and the session cookie, and answers JSON: `{"redirect": "<where to go instead>"}` or `{"view": {…}}`, which the page renders with next-app-kit-ui's `SignInPage` or `ConsentPage`.

| Path                    | `view`                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| `GET /api/view/sign-in` | `{methods: {email, passkey, providers: [{id, label}]}, next, signInPage, refused, forAssistant}`              |
| `GET /api/view/consent` | `{client, email}`: the client asking and the person who would allow it; without a session, a redirect instead |
