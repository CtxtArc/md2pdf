# Changelog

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
