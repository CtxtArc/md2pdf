# Changelog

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
