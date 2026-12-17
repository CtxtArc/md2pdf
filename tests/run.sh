#!/usr/bin/env bash
# Smoke tests: compile the fixtures and check the PDFs (needs pandoc, Chromium, pdftotext/pdfinfo from poppler).
# Runs with an empty config directory, so your own ~/.config/md2pdf doesn't change the results.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
md2pdf="${MD2PDF:-$root/bin/md2pdf}"
out="$root/tests/out"; mkdir -p "$out"
export XDG_CONFIG_HOME="$out/config"; rm -rf "$XDG_CONFIG_HOME"; mkdir -p "$XDG_CONFIG_HOME"
fail=0
ok()  { echo "  ok   $*"; }
bad() { echo "  FAIL $*"; fail=1; }

pages() { pdfinfo "$1" | sed -n 's/^Pages: *//p'; }
text()  { pdftotext -layout "$@" - 2>/dev/null; }
page_of() { # PDF HEADING -> last page with HEADING alone on a line (optionally numbered): the heading, not its TOC entry
  local n i last=""; n="$(pages "$1")"
  for ((i = 1; i <= n; i++)); do
    pdftotext -layout -f "$i" -l "$i" "$1" - 2>/dev/null | grep -qE "^ *([0-9.]+ +)?$2 *$" && last="$i"
  done
  echo "$last"
}
toc_number() { # PDF ENTRY -> page number printed after ENTRY in the table of contents
  text -f 1 -l 3 "$1" | grep -E "^ *$2 *[ .]+ *[0-9]+ *$" | head -1 | grep -oE '[0-9]+ *$' | tr -d ' '
}
no_blank_pages() { # PDF -> fails if a page has almost no text (only a header/footer)
  local n i c; n="$(pages "$1")"
  for ((i = 1; i <= n; i++)); do
    c="$(pdftotext -f "$i" -l "$i" "$1" - 2>/dev/null | tr -d '[:space:]' | wc -c)"
    ((c < 25)) && return 1
  done
  return 0
}

echo "md2pdf: $("$md2pdf" --version)"

echo "demo.md --sign"
"$md2pdf" --sign "$root/examples/demo.md" "$out/demo.pdf" >/dev/null
[[ -s "$out/demo.pdf" ]] && ok "PDF written ($(pages "$out/demo.pdf") pages)" || bad "no PDF"
t="$(text "$out/demo.pdf")"
grep -q "sequenceDiagram\|flowchart LR\|dateFormat" <<<"$t" && bad "mermaid source left as code" || ok "mermaid rendered"
grep -q "Authoritative server" <<<"$t" && ok "sequence diagram labels present" || bad "sequence diagram labels missing"
grep -q "CtxtArc" <<<"$(text -f 1 -l 1 "$out/demo.pdf")" && ok "signature on page 1" || bad "signature missing on page 1"
grep -q "CtxtArc" <<<"$(text -f 2 -l 2 "$out/demo.pdf")" && bad "signature on page 2" || ok "signature only on page 1"
n="$(pages "$out/demo.pdf")"; blank=0
for ((i = 1; i <= n; i++)); do
  [[ -z "$(text -f "$i" -l "$i" "$out/demo.pdf" | grep -v "^ *$i */ *$n *$" | tr -d '[:space:]')" ]] && blank=1
done
((blank)) && bad "blank page in the PDF" || ok "no blank page"
pdfinfo -f 1 -l 99 "$out/demo.pdf" | grep -q "841.92 x 594.96" && ok "landscape page for the wide diagram" || bad "no landscape page"

echo "plain.md (no mermaid, custom signature)"
printf '# Plain\n\nJust text, déjà vu, ñ.\n' > "$out/plain.md"
"$md2pdf" --sign-text 'Généré — “test” \ ok' "$out/plain.md" >/dev/null
[[ "$(pages "$out/plain.pdf")" == 1 ]] && ok "1 page" || bad "expected 1 page"
grep -q 'Généré — “test” \\ ok' <<<"$(text "$out/plain.pdf")" && ok "non-ASCII signature" || bad "signature text mangled"
grep -q "mermaid" <<<"$(text "$out/plain.pdf")" && bad "mermaid named without diagrams" || ok "no mermaid mention"

echo "broken.md (invalid mermaid)"
printf '# Broken\n\n```mermaid\nsequenceDiagram\n    A->>: oops\n```\n\nAfter.\n' > "$out/broken.md"
"$md2pdf" "$out/broken.md" >/dev/null 2>&1 || true
[[ "$(pages "$out/broken.pdf")" == 1 ]] && ok "still 1 page" || bad "error rendering spilled over pages"
grep -q "syntax error in this diagram" <<<"$(text "$out/broken.pdf")" && ok "error shown with source" || bad "no error block"

