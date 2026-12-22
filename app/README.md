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
  the real server; `index.js` picks one (below). `API.md` is what the panel expects from the server.
- `js/views/` one file per screen. `js/app.js` the header, Pause, navigation and routes (`#/people/p2`), and
  which of the three modes the page is in: sign-in, setup or panel.

## Made-up data or the real server

`index.html` says which backend to use: `<meta name="mayassist-api" content="mock">` as committed here.

- **For the real server**, the step that copies `app/` into the server's files must change that `mock` to `http`
  and fail if it didn't find the line, for example:

      sed -i 's|<meta name="mayassist-api" content="mock">|<meta name="mayassist-api" content="http">|' index.html
      grep -q '<meta name="mayassist-api" content="http">' index.html

- **Made-up data can't run there by accident.** It runs only from a file or on `localhost`. Anywhere else, and when
  the line is missing or misspelt, the panel shows "The panel isn't connected" and starts nothing.
- **A hosted preview** of the made-up data has to say so in its own copy of the page, beside the line above:
  `<meta name="mock-preview" content="allow">`. Never commit that line here.

## Sign-in

The panel never sees a Google token. "Continue with Google" is a full-page trip to the server, which talks to
Google and sets an HttpOnly session cookie that lasts 12 hours; the panel only asks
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

`_config.yml` keeps `app/` out of the mayassist.ai build: the panel will have its own address, served by the server.
That address isn't decided or live yet, so no public page links to it (the root `README.md` says how to put the links
back).

## Against the real server

The server is built for sign-in, status, connections, reports, support access, skills and updates, and setup's phone
and WhatsApp steps. The rest answers "not built yet" (the table in `API.md`), which the panel shows calmly instead of
as an error. Two of those matter most:

- **Pause.** The panel says it can't stop Maya yet and gives the support address to contact instead. That address
  is `MA.support` in `js/core/strings.js`; set `confirmed: false` if it changes, and the panel marks the new one as
  unconfirmed.
- **Start.** Maya starts by herself once WhatsApp is linked. Setup says so before the owner asks for a linking code,
  and opens the panel when she is running.

`tests/server-shape.test.js` runs the panel with its real client against a fake server in those shapes.
`tests/panel-faults.test.js` does the same when answers are late, lost, broken, refused or out of order.

## Checks

`npm install` once (it brings in jsdom, for the tests only), then `npm test` and `npm run check`.
