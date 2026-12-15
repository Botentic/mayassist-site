# Mayassist logo

The logo Ori chose: one violet-to-blue stroke that writes an M, and the word "mayassist" in lower case.
`mayassist-logo-source.png` is the original. Everything else here is rebuilt from it as clean vectors by
`tools/logo/build.py`.

| File | Use |
|---|---|
| `logo-horizontal.svg` | Headers (site and owner panel): mark beside the word. |
| `logo.svg` | Stacked, like the source: mark above the word. For larger placements. |
| `mark.svg` | The M alone, tight box. In-page decoration. |
| `favicon.svg`, `favicon-32.png` | Browser tab icon (mark alone). |
| `apple-touch-icon.png`, `icon-192.png`, `icon-512.png` | Home-screen icons, mark on the page colour. |
| `og-image.png` | 1200 x 630 link preview for chat apps and social sites. |

The owner panel is served from its own address, so `app/img/` holds copies of the files it uses.
`npm run check` fails if a copy differs from the file here.

## How it was made

- **The mark** is one smooth stroke with round ends, fitted to the source's shape (its centreline is in
  `tools/logo/mark-path.json`). The source stroke wobbles a little in width; the rebuilt one is even, so it
  stays crisp at 16 px and at poster size.
- **The word** is Inter Medium, turned into outlines, so the logo needs no font file. Inter is
  (c) The Inter Project Authors, released under the SIL Open Font License 1.1, which allows this.
  Letter spacing is +2%.
- **Colours**, sampled along the source stroke, left to right: `#7609fc` (violet), `#6427fb` at 45%,
  `#256bfd` at 72%, `#00a0fd` (cyan). The word is `#0f111c`, and `#ececef` when the reader's system is
  in dark mode (the SVGs carry that rule themselves).

## Colours on the site

The gradient is for the mark and for decoration. The blue and cyan are too light for text on the page, so
`assets/tokens.css` takes text colours from darker points on the same gradient: `--accent: #4947fb`
(5.6:1 on the page background) and `#a98bff` in dark mode. The home page's lead band runs violet to blue
(`--hero` to `--hero-2`), darkened so white text reads at both ends. `npm run check` tests every text pair.

## Rebuilding

    pip install fonttools pillow cairosvg
    python3 tools/logo/build.py [path/to/Inter-Medium.otf]

It needs Inter Medium and Inter Regular (the Regular file is found by name beside the Medium one).
Run from the repo root; it rewrites this folder's generated files and the copies in `app/img/`.
