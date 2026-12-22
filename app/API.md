# The owner panel's API

**Status:** the contract between the panel (`app/`) and the server that serves it. The server is the authority;
when it differs, change `app/js/api/http.js` and this file, and the screens stay as they are. The made-up backend
(`app/js/api/mock.js`) follows the same contract, so it doubles as an executable example of every response.

| Built on the server | Answers `501 not_built` for now |
|---|---|
| Google sign-in, session, sign-out | Pause and resume |
| Status, connections | Needs-you, activity, people, profile |
| Reports, support access | Proposals |
| Skills and updates | Data export and delete |
| Setup: the phone and WhatsApp steps | Setup: about, maya, google, people, test and start; connecting Google |

Source of the needs: `_design/SITE_DESIGN.md` §2, §5 and §9.

## Ground rules

- **One origin.** The server serves the panel's files and the API from the same host. Its address isn't decided or
  live yet. The panel calls `/api/v1/...` with the session cookie (`HttpOnly; Secure; SameSite=Strict; Path=/`, with
  the `__Host-` prefix on https). No token is kept in JavaScript.
- **Every 2xx answer but `204` has a JSON body**, an object or a list. Anything else (an empty body, a page from a
  proxy) is read as a failure, `bad_answer`.
- **Not built yet.** An endpoint the server doesn't have yet answers `501 { "error": { "code": "not_built" } }`;
  the panel says that part isn't ready.
- **Signed out.** Any call without a valid session answers `401 { "error": { "code": "signed_out" } }`.
  The panel then shows its sign-in screen with "You were signed out". A bare 401, or `http_401`, is read the same way.
- **CSRF.** Every non-GET request carries `X-Mayassist-CSRF: 1` and comes from the same origin; the server refuses
  writes without them.
- **Step-up.** Support grants, approvals and deletes need a fresh sign-in. The server answers
  `401 { "error": { "code": "step_up_required" } }` and the panel offers "Sign in again" (below, "Sign-in").
- **Errors.** Any non-2xx answer is `{ "error": { "code": "<code>", "message": "<for logs>" } }`. The panel shows
  its own words for each `code` (catalogue keys `error.<code>` in `app/js/core/strings.js`), never `message`. A
  code it has no words for gets a general line.
- **No clear answer.** The panel waits 20 seconds for an answer. A write that ends in no connection, no answer in
  time, a 5xx other than `not_built`, or `bad_answer` may still have gone through: the panel says it can't tell,
  never that nothing was changed, and reads the state again. A 4xx must mean that nothing was changed.
- **Times** are ISO 8601 in UTC. The panel shows them in the owner's time zone, which the server returns.
- **User text is data.** Names, context, summaries and reports come back exactly as stored. The panel isolates and
  escapes them; the server must not pre-render HTML.
- **Headers on the panel's files:**
  `Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  plus `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`. `npm run serve` sends the same
  policy, so the preview runs under it.

## Endpoints

| Method | Path | Body | Answer |
|---|---|---|---|
| GET | `/session` | | `{ owner: { displayName, email }, timeZone, account: { state } }` (below, "Sign-in") |
| GET | `/status` | | Status (below). The panel asks every 15 s, and drops an answer older than what it shows |
| POST | `/maya/pause` | `{}` | Status, already `paused`. Maya answers no one until resumed. Refused when held or unreachable |
| POST | `/maya/resume` | `{}` | Status |
| GET | `/needs-you` | | `[NeedsYouItem]` |
| GET | `/activity?days=&personId=` | | `[Activity]`, newest first |
| GET | `/people` | | `[{ id, name, language, tier, lastContactAt }]` |
| GET | `/people/{id}` | | Person (below) |
| GET | `/profile` | | `{ about, maya, version, locked: ["maya.disclosure"] }` |
| GET | `/proposals` | | `[Proposal]`, newest first |
| GET | `/proposals/{id}` | | Proposal |
| POST | `/proposals` | `{ changes: [{ path, to }], reason, approveNow }` | Proposal, status `checking` |
| POST | `/proposals/{id}/approve` | `{}` | Proposal, status `applying` |
| POST | `/proposals/{id}/decline` | `{}` | Proposal, status `declined` |
| POST | `/proposals/{id}/roll-back` | `{}` | A new Proposal that puts the old values back, approved by the owner |
| GET | `/connections` | | `{ whatsapp: { state, number, since }, google: { state, account, scopes: [{ id, why }], checkedAt } }` |
| GET | `/reports` | | `[Report]` |
| POST | `/reports` | `{ severity: "urgent"\|"normal", text, activityId? }` | Report, status `received` |
| GET | `/support-access` | | `{ grant: { grantedAt, until } \| null, audit: [{ at, who, what }] }` |
| POST | `/support-access` | `{ hours: 1\|24\|72 }` | the same shape |
| DELETE | `/support-access` | | the same shape |
| POST | `/data/export` | `{}` | `202 {}`, receipt by e-mail |
| POST | `/data/delete` | `{}` | `202 {}`, receipt by e-mail. The panel asks twice before it sends this |

## Sign-in (Google)

Owners sign in with Google only, for now. The panel shows the Google button; it learns who is signed in from `GET /session` (a 401 means signed
out). Sign-in is the OAuth 2.0 authorization code flow with PKCE, run entirely by the server:

1. The panel sends the browser to `GET /api/v1/auth/google/start?returnTo=<path>` (a full-page trip, not fetch).
   `returnTo` is a panel path such as `/#/people/p2`. **The server accepts only paths that start with a single
   `/` and are not `//` or `/\\`**, and falls back to `/` otherwise, so the parameter can't send anyone elsewhere.
