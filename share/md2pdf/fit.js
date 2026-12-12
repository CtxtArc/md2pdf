// Runs in Chrome before printing.
// 0) ```mermaid blocks are rendered to SVG (when mermaid is embedded).
// 1) Layout markers written as HTML comments in the Markdown (invisible on GitHub):
//      <!-- pagebreak -->                    start a new page here
//      <!-- keep --> ... <!-- /keep -->      keep everything in between on one page
//      <!-- landscape --> ... <!-- /landscape -->   put the content in between on landscape pages
// 2) Anything still wider than the page goes on a landscape page, scaled down if needed.
//    Diagrams taller than a page are scaled down to fit one page.
(async function () {
  const root = document.querySelector(".markdown-body");

  // ---------- 0) mermaid ----------
  const blocks = [...root.querySelectorAll("pre.mermaid")];
  if (blocks.length) {
    if (!window.mermaid) {
      console.error("md2pdf: mermaid not loaded, diagrams left as code");
    } else {
      const nodes = blocks.map(pre => {
        const d = document.createElement("div");
        d.className = "mermaid";
        d.textContent = pre.textContent;            // decoded source (&gt; -> >)
        pre.replaceWith(d);
        return d;
      });
      const noMax = { useMaxWidth: false };
      mermaid.initialize({
        startOnLoad: false, theme: "default", securityLevel: "loose",
        fontFamily: '-apple-system, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif',
        flowchart: noMax, sequence: { ...noMax, mirrorActors: false }, gantt: noMax, class: noMax,
        state: noMax, er: noMax, pie: noMax, journey: noMax, requirement: noMax, gitGraph: noMax,
      });
      // mermaid measures HTML labels with getBoundingClientRect, which includes the page zoom
      // (html { zoom: .75 } in the CSS) -> boxes 25% too small. Render unzoomed, then restore.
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

  // ---------- 1) markers ----------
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
    const starts = comments.filter(c => word(c) === kind && c.isConnected);
    starts.forEach(start => {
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

  // ---------- 2) auto-landscape / fit ----------
  // page boxes in layout px, derived from the portrait content width (A4, margins from github-print.css)
  const avail = root.clientWidth;
  const px = avail / (210 - 26);                       // layout px per mm
  const wide = px * (297 - 24);                        // landscape content width
  const tallP = px * (297 - 30) * 0.96;                   // portrait content height
  const tallL = px * (210 - 24) * 0.96;                   // landscape content height
  document.querySelectorAll('[style*="overflow"]').forEach(el => { el.style.overflow = "visible"; });

  // tables / images: width only (they can flow over several pages)
  root.querySelectorAll("table, img, svg:not(.mermaid svg)").forEach(el => {
    if (el.closest(".mermaid")) return;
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
})();
