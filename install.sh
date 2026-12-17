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
#   --katex VERSION       KaTeX version to bundle: X.Y.Z, "latest" or "default" (pinned in KATEX_VERSION)
#   --katex-file FILE     bundle this KaTeX package (katex-X.Y.Z.tgz from npm) instead of downloading one
#   --no-katex            don't bundle KaTeX (it is then loaded from the CDN at build time)
#   --no-completions      don't install the bash/zsh/fish completions
#   --no-browser-helper   don't register the helper used by the md2pdf browser extension (needs python3)
#   --uninstall           remove md2pdf from the prefix
set -euo pipefail

REPO="${MD2PDF_REPO:-CtxtArc/md2pdf}"
prefix=""; ref=""; mermaid="default"; mermaid_file=""; katex="default"; katex_file=""; completions=1; helper=1; uninstall=0

die()  { echo "install.sh: $*" >&2; exit 1; }
info() { echo "• $*"; }

while (($#)); do
  case "$1" in
    --prefix)          prefix="${2:?}"; shift ;;
    --prefix=*)        prefix="${1#*=}" ;;
    --ref)             ref="${2:?}"; shift ;;
    --ref=*)           ref="${1#*=}" ;;
    --mermaid)         mermaid="${2:?}"; shift ;;
    --mermaid=*)       mermaid="${1#*=}" ;;
    --mermaid-file)    mermaid_file="${2:?}"; shift ;;
    --no-mermaid)      mermaid="none" ;;
    --katex)           katex="${2:?}"; shift ;;
    --katex=*)         katex="${1#*=}" ;;
    --katex-file)      katex_file="${2:?}"; shift ;;
    --no-katex)        katex="none" ;;
    --no-completions)  completions=0 ;;
    --no-browser-helper) helper=0 ;;
    --uninstall)       uninstall=1 ;;
    -h|--help)         sed -n '2,22p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *)                 die "unknown option $1 (see --help)" ;;
  esac
  shift
done

if [[ -z "$prefix" ]]; then
  if [[ $EUID -eq 0 ]]; then prefix=/usr/local; else prefix="$HOME/.local"; fi
fi
prefix="${prefix%/}"
bindir="$prefix/bin"; share="$prefix/share/md2pdf"
comp_bash="$prefix/share/bash-completion/completions/md2pdf"
comp_zsh="$prefix/share/zsh/site-functions/_md2pdf"
comp_fish="$prefix/share/fish/vendor_completions.d/md2pdf.fish"