2. The server redirects to Google with scopes **`openid email profile` only**. Calendar access is never asked for here.
3. Google returns to the server, which checks the answer and finds the owner. Owners are invited by e-mail address;
   the first Google account that signs in with that verified address is the one that signs in from then on. No
   match: no account is created, and the browser lands on the sign-in screen with `signin=not_invited`.
4. The server sets the session cookie and sends the browser to `<returnTo>?signin=<outcome>`: `ok`, `cancelled`,
   `sign_in_failed`, `email_not_verified`, `not_invited` or `step_up_required`. The panel reads it once, takes it off
   the address and shows a line for anything but `ok`, also when an earlier session is still good. The outcome can
   arrive in the query or inside the hash; the panel reads both. Google's tokens are not kept for sign-in.
5. Step-up: `/auth/google/start?stepUp=1` forces a fresh Google sign-in. Support access needs one under 10 minutes old.

| Method | Path | Body | Answer |
|---|---|---|---|
| GET | `/session` | | `{ owner: { displayName, email }, timeZone, account: { state: "setup"\|"ready" } }`; `401` when signed out |
| GET | `/auth/google/start?returnTo=` | | `302` to Google |
| GET | `/auth/google/callback` | | `302` to `/?signin=<outcome>` with the session cookie set |
| POST | `/auth/logout` | `{}` | `204`. Ends this session on the server, not only the cookie |

`account.state` is `setup` until Maya has run once, then `ready`, and it stays `ready`. While it is `setup` the panel
shows the setup steps. A session lasts 12 hours from sign-in, however much it is used; then the panel asks the owner
to sign in again.

## Setup steps (new owner)

The order is `about`, `maya`, `phone`, `whatsapp`, `google`, `people`, `test` (`contract.js` `SETUP_STEPS`);
`google` and `people` can be skipped. Each step is saved as the owner finishes it.

