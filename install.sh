#!/usr/bin/env bash
# md2pdf installer / updater — https://github.com/CtxtArc/md2pdf
#
#   curl -fsSL https://raw.githubusercontent.com/CtxtArc/md2pdf/main/install.sh | bash
#   ./install.sh                       # from a git checkout
#
# options:
#   --prefix DIR          install under DIR/bin and DIR/share/md2pdf
#                         (default: ~/.local, or /usr/local when run as root)
#   --ref REF             tag or branch to install when downloading (default: latest release, else main)
#   --mermaid VERSION     mermaid version to bundle: X.Y.Z, "latest" or "default" (pinned in MERMAID_VERSION)
#   --mermaid-file FILE   bundle this mermaid.min.js instead of downloading one
#   --no-mermaid          don't bundle mermaid (it is then loaded from the CDN at build time)
#   --uninstall           remove md2pdf from the prefix
set -euo pipefail

REPO="${MD2PDF_REPO:-CtxtArc/md2pdf}"
prefix=""; ref=""; mermaid="default"; mermaid_file=""; uninstall=0

die()  { echo "install.sh: $*" >&2; exit 1; }
info() { echo "• $*"; }

while (($#)); do
  case "$1" in
    --prefix)        prefix="${2:?}"; shift ;;
    --prefix=*)      prefix="${1#*=}" ;;
    --ref)           ref="${2:?}"; shift ;;
    --ref=*)         ref="${1#*=}" ;;
    --mermaid)       mermaid="${2:?}"; shift ;;
    --mermaid=*)     mermaid="${1#*=}" ;;
    --mermaid-file)  mermaid_file="${2:?}"; shift ;;
    --no-mermaid)    mermaid="none" ;;
    --uninstall)     uninstall=1 ;;
    -h|--help)       sed -n '2,17p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *)               die "unknown option $1 (see --help)" ;;
  esac
  shift
done

if [[ -z "$prefix" ]]; then
  if [[ $EUID -eq 0 ]]; then prefix=/usr/local; else prefix="$HOME/.local"; fi
fi
prefix="${prefix%/}"
bindir="$prefix/bin"; share="$prefix/share/md2pdf"

# ------------------------------------------------------------------ uninstall
if ((uninstall)); then
  [[ -f "$share/.installed-by" ]] || die "no md2pdf installed by install.sh in $prefix"
  rm -f "$bindir/md2pdf"
  rm -rf "$share"
  info "md2pdf removed from $prefix"
  exit 0
fi

need() { command -v "$1" >/dev/null || die "$1 is required"; }
fetch() { # fetch URL FILE
  if command -v curl >/dev/null; then curl -fsSL "$1" -o "$2"
  elif command -v wget >/dev/null; then wget -qO "$2" "$1"
  else die "curl or wget is required"; fi
}

tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT

# ------------------------------------------------------------------ sources
src=""
self="${BASH_SOURCE[0]:-}"
if [[ -z "$ref" && -n "$self" && -f "$self" ]]; then
  d="$(cd "$(dirname "$self")" && pwd)"
  [[ -f "$d/share/md2pdf/fit.js" && -f "$d/bin/md2pdf" ]] && src="$d"
fi
if [[ -z "$src" ]]; then
  need tar
  if [[ -z "$ref" ]]; then
    tag="$( (curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" 2>/dev/null || true) \
            | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -1)"
    ref="${tag:-main}"
  fi
  info "downloading $REPO@$ref"
  if [[ "$ref" == v[0-9]* ]]; then url="https://github.com/$REPO/archive/refs/tags/$ref.tar.gz"
  else url="https://github.com/$REPO/archive/$ref.tar.gz"; fi
  fetch "$url" "$tmp/src.tar.gz" || die "cannot download $url"
  mkdir "$tmp/src" && tar xzf "$tmp/src.tar.gz" -C "$tmp/src" --strip-components=1
  src="$tmp/src"
