# What the owner panel expects from mayassist-server (proposal, v0.2)

**Status:** proposed by the panel front end on 2026-12-15. Nothing here is verified against a server, because
the server doesn't exist yet. The server's own design decides; when it differs, change `app/js/api/http.js`
and this file, and the screens stay as they are. The made-up backend (`app/js/api/mock.js`) follows this
contract, so it doubles as an executable example of every response.

Source of the needs: `_design/SITE_DESIGN.md` §2, §5 and §9.

## Ground rules

- **One origin.** The control plane serves the panel's files and the API from the same host
  (proposed: `app.mayassist.ai`), never a tenant pod. The panel calls `/api/v1/...` with the session cookie
  (built as `__Host-maya_session` on https, `HttpOnly; Secure; SameSite=Strict; Path=/`). No token is kept in JavaScript.
  Strict works: the page Google sends the owner back to is static and loads without the cookie, and every
  API call after it is a same-site fetch that carries it. (An earlier draft of this file asked for Lax; Strict
  is the safer choice and is what the server built.) A `__Host-` name prefix would also pin the cookie to this
  host; the server now uses it.
- **Not built yet.** An endpoint the server doesn't have yet answers `501 { "error": { "code": "not_built" } }`;
  the panel says that part isn't ready. As of mayassist-server 0437e18, built: session, sign-in, status, connections,
  reports, support access, skills and updates. Not built: pause and resume, needs-you, activity, people, profile,
  proposals, data export and delete, and setup (it waits on the writing-panel decision and on how WhatsApp is
  linked).
- **Same origin.** Writes need the `X-Mayassist-CSRF: 1` header and a same-origin `Origin`.
- **Signed out.** Any call without a valid session answers `401 { "error": { "code": "signed_out" } }`.
  The panel then shows its sign-in screen with "You were signed out". A bare 401, or `http_401`, is read the same way.
