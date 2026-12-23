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

## The ACP endpoint

`/api/live/acp` is the hub as one ACP agent (ADR 0078, #390): every driven session the caller may drive, on every station they direct, for the ACP client they already use (Zed, JetBrains, terminal clients). It speaks ACP schema v1 over ACP's remote transport draft, as `@agentclientprotocol/sdk` serves it: a WebSocket upgrade of `GET /api/live/acp`, or Streamable HTTP (`POST`, `GET` and `DELETE` with `Acp-Connection-Id`). Unlike the streams above it takes only `Authorization: Bearer <token>` (`swp_…` or an OAuth access token), never the page's cookie, because a browser sends cookies along with a WebSocket from any site: without one, or with an agent's `sw_` token, `401`. The token needs the scope `/api/v1` needs to change things, `read+write`: a `read` token gets `403`. A token the hub can't check right now (it is starting, or its database is away) gets `503`: try again. A check that fails that way while a connection runs leaves it open. A connection is its person's: a request on it with another person's token gets `404`, as an unknown connection does. As on `/api/live/session`, the token and the person's rights are checked again every 30 seconds: a connection whose token no longer holds (revoked, expired, an OAuth access token past its lifetime, or a person no longer allowed in) is closed, and a session its person may no longer drive is no longer followed. One message is at most 256 KiB, as one `/api/v1` body is.

- **Sessions** are named `<station id>~<session id>`. `session/list` lists the caller's driven sessions, with the station in the title and in `_meta` (`spanwire.app/station`, `spanwire.app/stationId`, `spanwire.app/state`, `spanwire.app/stopped`, `spanwire.app/model`, `spanwire.app/folder`); `session/load` sends the history from the station, oldest first, then follows it live; `session/resume` follows it from now. Both answer its modes; an id that names no session the caller may drive gets an error and nothing of the session.
- **Turns**: `session/prompt` sends the prompt's text (links by their URI) and ends with the agent's stop reason; `session/cancel` cancels; `session/set_mode` sets the mode; a permission prompt the session waits on comes as `session/request_permission`, once per connection, and the first answer from anywhere wins (ADR 0055).
- **Commands**: on `session/load`, `session/resume` and `session/new` the hub announces the session's `/` commands (`available_commands_update`): the last ones the session announced, else the last its station's sessions announced, else Claude Code's usual ones; none on a station that takes no slash commands.
- **New sessions**: `session/new` answers at once with a thread on the first online station that drives sessions (or the one `_meta["spanwire.app/station"]` names), with a `station` config option to choose another. The session starts on the thread's first prompt, in the client's folder; when that folder isn't one of the station's folders, the client is asked first whether to start in the station's start folder instead. The folder is checked against the station's folders as they are at that prompt, with `..` resolved; a station that reports no folders is asked about too, and a folder the station itself refuses (a symlink out of its folders) is asked about after that refusal. Once the first prompt started the session, a `session_info_update` for the thread names it in `_meta["spanwire.app/sessionId"]`; a client that reconnects resumes that session with `_meta["spanwire.app/as"]` set to the thread's id and goes on under it. A thread never prompted lived only in its connection and is gone after one.
- **Ending**: `session/close` stops a session (the conversation stays on its station, and a later prompt resumes it); `session/delete` removes it.

## The sign-in and consent pages' views

Not streams, but also outside `openapi.json`, because nobody is signed in yet: what the sign-in and consent pages show, as next-app-kit's `signInView` and `consentView` answer it (#316). Each is `GET` with the page's query as it came (the signed OAuth query included) and the session cookie, and answers JSON: `{"redirect": "<where to go instead>"}` or `{"view": {…}}`, which the page renders with next-app-kit-ui's `SignInPage` or `ConsentPage`.

| Path                    | `view`                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| `GET /api/view/sign-in` | `{methods: {email, passkey, providers: [{id, label}]}, next, signInPage, refused, forAssistant}`              |
| `GET /api/view/consent` | `{client, email}`: the client asking and the person who would allow it; without a session, a redirect instead |
