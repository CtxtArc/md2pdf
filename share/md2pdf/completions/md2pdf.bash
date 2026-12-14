# bash completion for md2pdf
_md2pdf() {
  local cur prev opts
  cur="${COMP_WORDS[COMP_CWORD]}"; prev="${COMP_WORDS[COMP_CWORD-1]}"
  opts="--theme --list-themes --paper --landscape --portrait --margin --lang --toc --no-toc --toc-depth
        --cover --no-cover --number-sections --no-number-sections --chapters --header --footer --no-page-numbers
        --sign --no-sign --sign-text --no-outline --no-highlight --output --watch --open --config --no-config
        --doctor --update --check --version --help"
  case "$prev" in
    -t|--theme)   COMPREPLY=($(compgen -W "$(md2pdf --list-themes 2>/dev/null)" -- "$cur")); compopt -o filenames; return ;;
    --paper)      COMPREPLY=($(compgen -W "A3 A4 A5 B5 Letter Legal" -- "$cur")); return ;;
    --toc-depth)  COMPREPLY=($(compgen -W "1 2 3 4 5 6" -- "$cur")); return ;;
    --lang)       COMPREPLY=($(compgen -W "en fr de es it" -- "$cur")); return ;;
    -o|--output)  COMPREPLY=($(compgen -f -X '!*.pdf' -- "$cur") $(compgen -d -- "$cur")); compopt -o filenames; return ;;
    --config)     COMPREPLY=($(compgen -f -- "$cur")); compopt -o filenames; return ;;
    --margin|--header|--footer|--sign-text) return ;;
  esac
  if [[ "$cur" == -* ]]; then
    COMPREPLY=($(compgen -W "$opts" -- "$cur"))
  else
    COMPREPLY=($(compgen -f -X '!*.md' -- "$cur") $(compgen -f -X '!*.markdown' -- "$cur") $(compgen -d -- "$cur"))
    compopt -o filenames
  fi
}
complete -F _md2pdf md2pdf
