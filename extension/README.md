# md2pdf browser extension

Opens Markdown files in the browser the way md2pdf renders them, using the same themes, mermaid diagrams, KaTeX math, GitHub alerts and code highlighting. From there you can print with the browser, or export with the md2pdf command line for the exact CLI output.

- **Local files**: `file:///…/notes.md`
- **Raw Markdown URLs** served as text: `raw.githubusercontent.com`, gists, any `*.md` URL a server sends as `text/plain`
- **Toolbar**: theme, paper size, landscape, table of contents, numbered sections, cover page. These are remembered per document; **Reset** forgets them.
- **Print…**: the browser's print dialog (Save as PDF). Pick margins *Default* and turn off *Headers and footers*. The table of contents has no page numbers there.
- **Export PDF**: runs `md2pdf` on your computer through a small helper that md2pdf's `install.sh` registers. The PDF is exactly what the CLI makes: TOC page numbers, bookmarks, landscape pages. Local files are saved next to the `.md`, and web documents go to your Downloads folder, compiled with `--safe` (no raw HTML, no local files).

Settings work like the CLI's, lowest priority first:

1. theme defaults
2. the extension's options page
3. the document's `md2pdf:` front matter
4. the toolbar

## Install

Build it (needs `node`/`npm`):

```bash
make extension          # → extension/dist/chromium/ and extension/dist/firefox/ (+ zips)
```

The zips are also attached to each [GitHub release](https://github.com/CtxtArc/md2pdf/releases).

**Chromium, Chrome, Brave, Vivaldi, Edge**:

1. Open `chrome://extensions`, turn on *Developer mode*, then *Load unpacked* and pick `extension/dist/chromium`.
2. In md2pdf's *Details*, turn on **Allow access to file URLs** to open local files.

The extension has a fixed ID (`macjhbgcgocnlkhpepmmnhgnolfoigia`), which the helper registration relies on.

**Firefox** (140+):

- To try it, open `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on…* and pick `extension/dist/firefox/manifest.json`. It's removed when Firefox restarts.
- To keep it, sign the zip on [addons.mozilla.org](https://addons.mozilla.org/developers/) as an unlisted add-on (`npx web-ext sign`, with your AMO API keys), then install the signed `.xpi`.
- Open the extension's options and click **Allow** so it can open web pages. Firefox asks for that separately.
- If Firefox offers to download local `.md` files instead of opening them, add `text/plain md markdown` to `~/.mime.types` and restart Firefox.

**The Export button** needs md2pdf 1.2+ installed with `install.sh`, and `python3`. `install.sh` registers the helper for every browser profile it finds (`~/.config/google-chrome`, `~/.config/chromium`, Brave, Vivaldi, Edge, `~/.mozilla`, `~/.librewolf`). Install md2pdf after installing a new browser, or re-run `install.sh` if you add one later. `md2pdf --doctor` shows where the helper is registered.

## How it works

- `viewer.js` (content script) reads the plain-text page and parses it with markdown-it. It produces the same HTML as pandoc (`span.math`, `pre.mermaid`, `div.sourceCode`, `#TOC`…), sanitizes it with DOMPurify, and swaps the page for it.
- `page.js`, `base.css` and the themes are copied from `share/md2pdf/` at build time, so the extension and the CLI share one implementation of alerts, math, diagrams, layout markers and fit-to-page.
- `background.js` relays **Export** to the native messaging host `io.github.ctxtarc.md2pdf` (`share/md2pdf/native-host/md2pdf-host`), which validates the request and runs `md2pdf`.

Test: `python3 tests/extension.py` (needs `pip install playwright` and `python -m playwright install chromium`).