echo "showcase.md in every theme"
for theme in $("$md2pdf" --list-themes); do
  f="$out/showcase-$theme.pdf"
  "$md2pdf" -t "$theme" "$root/examples/showcase.md" -o "$f" >/dev/null 2>&1 || { bad "$theme: build failed"; continue; }
  t="$(text "$f")"
  no_blank_pages "$f" && ok "$theme: $(pages "$f") pages, none blank" || bad "$theme: blank page"
  grep -q '\\int\|\\frac\|\\begin' <<<"$t" && bad "$theme: raw TeX left" || ok "$theme: math rendered"
  grep -q '\[!NOTE\]' <<<"$t" && bad "$theme: alert marker left" || ok "$theme: alerts converted"
  real="$(page_of "$f" Diagrams)"
  toc="$(toc_number "$f" '([0-9]+ +)?Diagrams')"
  [[ -n "$toc" && "$toc" == "$real" ]] && ok "$theme: TOC says Diagrams p.$toc, it is there" || bad "$theme: TOC page $toc, heading on page $real"
done
f="$out/showcase-report.pdf"
grep -q "md2pdf feature showcase" <<<"$(text -f 1 -l 1 "$f")" && ok "report: cover page" || bad "report: no cover"
grep -q "Contents" <<<"$(text -f 2 -l 2 "$f")" && ok "report: contents on page 2" || bad "report: contents not on page 2"

echo "project: two files, config file, user theme, French"
p="$out/proj"; rm -rf "$p"; mkdir -p "$p/a/img" "$p/b" "$XDG_CONFIG_HOME/md2pdf/themes"
cp "$root/examples/img/damped-wave.png" "$p/a/img/"; cp "$root/examples/img/damped-wave.png" "$p/b/w.png"
printf -- '---\ntitle: Rapport français\nauthor: Jane Doe\ndate: today\nlang: fr\nmd2pdf:\n  toc: true\n---\n\n# Présentation générale\n\n> [!NOTE]\n> Texte.\n\n![Une onde](img/damped-wave.png)\n' > "$p/a/one.md"
printf '# Deuxième chapitre\n\n![Autre](w.png)\n' > "$p/b/two.md"
printf 'theme = mine\npaper = A5\nheader = {title} | | {date}\nfooter = {author} | {page} / {pages} |\nnope = 1\n' > "$XDG_CONFIG_HOME/md2pdf/config"
printf '/* md2pdf-theme\n   description: test theme\n   extends: report\n   cover: no\n*/\n:root { --navy: #5b1240; }\n' > "$XDG_CONFIG_HOME/md2pdf/themes/mine.css"
"$md2pdf" --list-themes | grep -qx mine && ok "user theme listed" || bad "user theme not listed"
warn="$("$md2pdf" "$p/a/one.md" "$p/b/two.md" -o "$p/out.pdf" 2>&1 >/dev/null)"
grep -q "unknown setting 'nope'" <<<"$warn" && ok "unknown config key reported" || bad "no warning for unknown config key"
f="$p/out.pdf"; t="$(text "$f")"
pdfinfo "$f" | grep -q "A5" && ok "paper from config: A5" || bad "paper not A5"
grep -q "Table des matières" <<<"$t" && ok "French TOC title" || bad "French TOC title missing"
grep -q "Remarque" <<<"$t" && ok "French alert title" || bad "French alert title missing"
grep -qE "[0-9]+ (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre) 20[0-9]{2}" <<<"$t" && ok "date in French" || bad "date not in French"
grep -q "Jane Doe" <<<"$(text -f 2 -l 2 "$f")" && ok "footer from config" || bad "footer missing"
[[ "$(toc_number "$f" '([0-9]+ +)?Deuxième chapitre')" == "$(page_of "$f" 'Deuxième chapitre')" ]] \
  && ok "TOC page number of an accented heading" || bad "wrong TOC page for accented heading"