| Method | Path | Body | Answer |
|---|---|---|---|
| GET | `/setup` | | Setup (below) |
| PUT | `/setup/steps/about` | `{ name, calledAs, language, timeZone, workingHours: { start, end } }` | Setup. Same checks as a proposal |
| PUT | `/setup/steps/maya` | `{ nameWithOthers, tone }` | Setup. The disclosure line is built by the server and locked |
| PUT | `/setup/steps/phone` | `{ mayaNumber, ownerNumber, kind: "spare_phone"\|"esim" }` | Setup. The panel sends both numbers as `+` and digits. Errors: `phone_invalid`, `numbers_same`, `choice_unknown`, `number_not_available` (this number can't be used for Maya), `locked` (the number is already linked) |
| PUT | `/setup/steps/whatsapp` | `{ acknowledge: true, noticeVersion }` | Setup, with the pairing asked for. Records the acceptance of that notice version for Maya's number. Errors: below |
| GET | `/setup/whatsapp/pairing` | | `{ state, acknowledgedAt, pairing: { state, code, issuedAt, expiresAt, reason } \| null }`. The panel asks every 3 s while a code is on its way or shown |
| GET | `/connections/google/start?returnTo=` | | Full-page trip to Google for `calendar.events`; back to `returnTo`. Same `returnTo` rule as sign-in |
| PUT | `/setup/steps/google` | `{ skip: true }` | Setup. Connecting is the trip above, never this call |
| PUT | `/setup/steps/people` | `{ people: [{ name, phone, tier }] }` | Setup. An empty list marks the step skipped. Nothing is sent to anyone |
| PUT | `/setup/steps/test` | `{}` | Setup. Maya sends her opening line to `ownerNumber` only. `whatsapp_not_linked` |
| POST | `/setup/start` | `{}` | The `/session` answer with `account.state: "ready"`. Maya goes from paused to running. `setup_incomplete`. Not built: see "Without a Start step" |

**Setup**: `{ steps: [{ id, state: "todo"|"done"|"skipped", optional }], notBuilt: [id], about, maya, phone,
whatsapp: { state, acknowledgedAt, pairing, available, notice: { version, text } }, google: { state,
account, scopes }, people: [{ id, name, phone, tier }], tiers, test: { sentAt, line }, canStart, started }`.
`about`, `maya`, `phone` and `test` may be `null` before they are saved. A step in `notBuilt` is shown as not
ready yet and passed by; its PUT answers `501 not_built`.

`whatsapp.state` is `not_available` (the owner isn't on the early-access list), `needs_phone`,
`needs_acknowledgement`, `ready_to_pair`, `waiting`, `code`, `linked` or `failed`; `pairing.state` is `waiting`,
`code`, `linked` or `failed`, and a failed pairing's `reason` can be `whatsapp_banned`, `wrong_number`,
`number_changed`, `number_not_available`, `expired`, `no_answer_from_maya`, `cancelled`, `interrupted` or `line_held` (the panel has words for these, and a general line for the rest).

Codes for the WhatsApp step's PUT:

| Code | Meaning | What the panel does |
|---|---|---|
| `not_available` | The owner isn't on the early-access list | Says so |
| `step_order` | No number saved yet | Says to finish the step before |
| `acknowledge_needed` | The notice wasn't accepted | Says to confirm it |
| `notice_changed` | `noticeVersion` isn't the current one | Loads the new notice, unticked, to be read and accepted again |
| `busy` | A code is on its way or showing, or one was asked for less than a minute ago, or five were today | Says so and loads the current state. It offers no new code while one is showing |
| `already_linked` | Maya's number is linked | Loads the current state |
| `whatsapp_banned` | WhatsApp refused this number before | Says to contact Mayassist; no retry |

**Without a Start step.** While `start` is in `notBuilt`, Maya starts by herself once WhatsApp is linked. The panel
says so before a code can be asked for. After the link it asks `/session` every 3 s and opens the panel when
`account.state` is `ready`.

**The WhatsApp notice comes from the server.** The panel shows `whatsapp.notice.text` exactly as it is, with its
version, and sends that `version` back as `noticeVersion`; it keeps no copy of its own. The server records the
acceptance for that version and number, and `acknowledgedAt` is set only for the current version. The made-up
backend shows a short sample instead of the real text.

## Skills and updates

| Method | Path | Body | Answer |
|---|---|---|---|
| GET | `/skills` | | `[{ id, name, summary, state: "on"\|"available"\|"requested"\|"coming", uses: [string] }]` |
| POST | `/skills/{id}/request` | `{}` | The skill, `state: "requested"`. Never turns a skill on by itself: a new power for Maya goes through Mayassist's check. `not_available` |
| GET | `/updates` | | `{ current: { version, since }, next: { version, at, notes: [string] } \| null, history: [{ version, at, notes }] }` |

## Shapes

**Status**
```json
{
  "maya": { "state": "running|restarting|paused|applying|held|unreachable", "since": "…",
            "reason": { "code": "<hold code, below>" } | null,
            "applying": { "proposalId": "c4", "startedAt": "…", "changes": [] } | null },
  "whatsapp": { "state": "linked|not_linked|down|not_used|unknown", "since": "…" },
  "lastHeardAt": "…",            // when the server last heard from Maya
  "lastKnown": { "state": "…", "since": "…" },  // only when maya.state is "unreachable"
  "readAt": "…",
  "timeZone": "Asia/Jerusalem"
}
```
`held` means Maya stopped and is not restarted (a refused setting, or WhatsApp ended the link). The panel offers no
re-link and no new number after a ban; only Roll back when the cause is a change. `unreachable` means the server
hasn't heard from Maya for 90 seconds; `lastHeardAt: null` means it never has (the panel says so). `restarting` is the server's word for starting or stopping outside a change. Connections may report Google
as `configured` while the account and scopes aren't known. Hold codes: `setting_refused`,
`keeps_stopping`, `operator_needed` (Mayassist has to fix something), `not_linked` (WhatsApp never
linked: Maya answers no one until it is, and `whatsapp.state` is `not_linked` too), `whatsapp_logged_out`,
`whatsapp_unlinked`, `whatsapp_elsewhere`, `whatsapp_banned`, `whatsapp_refused`, `whatsapp_keeps_failing`,
`whatsapp_ended`. The panel has words for each and a general line for any code it doesn't know. `applying` can run past 10 minutes (up to 600 s
to stop, then the start); the panel keeps showing it without a timeout.

**NeedsYouItem**: `{ kind: "confirm_booking", id, person: { id, name }, title, when }` or
`{ kind: "proposal_waiting", id, proposalId, author, changes }`.

**Activity**: `{ id, at, kind: "booked|reminded|asked_you|replied", person: { id, name }, title, when? }`.
Unknown kinds are shown as "Talked with {person}".

**Person**: `{ id, name, phone, language, tier: { level, of, phrase }, lastContactAt, context, summary: { text, writtenAt } | null, bookings: [{ id, title, when, status: "booked|waiting_for_you" }], reminders: [{ id, text, when }] }`.
The tier `phrase` comes from the server ("what Maya may do for this person"). The panel never hard-codes tier
meanings.

**Proposal**
```json
{ "id": "c3", "status": "checking|check_failed|waiting|applying|applied|rolled_back|declined",
  "author": { "kind": "owner|delegate|support|api", "name": "…" }, "reason": "…", "createdAt": "…",
  "check": { "state": "running|passed|failed", "code": "tz_unknown", "checkedAt": "…" },
  "changes": [{ "path": "about.workingHours.end", "from": "18:00", "to": "17:00" }],
  "applyStartedAt": "…", "appliedAt": "…", "version": 8,
  "rollback": { "code": "startup_refused", "at": "…" } }
```
Editable paths today: `about.name`, `about.calledAs`, `about.language`, `about.timeZone`,
`about.workingHours.start`, `about.workingHours.end`, `maya.nameWithOthers`, `maya.tone`
(`app/js/api/contract.js`). `maya.disclosure` is locked: the server refuses it with `locked`.

**Report**: `{ id, createdAt, severity, activityId, text, status: "received|looking|fixed_settings|fixed_version|wont_change", statusNote }`.

## Codes the panel has words for

- Check and roll-back reasons (`check.code`, `rollback.code`): `value_empty`, `value_too_long`,
  `value_has_controls`, `tz_unknown`, `clock_invalid`, `hours_order`, `choice_unknown`, `startup_refused`.
  Any other code is shown as "the check said ‘<code>’". Each new one needs a line in `strings.js`.
- Error codes: `unreachable`, `maya_held`, `busy`, `not_found`, `not_waiting`, `locked`,
  `not_editable`, `no_changes`, `conflict`, `not_applied`, `value_empty`, `value_too_long`, `choice_unknown`,
  `http_401`, `http_403`, `signed_out`, `provider_unknown`, `phone_invalid`, `numbers_same`, `step_order`,
  `acknowledge_needed`, `whatsapp_not_linked`, `setup_incomplete`, `already_started`, `not_available`,
  `use_connect`, `not_built`, `tz_unknown`, `clock_invalid`, `hours_order`, `value_has_controls`, `step_up_required`, `already_linked`, `notice_changed`, `number_not_available`, `whatsapp_banned`.
- Made by the panel itself: `network`, `timeout`, `bad_answer`.

## Not covered yet

Editing people and tiers after setup, delegates, API tokens for other models, plugins from
other developers, the waitlist form, and a QR code as an alternative to the WhatsApp pairing code.
