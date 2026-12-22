<p align="center"><img src="assets/brand/logo.svg" alt="Mayassist" width="240"></p>

# mayassist-site
mayassist public website

- Public pages: plain HTML in the root (`index`, `how-it-works`, `safety`, and the legal pages `privacy`,
  `privacy-he`, `terms`), styled by `assets/tokens.css` and `assets/site.css`. No build step; GitHub Pages
  publishes them at `mayassist.ai` (`CNAME`). `_config.yml` lists what stays out; `npm run check` fails if a file
  that isn't public is missing from that list.
- Owner panel front end: `app/` (see `app/README.md`): Google sign-in, setup steps for a new owner, and the panel,
  on made-up data as committed here. Kept out of the Pages build by `_config.yml`. `app/API.md` is its contract with
  the server and says what is built there.
- Logo and brand colours: `assets/brand/` (see its README; rebuilt by `tools/logo/build.py`).
- Design: `_design/SITE_DESIGN.md`.
- Checks: `npm install`, then `npm test` and `npm run check`. Preview: `npm run serve`.

## The owner panel's address

The panel has no public address yet, so the public pages say it is coming and link to nothing. `npm run check` fails
if one of them links to a panel address while `PANEL_IS_LIVE` in `tools/check.mjs` is `false`. When the panel is live:

1. Set `PANEL_IS_LIVE` to `true`.
2. In the header of `index.html`, `how-it-works.html` and `safety.html`, add as the last link of the site navigation:
   `<a class="signin" href="https://PANEL-ADDRESS/">Owner sign-in</a>`.
3. In `index.html`, section "Your own control panel, coming next": put the heading back to "Your own control panel",
   and replace the "Not open yet" note with `<a class="btn primary" href="https://PANEL-ADDRESS/">Owner sign-in</a>`.
4. Read the pages' lines about pausing Maya and about who sets her hours, and change them if the panel does it now.
