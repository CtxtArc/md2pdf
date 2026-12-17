// md2pdf page script: runs in Chromium before printing.
//  1. GitHub alerts (> [!NOTE] …), figures with captions
//  2. math with KaTeX ($…$, $$…$$, ```math)
//  3. ```mermaid blocks to SVG
//  4. layout markers written as HTML comments (invisible on GitHub):
//       <!-- pagebreak -->   <!-- keep --> … <!-- /keep -->   <!-- landscape --> … <!-- /landscape -->
//  5. table of contents: dotted leaders and page numbers (two prints, see bin/md2pdf)
//  6. fit: wide content to landscape pages, diagrams scaled to one page, cover page height
(async function () {
  if (window.MD2PDF_WAIT) await window.MD2PDF_WAIT;     // the browser extension builds the page first
  const C = window.MD2PDF || {};
  const root = document.querySelector(".markdown-body");
  if (!root) return;
  const fr = /^fr/i.test(C.lang || "");

  // ---------- page geometry (mm → layout px) ----------
  // This script runs in screen layout (Chrome's window), not print layout: pin the column to the
  // printed content width so that every measurement below matches the PDF (print CSS unpins it).
  const [pw, ph] = C.paper || [210, 297];
  const [mt, mr, mb, ml] = C.margin || [14, 13, 16, 13];
  const zoom = parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
  const px = 96 / 25.4 / zoom;                         // layout px per printed mm
  const avail = (pw - ml - mr) * px;                   // portrait content width
  root.style.width = avail + "px";
  const wide = px * (ph - ml - mr);                    // landscape content width
  const pageH = px * (ph - mt - mb);                   // portrait content height
  const tallP = pageH * 0.97;                          // with a safety margin
  const tallL = px * (pw - mt - mb) * 0.97;            // landscape content height

  // ---------- 0) documents that came from elsewhere ----------
  // --base-url: relative and root-relative paths resolve against the document's original URL.
  // --safe: no embedded content at all, and no image may point at a local file.
  if (C.safe) root.querySelectorAll("embed, object, iframe, frame, video, audio, source, track, portal")
    .forEach(e => e.remove());
  if (C.baseUrl || C.safe) root.querySelectorAll("img[src]").forEach(img => {
    let url;
    try { url = new URL(img.getAttribute("src"), C.baseUrl || document.baseURI); } catch (e) { img.remove(); return; }
    if (C.safe && !/^(https?|data):$/.test(url.protocol)) { img.remove(); return; }
    img.src = url.href;
  });

  // ---------- 1) alerts ----------
  const ALERTS = {
    note:      [fr ? "Remarque" : "Note",      "M8 .5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15ZM8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2Zm-.9 2.6a.9.9 0 1 1 1.8 0 .9.9 0 0 1-1.8 0ZM7.25 7h1.5v4.75h-1.5Z"],
    tip:       [fr ? "Astuce" : "Tip",         "M8 1a5 5 0 0 0-3 9v1.75h6V10a5 5 0 0 0-3-9ZM6 12.75h4v1.5H6Z"],
    important: [fr ? "Important" : "Important", "M2 1h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H8l-4 3v-3H2a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1Zm5.25 2.5v4.25h1.5V3.5Zm0 5.5v1.5h1.5V9Z"],
    warning:   [fr ? "Attention" : "Warning",  "M8 1l7.5 13.5H.5Zm-.75 4.5v4.5h1.5V5.5Zm0 5.75v1.5h1.5v-1.5Z"],
    caution:   [fr ? "Prudence" : "Caution",   "M5 1h6l4 4v6l-4 4H5l-4-4V5Zm2.25 3.25v4.5h1.5v-4.5Zm0 5.75v1.5h1.5V10Z"],
  };
  const makeAlert = (kind, children) => {
    const [label, path] = ALERTS[kind];
    const box = document.createElement("div");
    box.className = "markdown-alert markdown-alert-" + kind;
    box.innerHTML = '<p class="markdown-alert-title"><svg viewBox="0 0 16 16"><path fill-rule="evenodd" d="' + path +
                    '"/></svg>' + label + "</p>";
    children.forEach(c => box.appendChild(c));
    return box;
  };
  // pandoc < 3.2 (or without the alerts extension): a blockquote starting with [!KIND]
  root.querySelectorAll("blockquote").forEach(bq => {
    const p = bq.firstElementChild;
    if (!p || p.tagName !== "P") return;
    const m = p.innerHTML.match(/^\s*\[!(note|tip|important|warning|caution)\]\s*(<br\s*\/?>)?\s*/i);
    if (!m) return;
    p.innerHTML = p.innerHTML.slice(m[0].length);
    if (!p.textContent.trim() && !p.querySelector("img")) p.remove();
    bq.replaceWith(makeAlert(m[1].toLowerCase(), [...bq.childNodes]));
  });
  // pandoc >= 3.2 with alerts: <div class="note"><div class="title"><p>Note</p></div> …
  root.querySelectorAll(Object.keys(ALERTS).map(k => "div." + k).join(",")).forEach(div => {
    const kind = Object.keys(ALERTS).find(k => div.classList.contains(k));
    const t = div.querySelector(":scope > .title"); if (t) t.remove();
    div.replaceWith(makeAlert(kind, [...div.childNodes]));
  });

  // ---------- 1b) figures: an image alone in its paragraph, with alt text, gets a caption ----------
  root.querySelectorAll("p").forEach(p => {
    const kids = [...p.childNodes].filter(n => !(n.nodeType === 3 && !n.textContent.trim()));
    if (kids.length !== 1) return;
    let img = kids[0], wrap = null;
    if (img.tagName === "A" && img.children.length === 1 && img.firstElementChild.tagName === "IMG") { wrap = img; img = img.firstElementChild; }
    if (img.tagName !== "IMG" || !img.getAttribute("alt")) return;
    const fig = document.createElement("figure");
    fig.appendChild(wrap || img);
    const cap = document.createElement("figcaption");
    cap.textContent = img.getAttribute("alt");
    fig.appendChild(cap);
    p.replaceWith(fig);
  });

  // ---------- 2) math ----------
  const mathNodes = [...root.querySelectorAll("span.math")];
  root.querySelectorAll("pre.math, pre > code.language-math").forEach(n => {     // ```math blocks
    const pre = n.closest("pre");
    const span = document.createElement("span");
    span.className = "math display";
    span.textContent = pre.textContent;
    const p = document.createElement("p"); p.appendChild(span);
    pre.closest("div.sourceCode") ? pre.closest("div.sourceCode").replaceWith(p) : pre.replaceWith(p);
    mathNodes.push(span);
  });
  if (mathNodes.length) {
    if (!window.katex) console.error("md2pdf: KaTeX not loaded, math left as TeX");
    else mathNodes.forEach(el => {
      const display = el.classList.contains("display");
      const tex = el.textContent.trim().replace(/^\\[([]|\\[)\]]$/g, "");
      try {
        katex.render(tex, el, { displayMode: display, throwOnError: false, strict: "ignore", output: "html" });
      } catch (e) {
        el.classList.add("math-error"); console.error("md2pdf: math error", e);
      }
    });
  }

  // ---------- 3) mermaid ----------
  const blocks = [...root.querySelectorAll("pre.mermaid")];
  if (blocks.length) {
    if (!window.mermaid) {
      console.error("md2pdf: mermaid not loaded, diagrams left as code");
    } else {
      const nodes = blocks.map(pre => {
        const d = document.createElement("div");
        d.className = "mermaid";
        d.textContent = pre.textContent;            // decoded source (&gt; -> >)
        (pre.closest("div.sourceCode") || pre).replaceWith(d);
        return d;
      });
      const noMax = { useMaxWidth: false };
      const font = getComputedStyle(root).fontFamily;
      mermaid.initialize({
        startOnLoad: false, theme: C.mermaidTheme || "default", securityLevel: "strict", fontFamily: font,
        flowchart: noMax, sequence: { ...noMax, mirrorActors: false }, gantt: noMax, class: noMax,
        state: noMax, er: noMax, pie: noMax, journey: noMax, requirement: noMax, gitGraph: noMax,
      });
      // mermaid measures HTML labels with getBoundingClientRect, which includes the page zoom
      // (html { zoom: .75 } in base.css) -> boxes 25% too small. Render unzoomed, then restore.
      const html = document.documentElement, zoom = html.style.zoom;
      html.style.zoom = "1";
      try {
        const list = root.querySelectorAll("div.mermaid");          // mermaid 9 wants a NodeList, not an array
        if (mermaid.run) await mermaid.run({ nodes: list });         // mermaid >= 10
        else if (mermaid.initThrowsErrorsAsync) await mermaid.initThrowsErrorsAsync(undefined, list);  // 9.2+
        else await mermaid.init(undefined, list);
      } catch (e) {
        console.error("md2pdf: mermaid error", e);
      }
      html.style.zoom = zoom;
      nodes.forEach((n, i) => {
        const svg = n.querySelector("svg");
        const failed = !svg || svg.getAttribute("aria-roledescription") === "error"
                       || /Syntax error in (text|graph)/.test(svg.textContent);
        if (failed) {                                   // show the source instead of mermaid's huge error picture
          n.className = "mermaid-error";
          n.textContent = "mermaid: syntax error in this diagram\n\n" + blocks[i].textContent;
          console.error("md2pdf: mermaid syntax error in diagram " + (i + 1));
          return;
        }
        svg.style.maxWidth = "none";
      });
      // leftovers mermaid appends to <body> (error renderings, flowchart tooltip div): they would add a blank page
      document.querySelectorAll('body > div[id^="dmermaid"], body > svg[id^="mermaid"], .mermaidTooltip')
        .forEach(e => e.remove());
    }
  }

  // ---------- 4) markers ----------
  const comments = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
  while (walker.nextNode()) comments.push(walker.currentNode);
  const word = c => c.nodeValue.trim().toLowerCase();
  // a comment that is alone in a <p> (inline in Markdown) -> treat the <p> as the marker
  const block = c => (c.parentNode !== root && c.parentNode.childNodes.length === 1) ? c.parentNode : c;

  comments.forEach(c => {
    if (word(c) === "pagebreak") {
      const d = document.createElement("div");
      d.className = "pdf-pagebreak";
      block(c).replaceWith(d);
    }
  });
  ["keep", "landscape"].forEach(kind => {
    comments.filter(c => word(c) === kind && c.isConnected).forEach(start => {
      const s = block(start);
      const end = comments.find(c => word(c) === "/" + kind && c.isConnected && block(c).parentNode === s.parentNode
                                && (s.compareDocumentPosition(block(c)) & Node.DOCUMENT_POSITION_FOLLOWING));
      if (!end) { console.warn("md2pdf: <!-- " + kind + " --> without matching <!-- /" + kind + " -->"); return; }
      const e = block(end);
      const wrap = document.createElement("div");
      wrap.className = kind === "keep" ? "pdf-keep" : "pdf-wide";
      s.parentNode.insertBefore(wrap, s);
      let n = s.nextSibling;
      while (n && n !== e) { const next = n.nextSibling; wrap.appendChild(n); n = next; }
      s.remove(); e.remove();
    });
  });

  // ---------- 5) table of contents ----------
  // Page numbers come from a first print: bin/md2pdf reads the page of every link target
  // (pdfinfo -dests) and sets window.MD2PDF_TOC = {"<heading id>": page} for the final print.
  const toc = document.getElementById("TOC");
  if (toc) {
    let pages = null;
    if (window.MD2PDF_TOC) {                         // destination names are percent-encoded
      pages = {};
      for (const [k, v] of Object.entries(window.MD2PDF_TOC)) {
        let key = k; try { key = decodeURIComponent(k); } catch (e) {}
        pages[key] = v;
      }
    }
    toc.querySelectorAll("a[href^='#']").forEach(a => {
      const id = decodeURIComponent(a.getAttribute("href").slice(1));
      const text = document.createElement("span"); text.className = "toc-text";
      while (a.firstChild) text.appendChild(a.firstChild);
      const dots = document.createElement("span"); dots.className = "toc-dots";
      const num = document.createElement("span"); num.className = "toc-page";
      num.textContent = pages ? (pages[id] || "") : "00";   // same width as the final numbers: identical pagination
      a.append(text, dots, num);
    });
    if (!C.tocPass) toc.classList.add("toc-no-pages");
  }

  // ---------- 6) fit ----------
  await Promise.all([...document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r; })));
  if (document.fonts) await document.fonts.ready;

  // cover page: fill exactly one page
  const cover = document.querySelector(".with-cover .title-block");
  if (cover) cover.style.height = (pageH - 6) + "px";

  document.querySelectorAll('[style*="overflow"]').forEach(el => { el.style.overflow = "visible"; });

  // tables / images: width only (they can flow over several pages)
  root.querySelectorAll("table, img, svg").forEach(el => {
    if (el.closest(".mermaid, .markdown-alert, .katex, .title-block")) return;
    const w = el.scrollWidth || el.getBoundingClientRect().width;
    if (w <= avail + 2) return;
    const box = el.closest(".pdf-wide") || el.closest('div[style*="overflow"]') || el;
    box.classList.add("pdf-wide");
    const inner = el.closest('div[style*="overflow"]') || el;
    if (w > wide) inner.style.zoom = (wide / w).toFixed(3);
    else if (w < wide * 0.97) inner.style.zoom = Math.min(1.35, wide * 0.98 / w).toFixed(3);  // landscape: use the full width
  });

  // mermaid diagrams: one page each, pick the orientation that shows them biggest.
  // Sizes come from the viewBox (plain CSS px), the result is set as width/height.
  root.querySelectorAll(".mermaid > svg").forEach(svg => {
    const vb = svg.viewBox && svg.viewBox.baseVal;
    const w = (vb && vb.width) || parseFloat(svg.getAttribute("width")) || svg.getBBox().width;
    const h = ((vb && vb.height) || parseFloat(svg.getAttribute("height")) || svg.getBBox().height) + 8;
    if (!w || !h) return;
    const forcedWide = !!svg.closest(".pdf-wide");
    const d = svg.parentNode;
    // section title + short intro just before the diagram, taken along if it goes landscape
    const lead = [];
    for (let p = d.previousElementSibling; p && lead.length < 4 && /^(P|H[1-6]|UL|OL|BLOCKQUOTE)$/.test(p.tagName);
         p = p.previousElementSibling) {
      lead.unshift(p);
      if (/^H[1-6]$/.test(p.tagName)) break;
    }
    if (!lead.length || !/^H[1-6]$/.test(lead[0].tagName)) lead.length = 0;
    const leadH = lead.length ? d.getBoundingClientRect().top - lead[0].getBoundingClientRect().top + 40 : 0;
    const zP = Math.min(1, avail / w, tallP / h);
    const zL = Math.min(1.35, wide * 0.98 / w, (tallL - leadH) / h);
    // stay portrait (scaled down) unless it would get really small and landscape is clearly bigger
    const useL = forcedWide || (zP < 0.7 && zL > zP * 1.2);
    const z = useL ? zL : zP;
    if (useL && !forcedWide) {
      const wrap = document.createElement("div");
      wrap.className = "pdf-wide";
      d.before(wrap);
      lead.forEach(n => wrap.appendChild(n));
      wrap.appendChild(d);
    }
    svg.removeAttribute("height");
    svg.style.width = (w * z).toFixed(1) + "px";
    svg.style.height = ((h - 8) * z).toFixed(1) + "px";
  });

  // display math wider than the page: scale it down
  root.querySelectorAll(".katex-display > .katex").forEach(k => {
    const w = k.scrollWidth;
    if (w > avail) k.style.zoom = (avail / w).toFixed(3);
  });

  document.documentElement.dataset.md2pdfDone = "1";
})();
