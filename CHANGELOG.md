# Changelog

## 1.2.0 — 2026-12-17

Browser extension and safe mode.

- **Browser extension** (`extension/`, Chromium and Firefox): renders local `.md` files and raw Markdown URLs
  with md2pdf's themes (shared `base.css`, themes and `page.js`), with a toolbar for theme, paper,
  contents, numbering and cover page, and two outputs: browser print, or **Export PDF** with the CLI.
- **Native messaging helper** (`share/md2pdf/native-host/`): registered by `install.sh` and `make install`
  for Chrome, Chromium, Brave, Vivaldi, Edge, Firefox and LibreWolf; validates every request. Web documents
  are compiled with `--safe` and saved to Downloads.
- **`--safe`**: drops raw HTML (layout markers kept), embedded content and local-file images, for documents
  you don't trust. **`--base-url`**: resolves relative images of documents that came from the web.
- mermaid now runs with `securityLevel: "strict"`; Chromium keeps its sandbox unless md2pdf runs as root
  (`MD2PDF_NO_SANDBOX=1` to override).
- `md2pdf --doctor` shows where the extension helper is registered.
- `minimal` theme: no link underline in the table of contents.

## 1.1.0 — 2026-12-14

Themes and document features.

- **Themes**: `github`, `github-dark`, `academic`, `minimal`, `report`; `--theme`, `--list-themes`.
  User themes in `~/.config/md2pdf/themes/`, with defaults in a header comment and `extends:`.
- **Settings** in `~/.config/md2pdf/config` and in the front matter (`md2pdf:` block), below the command line.
- **Cover page / title block** from the front matter (title, subtitle, author, organization, date, abstract, logo).
- **Table of contents** with page numbers (two prints, page numbers from the PDF's destinations) and PDF bookmarks.
- **Math**: `$…$`, `$$…$$` and ```` ```math ```` with KaTeX, bundled at install time (`--katex`).
- **Code highlighting** in each theme's colors; **GitHub alerts**; figure captions; numbered sections.
- **Header and footer** text with `{title}`, `{author}`, `{date}`, `{page}`, `{pages}`.
- **Paper size, orientation, margins**: `--paper`, `--landscape`, `--margin`.
- **Several input files** in one PDF; relative image paths keep working.
- **`--watch`** (inotify, or polling) and `--open`; `-o`.
- **Shell completion** for bash, zsh and fish, installed by `install.sh` and `make install`.
- Labels and dates in French, German, Spanish and Italian.
- Fix: page geometry is now computed from the paper size. In 1.0 it came from Chrome's window,
  so diagrams were sized about 10% too large for the page.
- Chrome runs without background network access.
- Needs pandoc 3 and bash 4.3.

## 1.0.0 — 2026-12-12

First release as a standalone tool.

- Mermaid diagrams (bundled at install time; tested with mermaid 9.2.2, 11 and 12).
- Each diagram is scaled to fit on one page; landscape when that shows it clearly bigger.
- A section title and short intro move with their diagram to a landscape page.
- `--sign` / `--sign-text`: colophon in the bottom margin of page 1.
- Broken diagrams show as an error block with their source.
- `install.sh` installer/updater, `md2pdf --update`, `--doctor`, `--version`.
- Makefile and Arch PKGBUILD for packagers; smoke tests and CI.
- Fix: no blank page when `<!-- pagebreak -->` comes right before a landscape block.
