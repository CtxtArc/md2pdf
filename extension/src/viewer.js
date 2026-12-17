// md2pdf browser extension — content script.
// Renders a Markdown page (file:///…/x.md, raw .md URLs) the way the md2pdf CLI does: same base.css,
// themes and page.js (shared with the CLI), HTML shaped like pandoc's output. page.js runs right after
// this script and waits on window.MD2PDF_WAIT.
(() => {
  "use strict";
  const api = globalThis.browser ?? globalThis.chrome;

  const MD_PATH = /\.(md|markdown|mdown|mkd|mkdn)$/i;
  const isMarkdownPage = () =>
    MD_PATH.test(decodeURIComponent(location.pathname)) &&
    /^text\/(plain|markdown|x-markdown)$/i.test(document.contentType || "") &&
    document.body && document.body.children.length <= 1;

  let release;
  window.MD2PDF_WAIT = new Promise(r => { release = r; });
  if (!isMarkdownPage() || document.documentElement.dataset.md2pdf) { release(); return; }
  document.documentElement.dataset.md2pdf = "1";

  const source = (document.querySelector("body > pre") || document.body).textContent;
  const docKey = "doc:" + location.href.split("#")[0];

  // ------------------------------------------------------------------ settings
  // Lowest first: built-in < theme header < extension options < front matter < this document's toolbar.
  const BUILTIN = { theme: "github", paper: "A4", orientation: "portrait", margin: "14 13 16 13", toc: false,
    toc_depth: 3, cover: false, number_sections: false, header: "", footer: "{page} / {pages}",
    mermaid_theme: "default", lang: "" };
  const THEMES = ["github", "github-dark", "academic", "minimal", "report"];
  const PAPERS = { A3: [297, 420], A4: [210, 297], A5: [148, 210], B5: [176, 250], Letter: [215.9, 279.4], Legal: [215.9, 355.6] };
  const bool = v => typeof v === "boolean" ? v : /^(yes|true|on|1|y)$/i.test(String(v ?? "").trim());
  const BOOL_KEYS = ["toc", "cover", "number_sections"];
  const norm = obj => {
    const out = {};
    for (const [k, v] of Object.entries(obj || {})) {
      const key = k.toLowerCase().replace(/-/g, "_");
      if (!(key in BUILTIN)) continue;
      out[key] = BOOL_KEYS.includes(key) ? bool(v) : v;
    }
    return out;
  };

  const fetchText = async path => (await fetch(api.runtime.getURL(path))).text();
  const themeMeta = css => {
    const m = css.match(/\/\*\s*md2pdf-theme([\s\S]*?)\*\//);
    const meta = {};
    if (m) for (const line of m[1].split("\n")) {
      const i = line.indexOf(":"); if (i < 0) continue;
      meta[line.slice(0, i).trim().toLowerCase().replace(/-/g, "_")] = line.slice(i + 1).trim();
    }
    return meta;
  };

  // ------------------------------------------------------------------ front matter
  function splitFrontMatter(text) {
    const m = text.match(/^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/);
    if (!m) return [{}, text];
    try {
      const data = jsyaml.load(m[1]);
      return [data && typeof data === "object" ? data : {}, text.slice(m[0].length)];
    } catch (e) {
      console.warn("md2pdf: front matter is not valid YAML", e);
      return [{}, text];
    }
  }

  // ------------------------------------------------------------------ markdown → pandoc-shaped HTML
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function mathPlugin(md) {
    // pandoc's tex_math_dollars: $…$ needs a non-space after the opening and before the closing $,
    // and no digit right after the closing $ (so "$5 and $10" stays text); $$…$$ is display math.
    md.inline.ruler.after("escape", "math", (state, silent) => {
      const src = state.src, start = state.pos;
      if (src.charCodeAt(start) !== 0x24) return false;
      const display = src.charCodeAt(start + 1) === 0x24;
      let pos = start + (display ? 2 : 1), end = -1;
      if (display) {
        end = src.indexOf("$$", pos);
        if (end < 0) return false;
      } else {
        if (/\s/.test(src[pos] || " ")) return false;
        for (let i = pos; i < src.length; i++) {
          if (src[i] === "\\") { i++; continue; }
          if (src[i] === "$") {
            if (!/\s/.test(src[i - 1]) && !/[0-9]/.test(src[i + 1] || "")) { end = i; break; }
            return false;
          }
        }
        if (end < 0) return false;
      }
      const tex = src.slice(pos, end);
      if (!tex.trim()) return false;
      if (!silent) {
        const t = state.push("math", "span", 0);
        t.content = tex; t.meta = { display };
      }
      state.pos = end + (display ? 2 : 1);
      return true;
    });
    md.renderer.rules.math = (tokens, i) =>
      `<span class="math ${tokens[i].meta.display ? "display" : "inline"}">${esc(tokens[i].content)}</span>`;
  }

  function taskListPlugin(md) {
    md.core.ruler.after("inline", "tasklists", state => {
      const t = state.tokens;
      for (let i = 2; i < t.length; i++) {
        if (t[i].type !== "inline" || t[i - 2].type !== "list_item_open") continue;
        const first = t[i].children[0];
        const m = first && first.type === "text" && first.content.match(/^\[([ xX])\][ \t]+/);
        if (!m) continue;
        first.content = first.content.slice(m[0].length);
        const box = new state.Token("html_inline", "", 0);
        box.content = `<input type="checkbox" disabled=""${m[1] === " " ? "" : ' checked=""'} />`;
        t[i].children.unshift(box);
      }
    });
  }

  function headingIdPlugin(md) {
    // GitHub / pandoc gfm identifiers: lowercase, punctuation dropped, spaces to dashes, -1 -2 for duplicates
    md.core.ruler.push("heading_ids", state => {
      const seen = {};
      state.tokens.forEach((tok, i) => {
        if (tok.type !== "heading_open") return;
        const text = state.tokens[i + 1].children.filter(c => c.type === "text" || c.type === "code_inline")
          .map(c => c.content).join("");
        let id = text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-") || "section";
        if (seen[id] !== undefined) { seen[id]++; id += "-" + seen[id]; } else seen[id] = 0;
        tok.attrSet("id", id);
      });
    });
  }

  function fencePlugin(md) {
    md.renderer.rules.fence = (tokens, i) => {
      const tok = tokens[i];
      const lang = (tok.info || "").trim().split(/\s+/)[0].toLowerCase();
      const code = tok.content;
      if (lang === "mermaid") return `<pre class="mermaid"><code>${esc(code)}</code></pre>\n`;
      if (lang === "math") return `<pre class="math"><code>${esc(code)}</code></pre>\n`;
      if (lang && window.hljs && hljs.getLanguage(lang)) {
        const html = hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
        return `<div class="sourceCode"><pre class="sourceCode ${esc(lang)}"><code class="sourceCode hljs">${html}</code></pre></div>\n`;
      }
      return `<pre${lang ? ` class="${esc(lang)}"` : ""}><code>${esc(code)}</code></pre>\n`;
    };
  }

  const md = markdownit({ html: true, linkify: true, typographer: false })
    .use(markdownitFootnote).use(mathPlugin).use(taskListPlugin).use(headingIdPlugin).use(fencePlugin);
  md.enable(["table", "strikethrough"]);

  // HTML comments carry md2pdf's layout markers; DOMPurify drops comments, so they travel as spans
  const MARKER = /<!--\s*(\/?)\s*(pagebreak|keep|landscape)\s*-->/gi;
  function sanitize(html) {
    const marked = html.replace(MARKER, (_, slash, word) => `<span data-md2pdf-marker="${slash}${word.toLowerCase()}"></span>`);
    const frag = DOMPurify.sanitize(marked, { RETURN_DOM_FRAGMENT: true, ADD_ATTR: ["target"], FORBID_TAGS: ["style", "form"] });
    frag.querySelectorAll("span[data-md2pdf-marker]").forEach(s => s.replaceWith(document.createComment(" " + s.dataset.md2pdfMarker + " ")));
    return frag;
  }

  // ------------------------------------------------------------------ labels, dates
  const LABELS = {
    fr: { toc: "Table des matières", abstract: "Résumé", months: "janvier février mars avril mai juin juillet août septembre octobre novembre décembre" },
    de: { toc: "Inhaltsverzeichnis", abstract: "Zusammenfassung", months: "Januar Februar März April Mai Juni Juli August September Oktober November Dezember" },
    es: { toc: "Índice", abstract: "Resumen", months: "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre" },
    it: { toc: "Indice", abstract: "Sommario", months: "gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre" },
    en: { toc: "Contents", abstract: "Abstract", months: "January February March April May June July August September October November December" },
  };
  const labels = lang => LABELS[(lang || "en").slice(0, 2).toLowerCase()] || LABELS.en;
  function today(lang) {
    const d = new Date(), l = (lang || "en").slice(0, 2).toLowerCase(), m = labels(lang).months.split(" ")[d.getMonth()];
    const day = d.getDate(), y = d.getFullYear();
    return { fr: `${day === 1 ? "1er" : day} ${m} ${y}`, de: `${day}. ${m} ${y}`, es: `${day} de ${m} de ${y}`,
             it: `${day} ${m} ${y}` }[l] || `${m} ${day}, ${y}`;
  }

  // ------------------------------------------------------------------ @page CSS (same as bin/md2pdf)
  const cssStr = s => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ") + '"';
  function cssContent(tpl, info) {
    let parts = String(tpl ?? "").includes("|") ? String(tpl).split("|") : ["", String(tpl ?? ""), ""];
    while (parts.length < 3) parts.push("");
    return parts.slice(0, 3).map(seg => {
      seg = seg.trim(); if (!seg) return "";
      const out = [];
      seg.split(/(\{(?:title|author|date|page|pages)\})/).forEach(p => {
        const m = p.match(/^\{(title|author|date|page|pages)\}$/);
        if (m) out.push(m[1] === "page" || m[1] === "pages" ? `counter(${m[1]})` : cssStr(info[m[1]] || ""));
        else if (p) out.push(cssStr(p));
      });
      return out.join(" ");
    });
  }

  // ------------------------------------------------------------------ main
  async function main() {
    const [fm, body] = splitFrontMatter(source);
    const stored = await api.storage.sync.get({ defaults: {} });
    const docSet = (await api.storage.local.get(docKey))[docKey] || {};
    const options = norm(stored.defaults), front = norm(fm.md2pdf), mine = norm(docSet);

    const themeName = mine.theme || front.theme || options.theme || BUILTIN.theme;
    const theme = THEMES.includes(themeName) ? themeName : "github";
    let themeCss = await fetchText(`themes/${theme}/theme.css`);
    const meta = themeMeta(themeCss);
    if (meta.extends && THEMES.includes(meta.extends)) themeCss = (await fetchText(`themes/${meta.extends}/theme.css`)) + "\n" + themeCss;
    const S = { ...BUILTIN, ...norm(meta), ...options, ...front, ...mine, theme };

    const lang = S.lang || fm.lang || (navigator.language || "en").slice(0, 2);
    const L = labels(lang);

    // body
    const article = document.createElement("article");
    article.className = "markdown-body";
    article.appendChild(sanitize(md.render(body)));

    // title: front matter, or a single "# Title" at the top when cover/toc/numbering need one
    let title = fm.title != null ? String(fm.title) : "";
    if (!title && (S.cover || S.toc || S.number_sections)) {
      const h1s = article.querySelectorAll("h1");
      if (h1s.length === 1 && article.firstElementChild === h1s[0]) {
        title = h1s[0].textContent; h1s[0].remove();
        article.querySelectorAll("h2, h3, h4, h5, h6").forEach(h => {       // pandoc --shift-heading-level-by=-1
          const n = document.createElement("h" + (+h.tagName[1] - 1));
          [...h.attributes].forEach(a => n.setAttribute(a.name, a.value));
          while (h.firstChild) n.appendChild(h.firstChild);
          h.replaceWith(n);
        });
      }
    }
    const authors = fm.author == null ? [] : (Array.isArray(fm.author) ? fm.author : [fm.author]).map(String);
    let date = fm.date == null ? "" : (fm.date instanceof Date ? fm.date.toISOString().slice(0, 10) : String(fm.date));
    if (date.toLowerCase() === "today") date = today(lang);
    const cover = S.cover && !!title;

    // numbered sections, like pandoc --number-sections
    if (S.number_sections) {
      const n = [0, 0, 0, 0, 0, 0];
      article.querySelectorAll("h1, h2, h3, h4, h5, h6").forEach(h => {
        if (h.closest(".footnotes")) return;
        const lvl = +h.tagName[1];
        n[lvl - 1]++; n.fill(0, lvl);
        const num = n.slice(0, lvl).join(".").replace(/^(0\.)+/, "");
        const span = document.createElement("span");
        span.className = "header-section-number"; span.textContent = num;
        h.prepend(span, " ");
      });
    }

    // title block
    if (title) {
      const head = document.createElement("header");
      head.className = "title-block";
      const add = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; e.textContent = text; head.appendChild(e); return e; };
      if (fm.logo) { const img = document.createElement("img"); img.className = "logo"; img.alt = ""; img.src = String(fm.logo); head.appendChild(img); }
      add("h1", "title", title);
      if (fm.subtitle) add("p", "subtitle", String(fm.subtitle));
      if (authors.length) { const a = add("div", "authors", ""); authors.forEach(x => { const p = document.createElement("p"); p.className = "author"; p.textContent = x; a.appendChild(p); }); }
      if (fm.organization) add("p", "organization", String(fm.organization));
      if (date) add("p", "date", date);
      if (fm.abstract) {
        const ab = add("div", "abstract", "");
        const t = document.createElement("p"); t.className = "abstract-title"; t.textContent = L.abstract; ab.appendChild(t);
        ab.appendChild(sanitize(md.render(String(fm.abstract))));
      }
      article.prepend(head);
    }

    // table of contents
    if (S.toc) {
      const depth = Math.max(1, Math.min(6, parseInt(S.toc_depth, 10) || 3));
      const nav = document.createElement("nav");
      nav.id = "TOC"; nav.setAttribute("role", "doc-toc");
      const h = document.createElement("h2"); h.className = "toc-title"; h.textContent = fm["toc-title"] || L.toc; nav.appendChild(h);
      const rootUl = document.createElement("ul"); nav.appendChild(rootUl);
      const stack = [{ lvl: 0, li: null }];           // open entries, outermost first
      article.querySelectorAll("h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]").forEach(hd => {
        const lvl = +hd.tagName[1];
        if (lvl > depth || hd.closest(".footnotes")) return;
        while (stack.length > 1 && stack[stack.length - 1].lvl >= lvl) stack.pop();
        const parent = stack[stack.length - 1];
        let ul = rootUl;
        if (parent.li) {
          ul = parent.li.querySelector(":scope > ul");
          if (!ul) { ul = document.createElement("ul"); parent.li.appendChild(ul); }
        }
        const li = document.createElement("li"), a = document.createElement("a");
        a.href = "#" + hd.id;
        hd.childNodes.forEach(c => a.appendChild(c.cloneNode(true)));
        li.appendChild(a); ul.appendChild(li);
        stack.push({ lvl, li });
      });
      const head = article.querySelector(".title-block");
      head ? head.after(nav) : article.prepend(nav);
    }

    // page geometry and margin boxes
    let [pw, ph] = PAPERS[S.paper] || (String(S.paper).match(/^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/i) || []).slice(1).map(Number);
    if (!pw) [pw, ph] = PAPERS.A4;
    if (S.orientation === "landscape") [pw, ph] = [ph, pw];
    const mm = String(S.margin).trim().split(/\s+/).map(v => {
      const m = v.match(/^([\d.]+)(mm|cm|in|pt)?$/); if (!m) return 14;
      return +m[1] * ({ cm: 10, in: 25.4, pt: 25.4 / 72 }[m[2]] || 1);
    });
    const [mt, mr, mb, ml] = mm.length === 1 ? [mm[0], mm[0], mm[0], mm[0]] : mm.length === 2 ? [mm[0], mm[1], mm[0], mm[1]]
      : mm.length === 3 ? [mm[0], mm[1], mm[2], mm[1]] : mm.slice(0, 4);
    const info = { title, author: authors.join(", "), date };
    const [hl, hc, hr] = cssContent(S.header, info), [fl, fc, fr] = cssContent(S.footer, info);
    const boxes = [["top-left", hl], ["top-center", hc], ["top-right", hr], ["bottom-left", fl], ["bottom-center", fc], ["bottom-right", fr]]
      .filter(([, v]) => v).map(([k, v]) => `@${k} { content: ${v}; }`).join(" ");
    const pageCss = `@page { size: ${pw}mm ${ph}mm; margin: ${mt}mm ${mr}mm ${mb}mm ${ml}mm; ${boxes} }
      @page wide { size: ${ph}mm ${pw}mm; }
      @page cover { @top-left { content: none; } @top-center { content: none; } @top-right { content: none; }
        @bottom-left { content: none; } @bottom-center { content: none; } @bottom-right { content: none; } }
      :root { --md2pdf-sheet-padding: ${mt}mm ${mr}mm ${mb}mm ${ml}mm; }`;

    // KaTeX's stylesheet points at its fonts relatively: make that absolute (extension URL)
    const katexCss = (await fetchText("vendor/katex.min.css")).replace(/url\((['"]?)fonts\//g, `url($1${api.runtime.getURL("vendor/fonts/")}`);
    const css = [await fetchText("base.css"), themeCss, pageCss, await fetchText("hljs-map.css"), await fetchText("viewer.css"), katexCss].join("\n");

    // swap the plain-text page for the rendered one
    document.documentElement.lang = lang;
    document.head.replaceChildren();
    const metaCharset = document.createElement("meta"); metaCharset.setAttribute("charset", "utf-8");
    const titleEl = document.createElement("title"); titleEl.textContent = title || decodeURIComponent(location.pathname.split("/").pop());
    const style = document.createElement("style"); style.textContent = css;
    document.head.append(metaCharset, titleEl, style);
    document.body.replaceChildren(article);
    document.body.className = `theme-${theme}${cover ? " with-cover" : ""}${S.number_sections ? " numbered" : ""} md2pdf-viewer`;

    window.MD2PDF = { paper: [pw, ph], margin: [mt, mr, mb, ml], lang, mermaidTheme: S.mermaid_theme || "default", tocPass: 0 };
    toolbar(S, info);
    if (location.hash.length > 1) setTimeout(() => document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView(), 300);
  }

  // ------------------------------------------------------------------ toolbar
  async function saveDoc(patch) {
    const cur = (await api.storage.local.get(docKey))[docKey] || {};
    await api.storage.local.set({ [docKey]: { ...cur, ...patch } });
    location.reload();
  }

  function toolbar(S) {
    const host = document.createElement("div");
    host.className = "md2pdf-toolbar-host";
    const sh = host.attachShadow({ mode: "open" });
    sh.innerHTML = `<style>
      :host { all: initial; }
      .bar { position: fixed; top: 0; left: 0; right: 0; z-index: 2147483647; display: flex; gap: 10px; align-items: center;
        padding: 6px 12px; font: 13px/1.3 system-ui, sans-serif; color: #1f2328; background: rgba(246, 248, 250, .96);
        border-bottom: 1px solid #d1d9e0; backdrop-filter: blur(6px); }
      .bar.dark { color: #e6edf3; background: rgba(21, 27, 35, .96); border-color: #3d444d; }
      .brand { font-weight: 700; letter-spacing: .02em; margin-right: 4px; }
      select, button { font: inherit; color: inherit; background: transparent; border: 1px solid #d1d9e0; border-radius: 6px; padding: 3px 8px; }
      .dark select, .dark button { border-color: #3d444d; } .dark option { color: #1f2328; }
      label { display: inline-flex; gap: 4px; align-items: center; cursor: pointer; }
      button { cursor: pointer; } button.primary { background: #1f6feb; border-color: #1f6feb; color: #fff; }
      button:disabled { opacity: .45; cursor: default; }
      .grow { flex: 1; } .msg { opacity: .8; max-width: 38vw; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .msg.err { color: #d1242f; opacity: 1; }
    </style>
    <div class="bar" part="bar">
      <span class="brand">md2pdf</span>
      <select id="theme" title="Theme">${THEMES.map(t => `<option ${t === S.theme ? "selected" : ""}>${t}</option>`).join("")}</select>
      <select id="paper" title="Paper">${Object.keys(PAPERS).map(p => `<option ${p === S.paper ? "selected" : ""}>${p}</option>`).join("")}</select>
      <label><input type="checkbox" id="landscape" ${S.orientation === "landscape" ? "checked" : ""}>Landscape</label>
      <label><input type="checkbox" id="toc" ${S.toc ? "checked" : ""}>Contents</label>
      <label><input type="checkbox" id="number_sections" ${S.number_sections ? "checked" : ""}>Numbers</label>
      <label><input type="checkbox" id="cover" ${S.cover ? "checked" : ""}>Cover</label>
      <button id="reset" title="Forget this document's toolbar settings">Reset</button>
      <span class="grow"></span><span class="msg" id="msg"></span>
      <button id="print" title="Print with the browser (Save as PDF)">Print…</button>
      <button id="export" class="primary" disabled title="Checking for the md2pdf command-line tool…">Export PDF</button>
    </div>`;
    if (S.theme === "github-dark") sh.querySelector(".bar").classList.add("dark");
    document.documentElement.appendChild(host);
    const $ = id => sh.getElementById(id);
    const msg = (text, err) => { $("msg").textContent = text; $("msg").title = text; $("msg").classList.toggle("err", !!err); };

    $("theme").onchange = e => saveDoc({ theme: e.target.value });
    $("paper").onchange = e => saveDoc({ paper: e.target.value });
    $("landscape").onchange = e => saveDoc({ orientation: e.target.checked ? "landscape" : "portrait" });
    ["toc", "number_sections", "cover"].forEach(k => { $(k).onchange = e => saveDoc({ [k]: e.target.checked }); });
    $("reset").onclick = async () => { await api.storage.local.remove(docKey); location.reload(); };
    $("print").onclick = () => {
      msg("In the print dialog: Save as PDF, margins Default, Headers and footers off.");
      setTimeout(() => window.print(), 50);
    };

    // export through the CLI (native messaging host installed by md2pdf's install.sh)
    api.runtime.sendMessage({ type: "native", payload: { cmd: "ping" } }).then(r => {
      if (r && r.ok && r.reply && r.reply.ok) {
        $("export").disabled = false;
        $("export").title = `Export with ${r.reply.version} (exact md2pdf output: page numbers, bookmarks…)`;
      } else {
        $("export").title = "md2pdf's browser helper isn't installed: run md2pdf's install.sh (see the extension's options)";
      }
    }).catch(() => {});
    $("export").onclick = async () => {
      $("export").disabled = true; msg("Exporting with md2pdf…");
      const local = location.protocol === "file:";
      const { open_after = false } = await api.storage.sync.get({ open_after: false });
      const payload = {
        cmd: "export", open: !!open_after,
        options: { theme: S.theme, paper: S.paper, orientation: S.orientation, toc: S.toc, number_sections: S.number_sections, cover: S.cover },
        ...(local ? { source: "file", path: decodeURIComponent(location.pathname) }
                  : { source: "text", text: source, url: location.href.split("#")[0],
                      name: decodeURIComponent(location.pathname.split("/").pop() || "document.md") }),
      };
      try {
        const r = await api.runtime.sendMessage({ type: "native", payload });
        if (r && r.ok && r.reply && r.reply.ok) msg("Saved " + r.reply.path);
        else msg("Export failed: " + ((r && r.reply && r.reply.error) || (r && r.error) || "no answer from md2pdf"), true);
      } catch (e) { msg("Export failed: " + e.message, true); }
      $("export").disabled = false;
    };
  }

  main().catch(e => {
    console.error("md2pdf:", e);
    const pre = document.createElement("pre");
    pre.textContent = source;
    const p = document.createElement("p");
    p.style.cssText = "font: 13px system-ui; color: #d1242f";
    p.textContent = "md2pdf couldn't render this file: " + e.message;
    document.body.replaceChildren(p, pre);
  }).finally(release);
})();