no_blank_pages "$f" && ok "no blank page between the files" || bad "blank page between the files"
[[ "$(pdfimages -list "$f" 2>/dev/null | tail -n +3 | wc -l)" -ge 2 ]] && ok "images of both folders found" || bad "missing images"
"$md2pdf" --no-config --no-toc "$p/a/one.md" -o "$p/plain.pdf" >/dev/null 2>&1
pdfinfo "$p/plain.pdf" | grep -q "A4" && ok "--no-config: back to A4" || bad "--no-config ignored"
grep -q "Table des matières" <<<"$(text "$p/plain.pdf")" && bad "--no-toc didn't beat the front matter" || ok "command line beats front matter"
"$md2pdf" --no-config --paper Letter --landscape --margin 10mm "$out/plain.md" -o "$p/letter.pdf" >/dev/null 2>&1
pdfinfo "$p/letter.pdf" | grep -q "792 x 612" && ok "Letter landscape" || bad "Letter landscape: $(pdfinfo "$p/letter.pdf" | grep 'Page size')"
rm -rf "$XDG_CONFIG_HOME/md2pdf"

echo "--safe: a hostile document"
h="$out/hostile"; mkdir -p "$h"; echo "LOCAL-SECRET-123" > "$h/secret.txt"
cat > "$h/evil.md" <<'MD'
# Hostile

<script>document.body.insertAdjacentHTML('beforeend', '<p>SCRIPT-RAN</p>')</script>

<img src="x" onerror="document.body.insertAdjacentHTML('beforeend', '<p>HANDLER-RAN</p>')">

<iframe src="secret.txt"></iframe>

![file](secret.txt)

<!-- pagebreak -->

After the marker.
MD
"$md2pdf" --no-config "$h/evil.md" -o "$h/unsafe.pdf" >/dev/null 2>&1
grep -q "SCRIPT-RAN" <<<"$(text "$h/unsafe.pdf")" && ok "without --safe the script runs (expected)" || bad "unsafe build: script didn't run"
"$md2pdf" --no-config --safe "$h/evil.md" -o "$h/safe.pdf" >/dev/null 2>&1
t="$(text "$h/safe.pdf")"
grep -qE "SCRIPT-RAN|HANDLER-RAN" <<<"$t" && bad "--safe: script or handler ran" || ok "--safe: no script, no handler"
grep -q "LOCAL-SECRET-123" <<<"$t" && bad "--safe: local file embedded" || ok "--safe: no local file"
[[ "$(pages "$h/safe.pdf")" == 2 ]] && grep -q "After the marker" <<<"$(text -f 2 -l 2 "$h/safe.pdf")" \
  && ok "--safe keeps the layout markers" || bad "--safe dropped the pagebreak marker"

echo "browser extension helper (native messaging host)"
if command -v python3 >/dev/null; then
  hostbin="$root/share/md2pdf/native-host/md2pdf-host"
  [[ "$md2pdf" != "$root/bin/md2pdf" ]] && hostbin="$(dirname "$(dirname "$md2pdf")")/share/md2pdf/native-host/md2pdf-host"
  res="$(HOME="$h" python3 - "$hostbin" "$h" <<'PY'
import json, struct, subprocess, sys
host, d = sys.argv[1], sys.argv[2]
msgs = [{"cmd": "ping"},
        {"cmd": "export", "source": "file", "path": d + "/evil.md", "options": {"theme": "minimal", "toc": True}},
        {"cmd": "export", "source": "text", "text": open(d + "/evil.md").read(), "name": "web.md", "url": "https://example.org/web.md", "options": {}},
        {"cmd": "export", "source": "file", "path": "/etc/passwd", "options": {}},
        {"cmd": "export", "source": "file", "path": d + "/evil.md", "options": {"theme": "../x"}}]
data = b"".join(struct.pack("=I", len(b := json.dumps(m).encode())) + b for m in msgs)
out = subprocess.run([host], input=data, capture_output=True, timeout=300).stdout
while out:
    n = struct.unpack("=I", out[:4])[0]; r = json.loads(out[4:4 + n]); out = out[4 + n:]
    print("ok" if r.get("ok") else "err", r.get("path", r.get("error", "")))
PY
)"
  mapfile -t r <<<"$res"
  [[ "${r[0]}" == "ok "* ]] && ok "ping" || bad "ping: ${r[0]}"
  [[ "${r[1]}" == "ok $h/evil.pdf" && -s "$h/evil.pdf" ]] && ok "export a local file next to it" || bad "local export: ${r[1]}"
  [[ "${r[2]}" == "ok "*web.pdf ]] && ! grep -q SCRIPT-RAN <<<"$(text "${r[2]#ok }")" && ok "export a web document in safe mode" || bad "web export: ${r[2]}"
  [[ "${r[3]}" == "err "* && "${r[4]}" == "err "* ]] && ok "refuses non-Markdown files and bad options" || bad "validation: ${r[3]} / ${r[4]}"
else
  echo "  skip (no python3)"
fi

((fail)) && { echo "FAILED"; exit 1; } || echo "all tests passed"
