# Owner panel (front end)

The panel an owner uses to see and steer their Maya: her state, what she did, the people she talks to, her
settings (as checked proposals), connections, reports and support access. Built from `_design/SITE_DESIGN.md`.

**Today it runs on made-up data.** Every person, number and event is invented (phone numbers use the `+999` test
range, e-mail addresses `example.com`), and a yellow banner on every screen says so.

## Look at it

- Quickest: open `app/index.html` in a browser straight from a checkout. It loads nothing from the internet.
- Under the real security policy: `npm run serve`, then open http://127.0.0.1:8080/app/.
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
- `js/views/` one file per screen. `js/app.js` the header, Pause, navigation and routes (`#/people/p2`).

## Not served by GitHub Pages

`_config.yml` keeps `app/` out of the mayassist.ai build: the design puts the panel on its own address
(proposed: `app.mayassist.ai`), served by the control plane.

## Checks

`npm install` once (it brings in jsdom, for the tests only), then `npm test` and `npm run check`.
