# _design: the site and owner panel design (draft)

Nothing in this folder is part of the live site. GitHub Pages' default build skips folders whose names
start with `_` (verify on the first merge), and no live page links here.

| File | What it is |
|---|---|
| `SITE_DESIGN.md` | The design: public site pages, the owner panel's screens and states, text direction rules, build slices. Also a build prompt |
| `tokens.css` | Colours, type, spacing and the text-direction classes, taken from today's pages plus panel states |
| `bidi-test.html` | Nine checks for names, numbers and free text in either direction. Open it in a browser |
| `panel-home.html` | A static mock-up of the panel's Home screen with made-up people |
| `draft.css`, `*.js` | Layout and small scripts for the two pages above |

To look at the pages: open the `.html` files straight from a checkout in a browser. They load nothing
from the internet.
