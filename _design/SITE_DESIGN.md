# mayassist.ai: site and owner panel design (v0.2, draft)

Status: **draft for Ori's review. Nothing here is live.** No page in this folder is linked from the site,
and the folder name starts with `_`, so GitHub Pages' default Jekyll build leaves it out of the published
site even after a merge **(verify on the first merge: the repo has no `.nojekyll` today)**.

- **Source:** the channel's design `DESIGN.md` v0.1 (2026-12-15), adapted here to the server design Ori
  chose on 2026-12-15 (K3s, one Maya per pod) and to the review of that design against the engine code.
- **Fits what this repo already holds:** four plain static pages (`index`, `privacy`, `privacy-he`,
  `terms`), one inline stylesheet per page, a light and dark palette, no build step, `noindex` on the home
  page, `CNAME` = `mayassist.ai`. This design keeps that look and that simplicity for the public site.
- **Marks:** **(unverified)** = not checked against a live system or a source; **(decision)** = Ori's call;
  **(server)** = something the panel needs from `mayassist-server`, listed together in §9.
- **How to use it as a build prompt:** read §1, then the section for the slice you build. Each slice ends
  with "Done when". Engine and server work follow their own repos' rules; this file decides nothing there.

---

## 1. Decisions in this design

1. **Two products on one domain.** `mayassist.ai` stays a static site in this repo. The owner panel lives
   at `app.mayassist.ai` as its own app, served by the control plane in `mayassist-server`, not by GitHub
   Pages. **(decision: confirm the subdomain)**
2. **The public site stays waitlist-only and `noindex`** until Ori opens it. No paid sign-up, no pricing
   numbers, no public marketing while the pilot runs.
3. **Keep today's look.** Paper `#fbfaf7`, ink `#1d1d1f`, blue accent `#3a5bd9` (dark: `#8ea4ff`), system
   font stack, 680 px reading column. The earlier teal proposal is an option, not a change (§7).
   **(decision)**
4. **No build step for the public site.** Plain HTML plus one shared stylesheet (`/assets/site.css`, to be
   extracted from the inline styles). A static generator only if the page count passes about 15.
5. **The panel shows Maya as the server actually runs her:** one pod per Maya, a restart that can take up
   to 10 minutes, a "held" state the owner can't clear alone, and Pause as the one instant control (§5.2).
6. **Every change is a proposal, checked before it is applied.** The owner sees a plain diff; the server
   validates it with the engine's own parsers and a dry boot; Maya restarts at a quiet moment; a failure
   rolls back by itself (§5.5).
7. **English UI now; every user-entered value renders safely in either direction** (§6). The existing
   Hebrew privacy page stays as it is.

---

## 2. What the server design means for the site and panel

