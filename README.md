# md2pdf

**Good-looking PDFs from Markdown**: pandoc + headless Chromium, with themes, mermaid diagrams, LaTeX math, a cover page and a table of contents with page numbers. The input stays plain GitHub-flavoured Markdown that also reads well on GitHub.

![The showcase document in the five built-in themes](docs/preview.png)

```bash
md2pdf README.md                                  # → README.pdf, GitHub look
md2pdf -t academic --toc paper.md                 # LaTeX-like article with a table of contents
md2pdf -t report notes/*.md -o report.pdf         # several files, cover page, numbered chapters
md2pdf --watch draft.md --open                    # rebuild on every save
```

## Features

- **5 themes**: `github` (default), `github-dark`, `academic`, `minimal`, `report`, plus your own (see [Themes](#themes)).
- **Mermaid**: ```` ```mermaid ```` blocks become vector diagrams.
- **Math**: `$…$` and `$$…$$` (LaTeX), and GitHub's ```` ```math ```` blocks, rendered with KaTeX.
- **Code highlighting** in each theme's colors.
- **GitHub alerts**: `> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`.
- **Cover page and title block** from the front matter: title, subtitle, author(s), organization, date, abstract, logo.
- **Table of contents** with real page numbers, and **PDF bookmarks**.
- **Numbered sections**, figure captions from the image's alt text, footnotes, task lists.
- **Header and footer** text with `{title}`, `{author}`, `{date}`, `{page}`, `{pages}`.
- **Paper sizes** and margins, portrait or landscape.
- **Several input files** merged into one PDF, each starting on a new page. Relative image paths keep working.
- **Fit to page**: each diagram is scaled to fit on one page; diagrams, tables and images too wide for portrait go on a landscape page.
- **Layout markers**, as HTML comments that stay invisible on GitHub:

  | Marker | Effect |
  |---|---|
  | `<!-- pagebreak -->` | start a new page |
  | `<!-- keep -->` … `<!-- /keep -->` | keep the content on one page |
  | `<!-- landscape -->` … `<!-- /landscape -->` | put the content on landscape pages |

- **Watch mode**, **shell completion** (bash, zsh, fish), French/German/Spanish/Italian labels.
- **Offline**: mermaid and KaTeX are bundled at install time.
- **Browser extension** for Chromium and Firefox: opens `.md` files and raw Markdown URLs rendered with these themes, ready to print or to export through md2pdf (see [extension/](extension/README.md)).
- **`--safe`** for documents you don't trust: no raw HTML, no local files.

## Install

Dependencies: `bash` ≥ 4.3, `pandoc` ≥ 3, Chromium or Google Chrome. Optional: `poppler` (page numbers in the table of contents), `inotify-tools` (instant `--watch`).

```bash
sudo pacman -S --needed pandoc-cli chromium poppler inotify-tools     # Arch
sudo apt install pandoc chromium poppler-utils inotify-tools          # Debian / Ubuntu
```

Then:

```bash
curl -fsSL https://raw.githubusercontent.com/CtxtArc/md2pdf/main/install.sh | bash
```

This installs `md2pdf` into `~/.local/bin` (or `/usr/local` as root), its data into `~/.local/share/md2pdf`, and the shell completions. `md2pdf --doctor` checks everything.

From a clone: `./install.sh`, with the same options:

| Installer option | |
|---|---|
| `--prefix DIR` | install under `DIR/bin` and `DIR/share/md2pdf` |
| `--ref REF` | tag or branch to install (default: latest release, else `main`) |
| `--mermaid VERSION` | mermaid to bundle: `X.Y.Z`, `latest` or `default` (pinned in [`MERMAID_VERSION`](MERMAID_VERSION)) |
| `--katex VERSION` | KaTeX to bundle: `X.Y.Z`, `latest` or `default` (pinned in [`KATEX_VERSION`](KATEX_VERSION)) |
| `--mermaid-file FILE`, `--katex-file FILE` | bundle files you already have (offline installs; KaTeX as its npm `.tgz`) |
| `--no-mermaid`, `--no-katex` | don't bundle them; they're loaded from the CDN when a document needs them |
| `--no-completions` | skip the shell completions |
| `--no-browser-helper` | don't register the browser extension's Export helper (it needs `python3`) |
| `--uninstall` | remove md2pdf from the prefix |

zsh users installing into `~/.local`: add `fpath=(~/.local/share/zsh/site-functions $fpath)` before `compinit`.

**Arch package**: [`packaging/arch/PKGBUILD`](packaging/arch/PKGBUILD) → `cd packaging/arch && updpkgsums && makepkg -si`.

**Update**: `md2pdf --update --check`, then `md2pdf --update`. It keeps your mermaid and KaTeX versions, and only manages installs made by `install.sh`. Update a package through its package manager, and a clone with `git pull`.

## Usage

```
md2pdf [options] FILE.md... [-o OUT.pdf]

look        -t, --theme NAME|FILE.css   --list-themes   --paper SIZE   --landscape
            --margin "T R B L"   --lang CODE
structure   --toc / --no-toc   --toc-depth N   --cover / --no-cover   -N, --number-sections
            --chapters   --header "TEXT"   --footer "TEXT"   --no-page-numbers
            --sign   --sign-text "TEXT"   --no-outline   --no-highlight
output      -o, --output FILE   -w, --watch   --open   --config FILE   --no-config
            --safe   --base-url URL
maintenance --doctor   --update [--check]   -V, --version   -h, --help
```

- `--paper`: `A3`, `A4`, `A5`, `B5`, `Letter`, `Legal` or `WIDTHxHEIGHT` in mm (`180x250`).
- `--margin`: CSS order, mm by default: `20`, `15 13`, `15mm 13mm 16mm 13mm`, `2cm`.
- `--header` / `--footer`: one text is centered; `"left | center | right"` uses the three positions. The default footer is `{page} / {pages}`.
- `--sign`: colophon line in the bottom margin of page 1, signed CtxtArc (`--sign-text` for your own text).
- `--safe`: for documents you don't trust, for example downloaded from the web. Normally the document's raw HTML and JavaScript run in Chromium with access to your files. `--safe` drops raw HTML (the layout markers stay), embedded content, and images that point at local files.
- `--base-url URL`: resolve the document's relative image paths against `URL`, for a Markdown file that came from a web page.
- `md2pdf IN.md OUT.pdf`, the v1 syntax, still works.

### Front matter

```yaml
---
title: Rapport d'étude
subtitle: DNS resolution, step by step
author: [Jane Doe, CtxtArc]     # one or several
organization: Grenoble INP Esisar
date: today                           # written out in the document's language
lang: fr
abstract: |
  A paragraph of **Markdown**.
logo: img/logo.png
md2pdf:                               # any setting from the next section
  theme: academic
  toc: true
  toc-depth: 2
---
```

Without a front-matter `title`, a single `# Heading` at the top of the document becomes the title when a cover, a table of contents or numbered sections are on.

### Settings

Each setting can be set in four places. Lowest priority first:

1. the theme's defaults
2. `~/.config/md2pdf/config` (or `--config FILE`)
3. the document's `md2pdf:` front-matter block
4. the command line

| Setting | Values | Default |
|---|---|---|
| `theme` | theme name or `.css` file | `github` |
| `paper`, `orientation`, `margin` | see above; `portrait` / `landscape` | `A4`, `portrait`, `14 13 16 13` |
| `lang` | `en`, `fr`, `de`, `es`, `it`, … | front matter `lang`, else `$LANG` |
| `toc`, `toc_depth`, `toc_title` | yes/no, 1–6, text | `no`, `3`, by language |
| `cover`, `number_sections`, `chapters` | yes/no | `no` (themes may change it) |
| `header`, `footer` | text with `{…}` fields | none, `{page} / {pages}` |
| `sign`, `sign_text` | yes/no, text | `no` |
| `outline`, `highlight` | yes/no | `yes` |
| `mermaid_theme` | `default`, `neutral`, `dark`, `forest`, `base` | from the theme |

Example `~/.config/md2pdf/config`:

```ini
# my defaults
theme  = academic
paper  = A4
lang   = fr
footer = {author} | | {page} / {pages}
```

## Themes

`md2pdf --list-themes` shows what's available:

| Theme | Look | Defaults |
|---|---|---|
| `github` | GitHub's light theme | |
| `github-dark` | GitHub's dark theme, for reading on screen | dark mermaid diagrams |
| `academic` | LaTeX-like article: serif, justified, booktabs tables, numbered figures | numbered sections, wider margins |
| `minimal` | modern sans-serif, accent color, no borders | page number bottom right |
| `report` | business report: cover page, navy and orange, chapters on new pages | cover, TOC, numbered sections, header and footer |

`academic` looks best with Latin Modern (Arch: `otf-latin-modern`, `otf-latinmodern-math`); it falls back to other serif fonts. `minimal` prefers Inter, and `report` prefers Source Sans 3; both fall back to common sans-serif fonts.

### Your own theme

A theme is one CSS file in `~/.config/md2pdf/themes/`: `NAME.css` or `NAME/theme.css`. It starts with a header comment that sets its defaults, and it can extend another theme:

```css
/* md2pdf-theme
   description: my report, in burgundy
   extends: report
   cover: no
   footer: {title} | | {page}
*/
:root { --navy: #5b1240; --accent: #c9a227; }
```

Header keys: `description`, `extends`, and any setting from the table above. A user theme with a built-in name replaces the built-in one. You can also pass any CSS file directly: `md2pdf -t ./my.css doc.md`.

The built-in themes in [`share/md2pdf/themes`](share/md2pdf/themes) show what to style. Useful hooks:

- `.markdown-body`: the document
- `.title-block` (`.with-cover .title-block` for the cover page) and `#TOC`
- `.markdown-alert-*`, `figure` / `figcaption`, `.header-section-number`
- the `--hl-*` variables for code colors
- `@page` rules for the header and footer font

## Browser extension

[`extension/`](extension/README.md) is a browser extension in the spirit of *Markdown Viewer*. It opens local `.md` files and raw Markdown URLs rendered with md2pdf's themes, adds a toolbar (theme, paper, contents, numbering, cover), and offers two ways out:

- **Print…**: the browser's print dialog.
- **Export PDF**: the md2pdf CLI through a native messaging helper that `install.sh` registers. The PDF is identical to a command-line build.

```bash
make extension     # → extension/dist/chromium and extension/dist/firefox (load unpacked; zips for releases)
```

## How it works

1. **pandoc** reads the front matter with a small Lua writer ([`meta.lua`](share/md2pdf/meta.lua)), then turns the Markdown into one HTML page with [`template.html`](share/md2pdf/template.html), [`base.css`](share/md2pdf/base.css) and the theme.
2. **[`page.js`](share/md2pdf/page.js)** runs in the page: it converts alerts and figures, renders math and diagrams, applies the layout markers, and scales or rotates whatever doesn't fit.
3. **Headless Chromium** prints the page to PDF. With a table of contents, it prints twice: the first PDF gives the page of every heading (its named destinations, read with `pdfinfo -dests`), the second one has the numbers.

## Development

```bash
make vendor       # bundle mermaid and KaTeX in the checkout (gitignored), so bin/md2pdf works from the repo
make test         # tests (needs poppler)
make lint         # shellcheck
make showcase     # examples/showcase-<theme>.pdf for every theme
make extension    # build the browser extension (node/npm)
python3 tests/extension.py   # extension end-to-end test (playwright)
```

The repository uses the same layout as an install (`bin/`, `share/md2pdf/`), so `bin/md2pdf` runs from a clone. `MD2PDF_KEEP_HTML=1` keeps the intermediate HTML next to the input, so you can debug a layout in a browser.

To release: bump [`VERSION`](VERSION) and `pkgver` in the PKGBUILD, add a [`CHANGELOG.md`](CHANGELOG.md) entry, then `git tag vX.Y.Z && git push --tags`.

## License

[MIT](LICENSE) © CtxtArc. mermaid and KaTeX are MIT-licensed and downloaded at install time; they aren't stored in this repository.