fi
version="$(cat "$src/VERSION")"

# ------------------------------------------------------------------ mermaid
case "$mermaid" in
  default|"") mermaid="$(cat "$src/MERMAID_VERSION")" ;;
esac
keep_old=0
if [[ -n "$mermaid_file" ]]; then
  [[ -f "$mermaid_file" ]] || die "$mermaid_file: no such file"
  cp "$mermaid_file" "$tmp/mermaid.min.js"
  mermaid="$(grep -oE '(name:"mermaid",version|=\{version):"[0-9]+\.[0-9]+\.[0-9]+"' "$tmp/mermaid.min.js" | head -1 | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' || true)"
  [[ -n "$mermaid" ]] || mermaid="custom"
elif [[ "$mermaid" != none ]]; then
  if [[ "$mermaid" == latest ]]; then
    mermaid="$( (curl -fsSL https://registry.npmjs.org/mermaid/latest 2>/dev/null || true) \
                | sed -n 's/.*"version":"\([^"]*\)".*/\1/p' | head -1)"
    [[ -n "$mermaid" ]] || die "cannot find the latest mermaid version"
  fi
  if [[ -f "$share/vendor/mermaid.min.js" && "$(cat "$share/vendor/mermaid.version" 2>/dev/null)" == "$mermaid" ]]; then
    keep_old=1
  else
    info "downloading mermaid $mermaid"
    fetch "https://cdn.jsdelivr.net/npm/mermaid@$mermaid/dist/mermaid.min.js" "$tmp/mermaid.min.js" \
      || fetch "https://unpkg.com/mermaid@$mermaid/dist/mermaid.min.js" "$tmp/mermaid.min.js" \
      || die "cannot download mermaid $mermaid (use --mermaid-file or --no-mermaid)"
    [[ "$(head -c 200 "$tmp/mermaid.min.js")" != *"<html"* ]] || die "mermaid download returned HTML"
  fi
fi

# ------------------------------------------------------------------ install
info "installing md2pdf $version into $prefix"
mkdir -p "$bindir" "$share/vendor"
if ((keep_old)); then cp "$share/vendor/mermaid.min.js" "$tmp/mermaid.min.js"; fi
find "$share" -mindepth 1 -maxdepth 1 ! -name vendor -exec rm -rf {} +
rm -f "$share/vendor/"*
for f in "$src/share/md2pdf/"*; do [[ -f "$f" ]] && install -m 644 "$f" "$share/"; done
install -m 644 "$src/VERSION" "$share/VERSION"
install -m 644 "$src/MERMAID_VERSION" "$share/MERMAID_VERSION"
if [[ "$mermaid" != none ]]; then
  install -m 644 "$tmp/mermaid.min.js" "$share/vendor/mermaid.min.js"
  echo "$mermaid" > "$share/vendor/mermaid.version"
fi
echo "install.sh $(date -u +%Y-%m-%dT%H:%MZ)" > "$share/.installed-by"
# the script finds its data in ../share/md2pdf relative to itself
install -m 755 "$src/bin/md2pdf" "$bindir/md2pdf"

info "md2pdf $version installed${mermaid:+ (mermaid ${mermaid/none/not bundled})}"

# ------------------------------------------------------------------ checks
command -v pandoc >/dev/null || echo "  ! pandoc not found — Arch: pacman -S pandoc-cli · Debian/Ubuntu: apt install pandoc"
command -v chromium >/dev/null || command -v google-chrome-stable >/dev/null || command -v google-chrome >/dev/null \
  || command -v chromium-browser >/dev/null || echo "  ! Chromium/Chrome not found — Arch: pacman -S chromium"
case ":$PATH:" in
  *":$bindir:"*) ;;
  *) echo "  ! $bindir is not in your PATH — add: export PATH=\"$bindir:\$PATH\"" ;;
esac
echo "  run 'md2pdf --doctor' to check, 'md2pdf --update' to update"