From the K3s note and its review (the review sits in the channel's shared folder, not in this repo):

| Server fact | What the owner sees |
|---|---|
| One Maya = one pod with its own volume; tenants share a node's outbound IP | Nothing technical. The panel never shows hosts, pods or IPs |
| Owner settings are read when Maya starts; a bad value stops her from starting | Settings changes are **proposals** with a check, then "Maya restarts to apply this" (§5.5) |
| A clean stop can take up to 10 minutes (she finishes conversations in progress first) | "Applying… usually a few minutes, up to 10. Maya finishes what she's doing first." Never a spinner with no words |
| Some stops are not restarted automatically (a refused setting, WhatsApp saying the account is banned, logged out or connected elsewhere) | State **Held** with a plain reason and "Mayassist has been told". No "reconnect" or "new number" button after a ban |
| Pause is the engine's admission switch, read every second | **Pause** is instant, one click, no confirmation. Resume asks once |
| The pod has no inbound port; a small agent in the pod dials out to the control plane | The panel works through the control plane only. If the agent is offline, the panel says "Can't reach Maya right now" and shows the last known state with its time |
| Data stays on the tenant's volume; the control plane keeps account metadata and encrypted config versions | Activity and people are read live from Maya. A slow read shows a loading line, not a blank page |
| Backups are copies of that volume, kept no longer than the privacy page allows | "Delete my data" says what is deleted, when, and that backups expire within the stated window **(decision: window)** |
| Health = the kernel loop is turning; the WhatsApp line is reported separately | The header shows Maya's state and the line's state as two facts, never merged into one "OK" |

---

## 3. The public site (`mayassist.ai`, this repo)

### 3.1 Pages

| Path | Status | Content |
|---|---|---|
| `/` | exists, revise | One line on what Maya does; three proof points (she says she is an AI; she asks before she acts; each person is kept separate); "private pilot" note; waitlist call to action (later) |
| `/how-it-works` | new | The go-between idea in one synthetic example: Maya talking to two people, each in their own chat, and the owner confirming. What she never does |
| `/safety` | new | AI disclosure; asking before acting; one separate conversation per person; what is stored and for how long (links to `/privacy`); deleting your data; pausing Maya |
| `/help` | new, later | Getting started, linking WhatsApp, connecting Google, reporting a problem, pausing, deleting |
| `/privacy`, `/privacy-he`, `/terms` | exist, **unchanged by this design** | Any change is a legal text change and goes through Ori separately |
| `/status` | later | A hosted status page, linked, not built here |
| `/join` | later | Waitlist form. Needs a form backend that stores an e-mail with consent **(server)** or a hosted form **(decision)** |

Rules for every public page:
- `<meta name="robots" content="noindex">` until Ori opens the site.
- The same header (wordmark "Mayassist") and footer (Privacy, פרטיות (עברית), Terms, contact e-mail).
- No third-party scripts, fonts or trackers. No cookies. So no cookie banner is needed **(unverified for
  Israeli law; ask before launch)**.
- Copy: short plain sentences; Maya speaks in the first person only inside example messages; the site speaks
  about her in the third person ("Maya asks you before she books").

### 3.2 Home page wireframe

```
┌──────────────────────────────────────────────────────────────┐
│ Mayassist                                       [Sign in]*    │  * hidden until the panel exists
├──────────────────────────────────────────────────────────────┤
│ Maya coordinates with the people in your life                 │
│ on your behalf, and asks you before she acts.                 │
│                                                               │
│  ● She says she's an AI, every time it matters.               │
│  ● She asks you before she books or promises anything.        │
│  ● Each person gets their own separate conversation.          │
│                                                               │
│  [ Private pilot: by invitation only ]                        │
│                                                               │
│  How it works →        Safety and privacy →                   │
├──────────────────────────────────────────────────────────────┤
│ Privacy · פרטיות (עברית) · Terms · team@mayassist.ai          │
└──────────────────────────────────────────────────────────────┘
```

### 3.3 Done when (public site slice)
- Every page passes the bidi test page (§6) checks in Chrome, Safari and Firefox, light and dark.
- Every page has `noindex`, no external request (checked in the browser's network tab), and a working footer.
- Contrast of text and the accent on paper meets WCAG 2.2 AA (4.5:1 for body text).
- `CNAME` is unchanged and no DNS record is touched.

---

## 4. Owner panel (`app.mayassist.ai`): information architecture

```
Header ........ Maya: Running / Paused / Applying / Held / Can't reach   ·   WhatsApp: Linked / Down   ·  [Pause Maya]
Home .......... what needs you · today's activity · Maya's state with its time
Activity ...... what Maya did, by person and by day · bookings · reminders · open loops
People ........ each person · their tier · what Maya knows about them
About you ..... your name, how to address you, language, time zone, working hours
Maya .......... her name with others, her voice, the AI-disclosure line (locked)
Changes ....... proposals waiting · history · roll back
Connections ... WhatsApp · Google · (later: plugins, skills)
Reports ....... report a problem · status of each report
Settings ...... security · delegates · API access · export · delete
Support ....... help · contact · support access (grant, revoke)
```

Order of build: Header and Home, Activity, People (read-only), About you (read-only) first; editing
comes with the write path (§5.5); Connections and Reports after.

---

## 5. Panel screens

### 5.1 Layout
- Left navigation on wide screens, bottom bar with five items on phones (Home, Activity, People, Changes, More).
- The header bar is on every screen and holds the two states and **Pause Maya**.
- Content column 720 px max; tables become stacked cards under 600 px.
- All spacing and alignment with CSS logical properties so an RTL locale later needs no new CSS (§6).

### 5.2 Maya's states (header)

| State | Meaning (server) | Colour | Owner's action |
|---|---|---|---|
| **Running** | Kernel loop turning, admission open | ink on paper, green dot | Pause |
| **Paused** | Admission switch on; Maya answers no one | amber | Resume (asks once) |
| **Applying** | A planned restart for a change or an update; can take up to 10 minutes | blue | None; shows what is being applied |
| **Held** | Maya stopped and is not restarted: a refused setting, or WhatsApp ended the link (banned, logged out, connected elsewhere) | red | Read the reason; "Mayassist has been told". Only Roll back is offered when the cause is a change |
| **Can't reach** | The control plane has not heard from the tenant agent recently | grey | None; shows the last known state and when |

WhatsApp is a separate pill: **Linked**, **Down** (with since when), **Not linked**. A Held state from
WhatsApp never shows a "link again" button; the reason line says to contact Mayassist (no new number and
no re-link after a ban, by the project's own rule).

### 5.3 Home
```
┌ Header ──────────────────────────────────────────────────────────────────────┐
│ Maya ● Running · since 09:02       WhatsApp ● Linked          [ Pause Maya ] │
└──────────────────────────────────────────────────────────────────────────────┘
 Needs you (2)
  ▸ Confirm Thursday 10:00 with <bdi>דנה כהן</bdi> ................ [Open]
  ▸ A change is waiting for your approval (proposed by Support) ... [Review]
 Today
  09:14  Booked "Coffee" with <bdi>Sam Ortiz</bdi> for Thu 10:00
  11:40  Reminded <bdi>Leah</bdi> about Friday
 Maya's state was read at 12:03 (your time zone, Asia/Jerusalem).
```
(The mock-up `panel-home.html` (in this folder) draws this with synthetic people.)

### 5.4 People
- List: name (isolated, `dir="auto"`), tier as a plain phrase ("Partner: can ask Maya for reminders"),
  language, last contact. Phone numbers always shown left-to-right.
- Person page: what Maya knows (the context text, read-only until the engine has a writer), last summary
  (marked "written by Maya"), bookings, reminders.
- Adding a person or changing a tier is a proposal (§5.5). The panel never sends anyone a message.

### 5.5 Changing a setting: propose, check, apply
```
 Edit form ──▶ Proposal (who, why, diff) ──▶ Check ──▶ Owner approves ──▶ Apply ──▶ Done / Rolled back
                                              │                              │
                       engine parsers + dry boot (server)       quiet moment, restart (≤10 min),
                       a failed check can't be approved         health check, automatic roll back
```
- **The diff in words:** "Maya will call you ‘Ori’ instead of ‘Mr. Atary’." Raw file diffs only under "Show details".
- **Who can propose:** the owner, a delegate, Mayassist support (only with a grant), an outside model through
  an API token. Only the owner approves. Owner edits can be one click (propose and approve together).
- **Apply copy:** "Maya restarts to apply this. She finishes what she's doing first, so it can take up to
  10 minutes. You can keep using the panel."
- **Rolled back copy:** "Maya couldn't start with this change, so she's back on the previous settings. Nothing
  was lost. Reason: ‘time zone not recognised’." (Reasons come from the engine's refusal token, translated.)
- **Locked lines:** the AI-disclosure line, and anything that would grant Maya new permissions, are not
  editable. Settings words cannot give her powers.
- **Done when:** a broken setting is refused at the check; a good one applies and Maya returns to Running; a
  forced failure rolls back by itself and says why; every version shows in History with author and reason.

### 5.6 Onboarding wizard (concierge first)
The first owners are onboarded by Ori by hand; the wizard is written from those sessions. Screens, in order:
1. **About you:** name, what Maya calls you, language, time zone (detected, confirm), working hours.
2. **Your Maya:** her name with others, one of three tone presets, the disclosure line shown locked.
3. **People:** add by hand or import (later); pick a tier with plain descriptions. Nothing is sent to anyone.
4. **Google:** connect your calendar through Google's own consent screen, opened in your browser. The panel
   lists each permission and why. "Connected" shows only after Maya's next start proves it is mounted.
5. **WhatsApp:** a plain note on the risk of the current connection method and an "I understand" record
   (text version and time saved); then the pairing code or QR streamed from Maya's pod; the panel confirms
   when linked. **(decision: which channel and wording, per the open rulings)**
6. **Test drive:** Maya sends you her opening line; you reply; you see it arrive in Activity. Then **Start Maya**.

Maya starts **paused** and only the owner starts her.

### 5.7 Reports and support
- "Report a problem" on any activity item (carries that item's reference) or as free text.
- Two severities: **Urgent** (wrong person told something, private information crossed, an act you never
  approved, Maya claimed something that didn't happen) offers **Pause Maya now** on the same screen; **Normal**
  for tone, wording, slowness.
- Status per report: Received, Looking, Fixed in your settings, Fixed in version X, Won't change (with why).
- Support reads only with a time-boxed grant the owner gives and can revoke; every read is in the audit list.

### 5.8 Settings: data rights
- **Export:** owner settings, people, summaries, activity, as a zip.
- **Delete:** re-authenticate, then a plain list of what is deleted and when, matching the privacy page
  (today: within 7 days of a request), including backups **(decision: backup window, server)**.

---

## 6. Text direction and safe rendering (English UI, any-direction user text)

Rules for both the site and the panel:
1. `<html lang="en" dir="ltr">` for the English UI. Every string in a message catalogue from day one.
2. **User-entered text** (names, context, report text, notes): block elements get `dir="auto"`; inline values
   are wrapped in `<bdi>`; inputs and textareas get `dir="auto"`; multi-line free text uses
   `unicode-bidi: plaintext`.
3. **Always left-to-right islands:** phone numbers, e-mail addresses, codes, version strings, pairing codes:
   `<bdi dir="ltr">` (class `.ltr` in `tokens.css`).
4. **Bidi control characters in names** (U+202A–U+202E, U+2066–U+2069, U+200E, U+200F): stored as typed,
   **removed for display** in names, and a small warning shows on the person's page. In free text they are
   shown as visible markers.
5. **Escaping:** all user text is inserted as text, never as HTML (`textContent`, or the framework's
   escaping). No `innerHTML` with user data, ever. Strict Content-Security-Policy on the panel.
6. **Layout:** CSS logical properties only (`margin-inline-start`, `padding-inline`, `inset-inline-end`,
   `text-align: start`); arrows and chevrons flip with `:dir(rtl)`.
7. **Dates and times:** `Intl.DateTimeFormat` in the owner's time zone, with the zone shown when it differs
   from the viewer's.
8. **Done when:** `bidi-test.html` renders every row as its "expected" line in Chrome, Safari and Firefox,
   light and dark.

---

## 7. Design language

- **Feel:** calm, plain, trustworthy. A capable assistant, not a robot. Lots of space, one accent.
- **Colours:** `tokens.css` holds today's palette plus state colours: amber `#b7791f` for "needs you" and
  Paused, red `#c2410c` only for Held, Urgent and the Pause button's pressed state, green `#2f855a` for
  Running. Dark mode values beside each. The earlier teal accent `#0f8b8d` is listed as an alternative.
  **(decision)**
- **Type:** the system font stack today (no web font, no external request). If a web font is wanted later,
  self-host one with Latin, Hebrew and Arabic coverage (IBM Plex Sans with its Hebrew and Arabic sets, or
  Noto Sans) **(decision)**.
- **Base size:** 17 px on the public site (as today), 16 px in the panel.
- **Name:** the product is **Mayassist**, the assistant is **Maya**. A text wordmark until a logo exists.
- **Voice:** "you" for the owner; Maya's own messages in first person; no exclamation marks in system text.

---

## 8. Accessibility

- WCAG 2.2 AA: contrast, focus rings visible on every control, keyboard-only use of the whole panel.
- **Pause Maya** is reachable by keyboard from anywhere (a skip link and a shortcut), labelled for screen readers.
- State is never shown by colour alone: every state pill has a word.
- Motion: none needed; respect `prefers-reduced-motion` if any is added.

---

## 9. What the panel needs from `mayassist-server` **(server)**

A list for the server's own design, not an API spec:
1. Account sign-in (passkeys first, e-mail link fallback), short sessions, step-up re-authentication for
   approvals, deletes, support grants and API tokens.
2. Tenant state for the header: Maya's state (§5.2), WhatsApp state, the time of the last report from the agent.
3. Live reads through the tenant agent: activity, people, a person's page, summaries; read-only.
4. Proposals: create, validate (engine parsers plus dry boot), approve, apply, roll back; history with author.
5. Pause and resume (the admission switch), instant, audited.
6. The WhatsApp link step: stream the pairing code or QR from the pod to the browser.
7. Google consent: Mayassist's verified Google app, redirect back to the panel.
8. Reports and support grants, with an audit list.
9. Export and delete, with backup expiry stated.
10. The waitlist form's storage, if not a hosted form.

## 10. Build slices (each needs Ori's go)

| Slice | Where | Scope | Done when |
|---|---|---|---|
| S0 | this repo | Shared `assets/site.css` from `tokens.css`; revise `/`; add `/how-it-works`, `/safety`; all `noindex` | §3.3 passes; legal pages unchanged byte for byte |
| S1 | panel app | Sign-in; Header, Home, Activity, People read-only for Ori's own Maya | Ori sees his Maya's real state and activity; no write exists |
| S2 | panel + server | Proposals, check, apply, roll back | §5.5's "Done when" |
| S3 | panel + server | Reports, support grants, export and delete | A report shows its status changes; a delete gives a receipt |
| S4 | panel + server | Onboarding wizard | A test owner reaches "Start Maya" with a test line |

## 11. Open for Ori
1. Subdomain for the panel (`app.mayassist.ai`), and where it is hosted (beside the control plane, not Pages).
2. Keep today's blue accent, or move to the teal.
3. The waitlist: a hosted form or the server's own endpoint, and when it opens.
4. Backup retention window shown on the delete screen and the privacy page.
5. Which WhatsApp connection the onboarding describes, and the exact risk wording.
