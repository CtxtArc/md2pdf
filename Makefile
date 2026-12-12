# md2pdf — for packagers and development. End users: ./install.sh
PREFIX  ?= /usr/local
DESTDIR ?=
MERMAID ?= $(shell cat MERMAID_VERSION)

BIN   = $(DESTDIR)$(PREFIX)/bin
SHARE = $(DESTDIR)$(PREFIX)/share/md2pdf
DATA  = share/md2pdf/template.html share/md2pdf/github-print.css share/md2pdf/fit.js
VENDOR = share/md2pdf/vendor/mermaid.min.js

.PHONY: all mermaid install uninstall test lint demo clean

all: mermaid

# bundle mermaid in the checkout (gitignored), so bin/md2pdf works offline from the repo
mermaid: $(VENDOR)
$(VENDOR): MERMAID_VERSION
	@mkdir -p $(@D)
	curl -fsSL https://cdn.jsdelivr.net/npm/mermaid@$(MERMAID)/dist/mermaid.min.js -o $@
	echo $(MERMAID) > $(@D)/mermaid.version

# no .installed-by marker: `md2pdf --update` then defers to the package manager
install:
	install -Dm755 bin/md2pdf $(BIN)/md2pdf
	install -Dm644 -t $(SHARE) $(DATA)
	install -Dm644 VERSION $(SHARE)/VERSION
	install -Dm644 MERMAID_VERSION $(SHARE)/MERMAID_VERSION
	@if [ -f $(VENDOR) ]; then \
	  install -Dm644 -t $(SHARE)/vendor $(VENDOR) share/md2pdf/vendor/mermaid.version; \
	else echo "note: mermaid not bundled (run 'make mermaid' first), it will be loaded from the CDN"; fi

uninstall:
	rm -f $(BIN)/md2pdf
	rm -rf $(SHARE)

test:
	tests/run.sh

lint:
	shellcheck bin/md2pdf install.sh tests/run.sh

demo:
	bin/md2pdf --sign examples/demo.md

clean:
	rm -f examples/*.pdf tests/out/*.pdf
