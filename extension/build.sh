#!/usr/bin/env bash
# Builds the md2pdf browser extension: dist/chromium/ and dist/firefox/ (load them unpacked), plus zips.
# The page CSS, themes and page.js come from ../share/md2pdf, so the extension renders like the CLI.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
command -v node >/dev/null || { echo "build.sh: node and npm are needed" >&2; exit 1; }
[[ -d node_modules ]] || npm ci --ignore-scripts --no-audit --no-fund
version="$(cat ../VERSION)"
nm=node_modules
for browser in chromium firefox; do
  out="dist/$browser"
  rm -rf "$out"; mkdir -p "$out/vendor/fonts" "$out/themes" "$out/icons"
  cp src/*.js src/*.css src/*.html "$out/"
  cp src/icons/*.png "$out/icons/"
  cp ../share/md2pdf/base.css ../share/md2pdf/page.js "$out/"
  cp -R ../share/md2pdf/themes/. "$out/themes/"
  cp "$nm/markdown-it/dist/browser/markdown-it.umd.min.js" "$out/vendor/markdown-it.min.js"
  cp "$nm/markdown-it-footnote/dist/markdown-it-footnote.min.js" "$out/vendor/"
  cp "$nm/js-yaml/dist/browser/js-yaml.umd.min.js" "$out/vendor/js-yaml.min.js"
  cp "$nm/dompurify/dist/purify.min.js" "$out/vendor/"
  cp "$nm/@highlightjs/cdn-assets/highlight.min.js" "$out/vendor/"
  cp "$nm/katex/dist/katex.min.js" "$nm/katex/dist/katex.min.css" "$out/vendor/"
  cp "$nm/katex/dist/fonts/"*.woff2 "$out/vendor/fonts/"
  cp "$nm/mermaid/dist/mermaid.min.js" "$out/vendor/"
  # manifest: common keys + this browser's block, version from ../VERSION
  node -e '
    const [browser, version] = process.argv.slice(1);
    const m = JSON.parse(require("fs").readFileSync("src/manifest.json", "utf8"));
    const extra = m[browser]; delete m.chromium; delete m.firefox;
    Object.assign(m, extra, { version });
    if (browser === "firefox") delete m.host_permissions;   // Firefox: optional, asked from the options page
    process.stdout.write(JSON.stringify(m, null, 2) + "\n");
  ' "$browser" "$version" > "$out/manifest.json"
  rm -f "dist/md2pdf-$browser-$version.zip"
  (cd "$out" && zip -qr -X "../md2pdf-$browser-$version.zip" .)
  echo "→ extension/$out  (extension/dist/md2pdf-$browser-$version.zip)"
done