# where browsers look for native messaging hosts (the md2pdf extension's "Export PDF" button)
HOST_NAME=io.github.ctxtarc.md2pdf
host_dirs() {  # "kind dir" per line: system-wide for a system install, else the user's installed browsers
  if [[ "$prefix" != "$HOME"/* ]]; then
    echo "chrome /etc/opt/chrome/native-messaging-hosts"
    echo "chrome /etc/chromium/native-messaging-hosts"
    echo "firefox /usr/lib/mozilla/native-messaging-hosts"
    return
  fi
  local c="${XDG_CONFIG_HOME:-$HOME/.config}" d
  for d in google-chrome google-chrome-beta google-chrome-unstable chromium BraveSoftware/Brave-Browser vivaldi microsoft-edge; do
    [[ -d "$c/$d" ]] && echo "chrome $c/$d/NativeMessagingHosts"
  done
  [[ -d "$HOME/.mozilla" ]] && echo "firefox $HOME/.mozilla/native-messaging-hosts"
  [[ -d "$HOME/.librewolf" ]] && echo "firefox $HOME/.librewolf/native-messaging-hosts"
  return 0
}

# ------------------------------------------------------------------ uninstall
if ((uninstall)); then
  [[ -f "$share/.installed-by" ]] || die "no md2pdf installed by install.sh in $prefix"
  rm -f "$bindir/md2pdf" "$comp_bash" "$comp_zsh" "$comp_fish"
  while read -r _ d; do
    grep -qsF "$share/native-host/md2pdf-host" "$d/$HOST_NAME.json" && rm -f "$d/$HOST_NAME.json"
  done < <(host_dirs)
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
fetch_text() { # fetch URL -> stdout, empty on failure
  if command -v curl >/dev/null; then curl -fsSL "$1" 2>/dev/null || true
  elif command -v wget >/dev/null; then wget -qO- "$1" 2>/dev/null || true; fi
}
npm_latest() { fetch_text "https://registry.npmjs.org/$1/latest" | sed -n 's/.*"version":"\([^"]*\)".*/\1/p' | head -1; }

tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT

# ------------------------------------------------------------------ sources
src=""
self="${BASH_SOURCE[0]:-}"
if [[ -z "$ref" && -n "$self" && -f "$self" ]]; then
  d="$(cd "$(dirname "$self")" && pwd)"
  [[ -f "$d/share/md2pdf/page.js" && -f "$d/bin/md2pdf" ]] && src="$d"
fi
if [[ -z "$src" ]]; then
  need tar
  if [[ -z "$ref" ]]; then
    tag="$(fetch_text "https://api.github.com/repos/$REPO/releases/latest" | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -1)"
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

# ------------------------------------------------------------------ mermaid (one .js file)
[[ "$mermaid" == default ]] && mermaid="$(cat "$src/MERMAID_VERSION")"
keep_mermaid=0
if [[ -n "$mermaid_file" ]]; then
  [[ -f "$mermaid_file" ]] || die "$mermaid_file: no such file"
  cp "$mermaid_file" "$tmp/mermaid.min.js"
  mermaid="$(grep -oE '(name:"mermaid",version|=\{version):"[0-9]+\.[0-9]+\.[0-9]+"' "$tmp/mermaid.min.js" | head -1 | grep -oE '[0-9]+\.[0-9]+\.[0-9]+' || true)"
  [[ -n "$mermaid" ]] || mermaid="custom"
elif [[ "$mermaid" != none ]]; then
  if [[ "$mermaid" == latest ]]; then mermaid="$(npm_latest mermaid)"; [[ -n "$mermaid" ]] || die "cannot find the latest mermaid version"; fi
  if [[ -f "$share/vendor/mermaid.min.js" && "$(cat "$share/vendor/mermaid.version" 2>/dev/null)" == "$mermaid" ]]; then
    keep_mermaid=1
  else
    info "downloading mermaid $mermaid"
    fetch "https://cdn.jsdelivr.net/npm/mermaid@$mermaid/dist/mermaid.min.js" "$tmp/mermaid.min.js" \
      || fetch "https://unpkg.com/mermaid@$mermaid/dist/mermaid.min.js" "$tmp/mermaid.min.js" \
      || die "cannot download mermaid $mermaid (use --mermaid-file or --no-mermaid)"
    [[ "$(head -c 200 "$tmp/mermaid.min.js")" != *"<html"* ]] || die "mermaid download returned HTML"
  fi
fi

# ------------------------------------------------------------------ KaTeX (js, css and fonts, from the npm package)
[[ "$katex" == default ]] && katex="$(cat "$src/KATEX_VERSION")"
keep_katex=0
if [[ -n "$katex_file" || "$katex" != none ]]; then
  if [[ -z "$katex_file" && "$katex" == latest ]]; then katex="$(npm_latest katex)"; [[ -n "$katex" ]] || die "cannot find the latest KaTeX version"; fi
  if [[ -z "$katex_file" && -f "$share/vendor/katex/katex.min.js" && "$(cat "$share/vendor/katex/version" 2>/dev/null)" == "$katex" ]]; then
    keep_katex=1
  else
    need tar
    if [[ -n "$katex_file" ]]; then
      [[ -f "$katex_file" ]] || die "$katex_file: no such file"
      cp "$katex_file" "$tmp/katex.tgz"
    else
      info "downloading KaTeX $katex"
      fetch "https://registry.npmjs.org/katex/-/katex-$katex.tgz" "$tmp/katex.tgz" \
        || die "cannot download KaTeX $katex (use --katex-file or --no-katex)"
    fi
    mkdir -p "$tmp/katex" && tar xzf "$tmp/katex.tgz" -C "$tmp/katex" || die "not a KaTeX package"
    [[ -f "$tmp/katex/package/dist/katex.min.js" ]] || die "not a KaTeX package (no dist/katex.min.js)"
    katex="$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$tmp/katex/package/package.json" | head -1)"
  fi
fi

# ------------------------------------------------------------------ install
info "installing md2pdf $version into $prefix"
mkdir -p "$bindir" "$share"
# keep the bundled libraries when their version doesn't change, replace everything else
((keep_mermaid)) && cp "$share/vendor/mermaid.min.js" "$tmp/mermaid.min.js"
((keep_katex)) && cp -R "$share/vendor/katex" "$tmp/katex-keep"
rm -rf "${share:?}"/* "$share/.installed-by"
cp -R "$src/share/md2pdf/." "$share/"
rm -rf "$share/vendor"; mkdir -p "$share/vendor"
for f in VERSION MERMAID_VERSION KATEX_VERSION; do install -m 644 "$src/$f" "$share/$f"; done
if [[ "$mermaid" != none ]]; then
  install -m 644 "$tmp/mermaid.min.js" "$share/vendor/mermaid.min.js"
  echo "$mermaid" > "$share/vendor/mermaid.version"
fi
if ((keep_katex)); then
  cp -R "$tmp/katex-keep" "$share/vendor/katex"
elif [[ -d "$tmp/katex/package/dist" ]]; then
  mkdir -p "$share/vendor/katex/fonts"
  install -m 644 "$tmp/katex/package/dist/katex.min.js" "$tmp/katex/package/dist/katex.min.css" "$share/vendor/katex/"
  install -m 644 "$tmp/katex/package/dist/fonts/"*.woff2 "$share/vendor/katex/fonts/"
  echo "$katex" > "$share/vendor/katex/version"
fi
find "$share" -type d -exec chmod 755 {} + ; find "$share" -type f -exec chmod 644 {} +
echo "install.sh $(date -u +%Y-%m-%dT%H:%MZ)" > "$share/.installed-by"
# the script finds its data in ../share/md2pdf relative to itself
install -m 755 "$src/bin/md2pdf" "$bindir/md2pdf"
if ((completions)); then
  install -Dm644 "$src/share/md2pdf/completions/md2pdf.bash" "$comp_bash"
  install -Dm644 "$src/share/md2pdf/completions/_md2pdf" "$comp_zsh"
  install -Dm644 "$src/share/md2pdf/completions/md2pdf.fish" "$comp_fish"
fi

if ((helper)); then
  if command -v python3 >/dev/null; then
    hostbin="$share/native-host/md2pdf-host"
    chmod 755 "$hostbin" "$share/native-host/host-manifest"
    registered=0
    while read -r kind d; do
      mkdir -p "$d" 2>/dev/null || continue
      bash "$share/native-host/host-manifest" "$kind" "$hostbin" "$share/native-host/allowed-extensions" \
        > "$d/$HOST_NAME.json" && registered=$((registered + 1))
    done < <(host_dirs)
    ((registered)) && info "browser extension helper registered for $registered browser profile location(s)"
  else
    echo "  · python3 not found: the browser extension's Export button won't work (the viewer does)"
  fi
fi

libs="mermaid ${mermaid/none/not bundled}, KaTeX ${katex/none/not bundled}"
info "md2pdf $version installed ($libs)"

# ------------------------------------------------------------------ checks
command -v pandoc >/dev/null || echo "  ! pandoc not found — Arch: pacman -S pandoc-cli · Debian/Ubuntu: apt install pandoc"
command -v chromium >/dev/null || command -v google-chrome-stable >/dev/null || command -v google-chrome >/dev/null \
  || command -v chromium-browser >/dev/null || echo "  ! Chromium/Chrome not found — Arch: pacman -S chromium"
command -v pdfinfo >/dev/null || echo "  · optional: poppler (pdfinfo) for page numbers in tables of contents"
case ":$PATH:" in
  *":$bindir:"*) ;;
  *) echo "  ! $bindir is not in your PATH — add: export PATH=\"$bindir:\$PATH\"" ;;
esac
if ((completions)) && [[ "$prefix" == "$HOME"* ]] && [[ "${SHELL:-}" == */zsh ]]; then
  echo "  · zsh completion: add  fpath=($prefix/share/zsh/site-functions \$fpath)  before compinit in ~/.zshrc"
fi
echo "  run 'md2pdf --doctor' to check, 'md2pdf --update' to update"