- **CSRF.** Every non-GET request carries `X-Mayassist-CSRF: 1`; the server refuses writes without it
  (a cross-site form can't set a custom header).
- **Step-up.** Approve, delete, support grants and API tokens need a fresh sign-in. The server answers
  `401 { "error": { "code": "step_up_required" } }`; re-authentication UI is not built yet. With Google,
  a step-up is a new trip with `prompt=login` (or `max_age=0`) and a check of `auth_time` in the ID token.
- **Errors.** Any non-2xx answer is `{ "error": { "code": "<code>", "message": "<for logs>" } }`. The panel shows
  its own words for each `code` (catalogue keys `error.<code>` in `app/js/core/strings.js`), never `message`.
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
| GET | `/session` | | `{ owner: { displayName, email }, timeZone }` |
| GET | `/status` | | Status (below). The panel polls it every 15 s |
| POST | `/maya/pause` | `{}` | Status. The engine's admission switch. Refused when held or unreachable. Server note: up to about a minute while admission.json comes from a ConfigMap, instant once engine request ER-09 lands |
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
| POST | `/data/export` | `{}` | `202`, receipt by e-mail |
| POST | `/data/delete` | `{}` | `202`, receipt by e-mail |

## Sign-in (Google)

Owners sign in with Google only, for now. The panel shows the Google button; it learns who is signed in from `GET /session` (a 401 means signed
out). Sign-in is the OAuth 2.0 authorization code flow with PKCE, run entirely by the server:

1. The panel sends the browser to `GET /api/v1/auth/google/start?returnTo=<path>` (a full-page trip, not fetch).
   `returnTo` is a panel path such as `/#/people/p2`. **The server accepts only paths that start with a single
   `/` and are not `//` or `/\\`**, and falls back to `/` otherwise, so the parameter can't send anyone elsewhere.
2. The server makes `state`, `nonce` and a PKCE verifier, keeps them in a short-lived signed cookie, and redirects
   to Google with scopes **`openid email profile` only**. Calendar access is never asked for here.
3. Google returns to `GET /api/v1/auth/google/callback`. The server checks `state`, swaps the code (with the
   verifier), validates the ID token (issuer, audience, expiry, `nonce`, `email_verified`), then finds the owner
   by Google's stable `sub`. Owners are registered by e-mail; the first Google account that signs in with
   that verified address is bound by its sub, and from then on the account signs in, not the address (a reused
   address gets `not_invited`). No match: no account is created; the browser
   lands on the sign-in screen with `signin=not_invited` while the pilot is invitation-only.
4. The server sets the session cookie and sends the browser to `<returnTo>?signin=<outcome>`: `ok`, `cancelled`,
   `sign_in_failed`, `email_not_verified`, `not_invited` or `step_up_required`. The panel reads it once, takes it off
   the address and shows a line for anything but `ok`. Google's tokens are not kept for sign-in. Because
   `returnTo` is a hash route (`/#/support`), the outcome usually arrives inside the hash; the panel reads both.
5. Step-up: `/auth/google/start?stepUp=1` forces a fresh Google sign-in. Support access needs one under 10 minutes old.

| Method | Path | Body | Answer |
|---|---|---|---|
| GET | `/session` | | `{ owner: { displayName, email }, timeZone }`; `401` when signed out. `account: { state: "setup"\|"ready" }` (built in mayassist-server 9347ab2: `setup` until the agent first reports Maya running); without it the panel assumes `ready` |
| GET | `/auth/google/start?returnTo=` | | `302` to Google |
| GET | `/auth/google/callback` | | `302` to `/?signin=<outcome>` with the session cookie set |
| POST | `/auth/logout` | `{}` | `204`. Ends this session on the server, not only the cookie |

`account.state` is `setup` until the owner presses Start Maya; the panel then shows the setup steps instead
of the panel. Sessions: short idle timeout (proposed 12 h) and an absolute limit (proposed 7 days), rotated on
sign-in. Owner, Google `sub` and sessions live in the control plane, never in a tenant pod.

**Owner to do (not done by the front end):** create the Google Cloud project and the OAuth client for
`app.mayassist.ai`, set the consent screen and its privacy-policy link, and put the client ID and secret in
the server's secret store. Calendar access (step 5 of setup) needs Google's verification for the
`calendar.events` scope before the app leaves Testing mode, where refresh tokens lapse after 7 days.

## Setup steps (new owner)

The order is `about`, `maya`, `phone`, `whatsapp`, `google`, `people`, `test` (`contract.js` `SETUP_STEPS`);
`google` and `people` can be skipped. Each step is saved as the owner finishes it.

| Method | Path | Body | Answer |
|---|---|---|---|
| GET | `/setup` | | Setup (below) |
| PUT | `/setup/steps/about` | `{ name, calledAs, language, timeZone, workingHours: { start, end } }` | Setup. Same checks as a proposal |
| PUT | `/setup/steps/maya` | `{ nameWithOthers, tone }` | Setup. The disclosure line is built by the server and locked |
| PUT | `/setup/steps/phone` | `{ mayaNumber, ownerNumber, kind: "spare_phone"\|"esim" }` | Setup. `phone_invalid`, `numbers_same` |
| PUT | `/setup/steps/whatsapp` | `{ acknowledge: true, noticeVersion }` | Setup, with the pairing asked for. Records the acceptance of that notice version for Maya's number. Errors: `not_available`, `step_order`, `acknowledge_needed`, `notice_changed`, `already_linked`, `busy` (one code a minute, five a day), `whatsapp_banned` |
| GET | `/setup/whatsapp/pairing` | | `{ state, acknowledgedAt, pairing: { state, code, issuedAt, expiresAt, reason } \| null }`. The panel polls it every 3 s while a code is on its way or shown |
| GET | `/connections/google/start?returnTo=` | | Full-page trip to Google for `calendar.events`; back to `returnTo`. Same `returnTo` rule as sign-in |
| PUT | `/setup/steps/google` | `{ skip: true }` | Setup. Connecting is the trip above, never this call |
| PUT | `/setup/steps/people` | `{ people: [{ name, phone, tier }] }` | Setup. An empty list marks the step skipped. Nothing is sent to anyone |
| PUT | `/setup/steps/test` | `{}` | Setup. Maya sends her opening line to `ownerNumber` only. `whatsapp_not_linked` |
| POST | `/setup/start` | `{}` | The `/session` answer with `account.state: "ready"`. Maya goes from paused to running. `setup_incomplete` |

**Setup**: `{ steps: [{ id, state: "todo"|"done"|"skipped", optional }], notBuilt: [id], about, maya, phone,
whatsapp: { state, acknowledgedAt, pairing, available, linkKind, notice: { version, text } }, google: { state,
account, scopes }, people: [{ id, name, phone, tier }], tiers, test: { sentAt, line }, canStart, started }`.
`about`, `maya`, `phone` and `test` may be `null` before they are saved. A step in `notBuilt` is shown as not
ready yet and passed by; its PUT answers `501 not_built`.

`whatsapp.state` is `not_available` (the owner isn't on the early-access list), `needs_phone`,
`needs_acknowledgement`, `ready_to_pair`, `waiting`, `code`, `linked` or `failed`; `pairing.state` is `waiting`,
`code`, `linked` or `failed`, and a failed pairing's `reason` can be `whatsapp_banned`, `wrong_number` or
`number_changed` (the panel has words for these, and a general line for the rest).

**The WhatsApp notice comes from the server.** The panel shows `whatsapp.notice.text` exactly as it is, with its
version, and sends that `version` back as `noticeVersion`; it keeps no copy of its own. The server records the
acceptance (version, SHA-256, owner, Google account, number, time) and refuses an old version with
`notice_changed`, which the panel answers by loading the new notice. The current notice is `early-1`
(mayassist-server `src/maya_control/setup.py`); the mock panel carries the same text, and a test pins its hash.

The pairing code comes from Maya's pod through the in-pod agent's outbound connection (the pod takes no inbound
connections).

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
  "lastHeardAt": "…",            // last report from the in-pod agent
  "lastKnown": { "state": "…", "since": "…" },  // only when maya.state is "unreachable"
  "readAt": "…",
  "timeZone": "Asia/Jerusalem"
}
```
`held` means Maya stopped and is not restarted (a refused setting, or WhatsApp ended the link). The panel offers no
re-link and no new number after a ban; only Roll back when the cause is a change. `unreachable` means the control
plane hasn't heard from the in-pod agent for 90 seconds; `lastHeardAt: null` means it never has (the panel says
so). `restarting` is the server's word for starting or stopping outside a change. Connections may report Google
as `configured` (a Google file is in place) until the engine reports the account and scopes. Hold codes (as built in mayassist-server): `setting_refused`,
`keeps_stopping` (a crash loop), `operator_needed` (Maya's storage is wrong or missing), `not_linked` (WhatsApp never
linked: Maya answers no one until it is, and `whatsapp.state` is `not_linked` too), `whatsapp_logged_out`,
`whatsapp_unlinked`, `whatsapp_elsewhere`, `whatsapp_banned`, `whatsapp_refused`, `whatsapp_keeps_failing`,
`whatsapp_ended`. The panel has words for each and a general line for any code it doesn't know. `applying` can run past 10 minutes (up to 600 s
to stop, then the start); the panel keeps showing it without a timeout. `/data/delete` depends on the server's
backup design (server D6). Server side of this file: `docs/CONTROL_PLANE.md` in mayassist-server.

**NeedsYouItem**: `{ kind: "confirm_booking", id, person: { id, name }, title, when }` or
`{ kind: "proposal_waiting", id, proposalId, author, changes }`.

**Activity**: `{ id, at, kind: "booked|reminded|asked_you|replied", person: { id, name }, title, when? }`.
Unknown kinds are shown as "Talked with {person}".

**Person**: `{ id, name, phone, language, tier: { level, of, phrase }, lastContactAt, context, summary: { text, writtenAt } | null, bookings: [{ id, title, when, status: "booked|waiting_for_you" }], reminders: [{ id, text, when }] }`.
The tier `phrase` comes from the server ("what Maya may do for this person"), because only the engine knows what
each familiarity tier allows. The panel never hard-codes tier meanings.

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
  Any other code is shown as "the check said ‘<code>’". The real reasons should come from the engine's refusal
  token, mapped to these codes or new ones (each new one needs a line in `strings.js`).
- Error codes: `network`, `unreachable`, `maya_held`, `busy`, `not_found`, `not_waiting`, `locked`,
  `not_editable`, `no_changes`, `conflict`, `not_applied`, `value_empty`, `value_too_long`, `choice_unknown`,
  `http_401`, `http_403`, `signed_out`, `provider_unknown`, `phone_invalid`, `numbers_same`, `step_order`,
  `acknowledge_needed`, `whatsapp_not_linked`, `setup_incomplete`, `already_started`, `not_available`,
  `use_connect`, `not_built`, `tz_unknown`, `clock_invalid`, `hours_order`, `value_has_controls`. Missing: `step_up_required`.

## Not covered yet

Step-up screens, editing people and tiers after setup, delegates, API tokens for other models, plugins from
other developers, the waitlist form, and a QR code as an alternative to the WhatsApp pairing code.
