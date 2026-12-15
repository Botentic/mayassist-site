# mayassist-site
mayassist public website

- Public pages: plain HTML in the root (`index`, `how-it-works`, `safety`, and the legal pages `privacy`,
  `privacy-he`, `terms`), styled by `assets/tokens.css` and `assets/site.css`. No build step; GitHub Pages
  publishes the repo as it is, at `mayassist.ai` (`CNAME`).
- Owner panel front end: `app/` (see `app/README.md`): Google sign-in, setup steps for a new owner, and the panel,
  all on made-up data for now. Kept out of the Pages build by `_config.yml`. `app/API.md` is what it needs from
  mayassist-server.
- Design: `_design/SITE_DESIGN.md`.
- Checks: `npm install`, then `npm test` and `npm run check`. Preview: `npm run serve`.
