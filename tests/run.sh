#!/usr/bin/env bash
# Smoke tests: compile the fixtures and check the PDFs (needs pandoc, Chromium, pdftotext/pdfinfo from poppler).
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
md2pdf="${MD2PDF:-$root/bin/md2pdf}"
out="$root/tests/out"; mkdir -p "$out"
fail=0
ok()  { echo "  ok   $*"; }
bad() { echo "  FAIL $*"; fail=1; }

pages() { pdfinfo "$1" | sed -n 's/^Pages: *//p'; }
text()  { pdftotext -layout "$@" - 2>/dev/null; }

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

((fail)) && { echo "FAILED"; exit 1; } || echo "all tests passed"
