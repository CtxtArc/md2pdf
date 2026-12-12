# md2pdf demo

This file shows what md2pdf does with a plain GitHub-flavoured Markdown file.
Compile it with:

```bash
md2pdf --sign examples/demo.md
```

## Text, code and tables

Regular **Markdown** with `inline code`, [links](https://github.com/CtxtArc/md2pdf) and lists:

- headings, lists, quotes and tables look like on GitHub
- code blocks keep their monospace font
- HTML comments drive the page layout (see below)

| Marker | Effect |
|---|---|
| `<!-- pagebreak -->` | start a new page |
| `<!-- keep -->` … `<!-- /keep -->` | keep the content on one page |
| `<!-- landscape -->` … `<!-- /landscape -->` | put the content on landscape pages |

> Markers are HTML comments, so they stay invisible on GitHub.

## Mermaid diagrams

A sequence diagram:

```mermaid
sequenceDiagram
    participant C as Client
    participant R as Resolver
    participant A as Authoritative server
    C->>R: Q: www.example.org. A (RD)
    R->>A: Q: www.example.org. A
    A->>R: AN: www.example.org. 300 A 93.184.215.14 (AA)
    R->>C: AN: www.example.org. 300 A 93.184.215.14 (RA)
    Note over C,R: answer from a resolver: RA, no AA
```

A flowchart:

```mermaid
flowchart LR
    md[README.md] --> pandoc[pandoc<br>GFM to HTML]
    pandoc --> html[HTML + CSS + fit.js]
    html --> mmd{mermaid<br>blocks?}
    mmd -- yes --> render[render to SVG]
    mmd -- no --> layout
    render --> layout[markers + auto-fit]
    layout --> chrome[headless Chromium]
    chrome --> pdf[(PDF)]
```

<!-- landscape -->

## Wide content

Content wider than a portrait page goes on a landscape page by itself, and each diagram is
scaled to fit on a single page. You can also force landscape with the `landscape` marker, as done for this section:

```mermaid
gantt
    dateFormat YYYY-MM-DD
    title Project plan
    section Design
    Requirements      :a1, 2026-01-05, 10d
    Architecture      :a2, after a1, 12d
    section Build
    Core              :b1, after a2, 20d
    Mermaid support   :b2, after b1, 8d
    Installer         :b3, after b2, 6d
    section Release
    Tests and docs    :c1, after b3, 7d
    v1.0.0            :milestone, after c1, 0d
```

<!-- /landscape -->
