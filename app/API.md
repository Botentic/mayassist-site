# What the owner panel expects from mayassist-server (proposal, v0.1)

**Status:** proposed by the panel front end on 2026-12-15. Nothing here is verified against a server, because
the server doesn't exist yet. The server's own design decides; when it differs, change `app/js/api/http.js`
and this file, and the screens stay as they are. The made-up backend (`app/js/api/mock.js`) follows this
contract, so it doubles as an executable example of every response.

Source of the needs: `_design/SITE_DESIGN.md` §2, §5 and §9.

## Ground rules

- **One origin.** The control plane serves the panel's files and the API from the same host
  (proposed: `app.mayassist.ai`). The panel calls `/api/v1/...` with the session cookie
  (`HttpOnly; Secure; SameSite=Strict`). No token is kept in JavaScript.
- **CSRF.** Every non-GET request carries `X-Mayassist-CSRF: 1`; the server refuses writes without it
  (a cross-site form can't set a custom header).
- **Step-up.** Approve, delete, support grants and API tokens need a fresh sign-in. The server answers
  `401 { "error": { "code": "step_up_required" } }`; re-authentication UI is not built yet.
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
| POST | `/maya/pause` | `{}` | Status. Instant: the engine's admission switch. Refused when held or unreachable |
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

## Shapes

**Status**
```json
{
  "maya": { "state": "running|paused|applying|held|unreachable", "since": "…",
            "reason": { "code": "whatsapp_banned|whatsapp_logged_out|whatsapp_elsewhere|setting_refused" } | null,
            "applying": { "proposalId": "c4", "startedAt": "…", "changes": [] } | null },
  "whatsapp": { "state": "linked|down|not_linked", "since": "…" },
  "lastHeardAt": "…",            // last report from the in-pod agent
  "lastKnown": { "state": "…", "since": "…" },  // only when maya.state is "unreachable"
  "readAt": "…",
  "timeZone": "Asia/Jerusalem"
}
```
`held` means Maya stopped and is not restarted (a refused setting, or WhatsApp ended the link). The panel offers no
re-link and no new number after a ban; only Roll back when the cause is a change. `unreachable` means the control
plane hasn't heard from the in-pod agent recently; the server decides what "recently" is.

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
  `http_401`, `http_403`. Missing: `step_up_required` (comes with sign-in).

## Not covered yet

Sign-in and step-up screens, onboarding (WhatsApp pairing stream, Google consent), editing people and tiers,
delegates, API tokens, plugins and skills, the waitlist form.
