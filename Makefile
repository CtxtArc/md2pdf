# md2pdf — for packagers and development. End users: ./install.sh
PREFIX  ?= /usr/local
DESTDIR ?=
MERMAID ?= $(shell cat MERMAID_VERSION)
KATEX   ?= $(shell cat KATEX_VERSION)

BIN    = $(DESTDIR)$(PREFIX)/bin
SHARE  = $(DESTDIR)$(PREFIX)/share/md2pdf
COMP   = share/md2pdf/completions
VENDOR = share/md2pdf/vendor

.PHONY: all vendor install uninstall test lint demo showcase clean

all: vendor

# bundle mermaid and KaTeX in the checkout (gitignored), so bin/md2pdf works offline from the repo
vendor: $(VENDOR)/mermaid.min.js $(VENDOR)/katex/katex.min.js
$(VENDOR)/mermaid.min.js: MERMAID_VERSION
	@mkdir -p $(@D)
	curl -fsSL https://cdn.jsdelivr.net/npm/mermaid@$(MERMAID)/dist/mermaid.min.js -o $@
	echo $(MERMAID) > $(@D)/mermaid.version
$(VENDOR)/katex/katex.min.js: KATEX_VERSION
	@rm -rf $(VENDOR)/katex $(VENDOR)/.katex && mkdir -p $(VENDOR)/.katex $(VENDOR)/katex/fonts
	curl -fsSL https://registry.npmjs.org/katex/-/katex-$(KATEX).tgz | tar xz -C $(VENDOR)/.katex
	cp $(VENDOR)/.katex/package/dist/katex.min.js $(VENDOR)/.katex/package/dist/katex.min.css $(VENDOR)/katex/
	cp $(VENDOR)/.katex/package/dist/fonts/*.woff2 $(VENDOR)/katex/fonts/
	echo $(KATEX) > $(VENDOR)/katex/version && rm -rf $(VENDOR)/.katex

# no .installed-by marker: `md2pdf --update` then defers to the package manager
install:
	install -Dm755 bin/md2pdf $(BIN)/md2pdf
	install -Dm644 -t $(SHARE) share/md2pdf/*.css share/md2pdf/*.js share/md2pdf/*.html share/md2pdf/*.lua \
	  VERSION MERMAID_VERSION KATEX_VERSION
	for t in share/md2pdf/themes/*/; do install -Dm644 -t $(SHARE)/themes/$$(basename $$t) $$t*; done
	install -Dm644 -t $(SHARE)/completions $(COMP)/*
	install -Dm644 $(COMP)/md2pdf.bash $(DESTDIR)$(PREFIX)/share/bash-completion/completions/md2pdf
	install -Dm644 $(COMP)/_md2pdf $(DESTDIR)$(PREFIX)/share/zsh/site-functions/_md2pdf
	install -Dm644 $(COMP)/md2pdf.fish $(DESTDIR)$(PREFIX)/share/fish/vendor_completions.d/md2pdf.fish
	@if [ -f $(VENDOR)/mermaid.min.js ]; then install -Dm644 -t $(SHARE)/vendor $(VENDOR)/mermaid.min.js $(VENDOR)/mermaid.version; \
	else echo "note: mermaid not bundled (run 'make vendor' first), it will be loaded from the CDN"; fi
	@if [ -f $(VENDOR)/katex/katex.min.js ]; then \
	  install -Dm644 -t $(SHARE)/vendor/katex $(VENDOR)/katex/katex.min.js $(VENDOR)/katex/katex.min.css $(VENDOR)/katex/version; \
	  install -Dm644 -t $(SHARE)/vendor/katex/fonts $(VENDOR)/katex/fonts/*; \
	else echo "note: KaTeX not bundled (run 'make vendor' first), it will be loaded from the CDN"; fi

uninstall:
	rm -f $(BIN)/md2pdf $(DESTDIR)$(PREFIX)/share/bash-completion/completions/md2pdf \
	  $(DESTDIR)$(PREFIX)/share/zsh/site-functions/_md2pdf $(DESTDIR)$(PREFIX)/share/fish/vendor_completions.d/md2pdf.fish
	rm -rf $(SHARE)

test:
	tests/run.sh

lint:
	shellcheck bin/md2pdf install.sh tests/run.sh

demo:
	bin/md2pdf --sign examples/demo.md

showcase:
	for t in $$(bin/md2pdf --list-themes); do bin/md2pdf -t $$t examples/showcase.md -o examples/showcase-$$t.pdf; done

clean:
	rm -f examples/*.pdf tests/out/*.pdf
