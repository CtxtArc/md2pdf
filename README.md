# md2pdf

**GitHub-looking PDFs from Markdown**: pandoc + headless Chromium, with mermaid diagrams, automatic landscape pages for wide content and a few page-layout markers that stay invisible on GitHub.

![Two pages compiled from examples/demo.md](docs/preview.png)

```bash
md2pdf README.md               # → README.pdf
md2pdf --sign report.md out.pdf
```

## Features

- **GitHub look**: light GitHub theme, A4, page numbers, print-friendly code blocks and tables.
- **Mermaid**: ```` ```mermaid ```` blocks are rendered as vector diagrams. mermaid is bundled at install time, so compiling works offline.
- **Fit to page**: each diagram is scaled to fit on one page; diagrams, tables and images too wide for portrait go on a landscape page by themselves.
- **Layout markers**: HTML comments, invisible on GitHub:

  | Marker | Effect |
  |---|---|
  | `<!-- pagebreak -->` | start a new page |
  | `<!-- keep -->` … `<!-- /keep -->` | keep the content on one page |
  | `<!-- landscape -->` … `<!-- /landscape -->` | put the content on landscape pages |

- **Signature**: `--sign` writes a colophon line in the bottom margin of page 1 (it can't overlap the text). The default text names the mermaid version actually used; `--sign-text` sets your own.
- **Broken diagrams** show up as a red block with their source, not as a crash.

## Install

Dependencies: `bash`, `pandoc` (≥ 2.x) and Chromium or Google Chrome. `curl` or `wget` for the installer.

```bash
# Arch
sudo pacman -S pandoc-cli chromium
# Debian / Ubuntu
sudo apt install pandoc chromium
```

Then:

```bash
curl -fsSL https://raw.githubusercontent.com/CtxtArc/md2pdf/main/install.sh | bash
```

This installs `md2pdf` into `~/.local/bin` (or `/usr/local` as root) and its data into `~/.local/share/md2pdf`. Make sure `~/.local/bin` is in your `PATH`; the installer tells you if it isn't.

From a clone:

```bash
git clone https://github.com/CtxtArc/md2pdf && cd md2pdf
./install.sh                       # same options as below
```

| Installer option | |
|---|---|
| `--prefix DIR` | install under `DIR/bin` and `DIR/share/md2pdf` |
| `--ref REF` | tag or branch to install (default: latest release, else `main`) |
| `--mermaid VERSION` | mermaid to bundle: `X.Y.Z`, `latest` or `default` (the version pinned in [`MERMAID_VERSION`](MERMAID_VERSION)) |
| `--mermaid-file FILE` | bundle a `mermaid.min.js` you already have (offline installs) |
| `--no-mermaid` | don't bundle mermaid; it is then loaded from the CDN when a document needs it |
| `--uninstall` | remove md2pdf from the prefix |

### Arch Linux package

A PKGBUILD is in [`packaging/arch`](packaging/arch):

```bash
cd packaging/arch && updpkgsums && makepkg -si
```

### Update

```bash
md2pdf --update --check    # is there a newer version?
md2pdf --update            # install it (keeps your mermaid version)
```

`--update` only manages installs made by `install.sh`. For a package-manager install, update through the package manager; for a git checkout, use `git pull`.

## Usage

```
md2pdf [options] FILE.md [OUT.pdf]

  --chapters           start every "## " section on a new page
  --sign               add the colophon line at the bottom of page 1, signed CtxtArc
  --sign-text "TEXT"   same, with your own text (implies --sign)
  --doctor             check dependencies and installation
  --update [--check]   update md2pdf
  -V, --version        print the version
```

Relative image paths are resolved from the Markdown file's folder.

| Environment | |
|---|---|
| `MD2PDF_CHROME` | Chromium/Chrome binary to use |
| `MD2PDF_KEEP_HTML=1` | keep the intermediate `.print.html` next to the input, to debug the layout in a browser |

### Mermaid versions

The pinned default is **mermaid 9.2.2**, the lightest bundle (1 MB). The renderer has been tested with 9.2.2, 11.x and 12.x:

```bash
./install.sh --mermaid latest      # md2pdf --update then keeps that version
```

Newer mermaid versions understand more syntax (for example, mermaid 9 doesn't accept `→` in flowchart labels) and produce bigger PDFs.

## How it works

1. **pandoc** turns the GitHub-flavoured Markdown into one standalone HTML page, using [`template.html`](share/md2pdf/template.html) and the print CSS [`github-print.css`](share/md2pdf/github-print.css), with mermaid inlined when the document uses it.
2. **[`fit.js`](share/md2pdf/fit.js)** runs in the page: it renders the mermaid blocks, applies the layout markers, then scales or moves to landscape anything that doesn't fit.
3. **Headless Chromium** prints the page to PDF. Page numbers and the signature are CSS `@page` margin boxes.

## Development

```bash
make mermaid      # bundle mermaid in the checkout (gitignored), so bin/md2pdf runs from the repo
make test         # smoke tests (needs pdftotext/pdfinfo from poppler)
make lint         # shellcheck
make demo         # examples/demo.pdf
```

The repository uses the same layout as an install (`bin/`, `share/md2pdf/`), so `bin/md2pdf` runs from a clone without installing.

To release: bump [`VERSION`](VERSION) and `pkgver` in the PKGBUILD, add a [`CHANGELOG.md`](CHANGELOG.md) entry, then `git tag vX.Y.Z && git push --tags`. The release workflow publishes the GitHub release that `md2pdf --update` looks for.

## License

[MIT](LICENSE) © CtxtArc. mermaid is MIT-licensed and downloaded at install time; it isn't stored in this repository.
