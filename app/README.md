# Owner panel (front end)

The panel an owner uses to see and steer their Maya: her state, what she did, the people she talks to, her
settings (as checked proposals), connections, reports and support access. Built from `_design/SITE_DESIGN.md`.

**Today it runs on made-up data.** Every person, number and event is invented (phone numbers use the `+999` test
range, e-mail addresses `example.com`), and a yellow banner on every screen says so.

## Look at it

- Quickest: open `app/index.html` in a browser straight from a checkout. It loads nothing from the internet.
- Under the real security policy: `npm run serve`, then open http://127.0.0.1:8080/app/.
- It opens on the **sign-in screen**. The Google button is pretend: pick *Alex* to land in a set-up panel, or
  *Robin* to walk the seven setup steps a new owner sees (about you, Maya, phone, WhatsApp, Google, people,
  test message). The preview remembers who is signed in for the tab only; *Sign out* in the header ends it.
- The banner's **Preview controls** switch Maya between Running, Paused, Held and Can't reach, change WhatsApp's
  state, and make the next change fail to start, so you can see each state the design describes.

## How it's built

- Plain JavaScript and CSS, no build step and no dependencies, like the rest of this repo. Classic scripts (not
  modules) so the page also opens from a file.
- `js/core/` text-direction helpers (`dom.js`: user text is only ever inserted as text), dates in the owner's time
  zone, and the English catalogue (`strings.js`; every string the panel shows).
- `js/api/` the data layer. `contract.js` lists the methods; `mock.js` is the made-up backend; `http.js` talks to
  `mayassist-server`. `index.html` picks one with `<meta name="mayassist-api" content="mock">`: set it to `http`
  when the control plane serves the panel. `API.md` is what the panel expects from the server.
- `js/views/` one file per screen. `js/app.js` the header, Pause, navigation and routes (`#/people/p2`), and
  which of the three modes the page is in: sign-in, setup or panel.

## Sign-in

The panel never sees a Google token. "Continue with Google" is a full-page trip to the control plane, which runs
the OAuth code flow (PKCE, state, nonce) and sets an HttpOnly session cookie; the panel only asks
`GET /api/v1/session` who is signed in. Any call that answers `signed_out` brings back the sign-in screen
(`MA.api.guard`). Sign-in asks Google for name and e-mail only; the calendar is a separate, later step.

## Adding a page

A new screen is one file and one script tag, without touching `app.js`:

```js
MA.addPage({
  key: "skills",                       // its route (#/skills) and its label key "nav.skills"
  after: "connections",                // where it goes in the navigation (default: last)
  view: function (ctx, params, query) { /* return a node built with MA.dom.h */ },
  strings: { "nav.skills": "Skills and updates" }   // its own English text
  // optional: phone: true (bottom bar), nav: false (no entry),
  //           routes: [[/^skills\/([^/]+)$/, "skill", ["id"]]], views: { skill: fn }
});
```

`js/views/skills.js` is the worked example. Add its `<script>` after `common.js` and before `app.js` in
`index.html`, and its route to `tests/panel.test.js` so the tests open it.

## Not served by GitHub Pages

`_config.yml` keeps `app/` out of the mayassist.ai build: the design puts the panel on its own address
(proposed: `app.mayassist.ai`), served by the control plane.

## Against the real server

`tests/server-shape.test.js` runs the panel with its real client against a fake server that answers like
mayassist-server's control plane as built today: session, status, connections, reports and support access work,
and everything else answers "not built yet", which the panel shows calmly instead of as an error. If Pause isn't
built yet, the panel says so and gives the support address to contact instead. That address
(`MA.support` in `js/core/strings.js`) is team@mayassist.ai, confirmed by Ori; set `confirmed: false` if it
changes, and the panel marks the new one as unconfirmed.

## Checks

`npm install` once (it brings in jsdom, for the tests only), then `npm test` and `npm run check`.
