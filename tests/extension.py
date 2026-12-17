#!/usr/bin/env python3
"""End-to-end test of the browser extension in Chromium (needs: pip install playwright).

Loads extension/dist/chromium unpacked, registers the native host from this checkout in a temporary
profile, then checks: a Markdown page served as text/plain and a file:// page render (math, mermaid,
alerts, TOC, highlighting), every theme from the toolbar, and the Export button through md2pdf.

Branded Google Chrome no longer accepts --load-extension: this uses Playwright's Chromium unless
MD2PDF_TEST_CHROME points at a Chromium or Chrome for Testing binary.
"""
import functools
import http.server
import json
import os
import shutil
import sys
import tempfile
import threading

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXT = os.path.join(ROOT, "extension", "dist", "chromium")
HOST = os.path.join(ROOT, "share", "md2pdf", "native-host", "md2pdf-host")
THEMES = ["github", "github-dark", "academic", "minimal", "report"]
failed = 0


def check(cond, what):
    global failed
    print(("  ok   " if cond else "  FAIL ") + what)
    failed += 0 if cond else 1


def serve(directory):
    class H(http.server.SimpleHTTPRequestHandler):
        extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".md": "text/plain; charset=utf-8"}
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=directory))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def state(page):
    return page.evaluate("""() => ({
        rendered: !!document.querySelector('.markdown-body'), mermaid: document.querySelectorAll('.mermaid svg').length,
        math: document.querySelectorAll('.katex').length, alerts: document.querySelectorAll('.markdown-alert').length,
        toc: document.querySelectorAll('#TOC a').length, hl: document.querySelectorAll('[class^="hljs-"]').length,
        cover: document.body.classList.contains('with-cover'), theme: document.body.className.split(' ')[0]})""")


def toolbar(page, js):
    return page.locator(".md2pdf-toolbar-host").first.evaluate(f"h => {{ const $ = id => h.shadowRoot.getElementById(id); {js} }}")


def export(page):
    toolbar(page, "$('export').click()")
    for _ in range(120):
        page.wait_for_timeout(500)
        msg = toolbar(page, "return $('msg').textContent")
        if msg.startswith(("Saved", "Export failed")):
            return msg
    return "timeout"


def main():
    if not os.path.isfile(os.path.join(EXT, "manifest.json")):
        sys.exit("build the extension first: extension/build.sh")
    ext_id = open(os.path.join(ROOT, "share", "md2pdf", "native-host", "allowed-extensions")).readline().strip()
    ext_id = ext_id.removeprefix("chrome-extension://").rstrip("/")
    work = tempfile.mkdtemp(prefix="md2pdf-ext-test-")
    docs, prof, home = (os.path.join(work, d) for d in ("docs", "profile", "home"))
    shutil.copytree(os.path.join(ROOT, "examples"), docs)
    os.makedirs(os.path.join(home, "Downloads"))
    os.makedirs(os.path.join(prof, "Default"))
    os.makedirs(os.path.join(prof, "NativeMessagingHosts"))
    with open(os.path.join(prof, "NativeMessagingHosts", "io.github.ctxtarc.md2pdf.json"), "w") as f:
        json.dump({"name": "io.github.ctxtarc.md2pdf", "description": "md2pdf test", "path": HOST, "type": "stdio",
                   "allowed_origins": [f"chrome-extension://{ext_id}/"]}, f)
    with open(os.path.join(prof, "Default", "Preferences"), "w") as f:   # "Allow access to file URLs"
        json.dump({"extensions": {"settings": {ext_id: {"newAllowFileAccess": True}}}}, f)
    os.environ["HOME"] = home                     # the native host exports web documents to ~/Downloads
    srv = serve(docs)
    base = f"http://127.0.0.1:{srv.server_address[1]}"

    with sync_playwright() as p:
        kw = {"executable_path": os.environ["MD2PDF_TEST_CHROME"]} if os.environ.get("MD2PDF_TEST_CHROME") else {}
        args = ["--headless=new", f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"]
        if os.geteuid() == 0:
            args.append("--no-sandbox")
        ctx = p.chromium.launch_persistent_context(prof, headless=False, args=args, viewport={"width": 1280, "height": 900}, **kw)
        page = ctx.new_page()

        print("served as text/plain")
        page.goto(f"{base}/showcase.md"); page.wait_for_timeout(4000)
        s = state(page)
        check(s["rendered"], "rendered")
        check(s["math"] >= 5 and s["mermaid"] == 2 and s["alerts"] == 5, f"math {s['math']}, diagrams {s['mermaid']}, alerts {s['alerts']}")
        check(s["toc"] == 6 and s["hl"] > 0, f"table of contents ({s['toc']}) and highlighted code")
        check(toolbar(page, "return !$('export').disabled"), "Export button enabled (native host found)")
        msg = export(page)
        check(msg.startswith("Saved") and msg.endswith("/Downloads/showcase.pdf"), f"web export: {msg}")

        print("file://")
        page.goto(f"file://{docs}/showcase.md"); page.wait_for_timeout(4000)
        check(state(page)["rendered"], "rendered")
        for t in THEMES[1:]:
            toolbar(page, f"$('theme').value = '{t}'; $('theme').dispatchEvent(new Event('change'))")
            page.wait_for_timeout(4000)
            s = state(page)
            check(s["theme"] == f"theme-{t}" and s["math"] >= 5 and s["mermaid"] == 2, f"theme {t}")
        check(state(page)["cover"], "report theme: cover page")
        msg = export(page)
        check(msg == f"Saved {docs}/showcase.pdf" and os.path.getsize(f"{docs}/showcase.pdf") > 10000, f"local export: {msg}")
        toolbar(page, "$('reset').click()"); page.wait_for_timeout(3000)
        check(state(page)["theme"] == "theme-github", "Reset goes back to the defaults")

        print("not Markdown")
        page.goto(f"{base}/img/damped-wave.png"); page.wait_for_timeout(1500)
        check(not page.locator(".md2pdf-toolbar-host").count(), "other pages are left alone")
        ctx.close()
    srv.shutdown()
    shutil.rmtree(work, ignore_errors=True)
    print("FAILED" if failed else "all extension tests passed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
