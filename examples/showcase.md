---
title: md2pdf feature showcase
subtitle: Themes, math, diagrams and code in one PDF
author: [Jane Doe, CtxtArc]
organization: md2pdf project
date: today
abstract: |
  This document exercises every feature of md2pdf: the title page, the table of contents,
  GitHub alerts, $\LaTeX$ math, syntax-highlighted code, tables, figures and mermaid diagrams.
  Compile it with any theme to compare them.
md2pdf:
  toc: true
  toc-depth: 2
---

# Introduction

md2pdf turns a GitHub-flavoured Markdown file into a PDF that looks like the rendered page
on GitHub, or like one of the other themes. Everything here is plain Markdown, so the file
also reads well on GitHub itself.[^gh]

[^gh]: Layout markers are HTML comments, which GitHub doesn't display.

> [!NOTE]
> Front-matter settings go in an `md2pdf:` block; the command line overrides them.

> [!TIP]
> Run `md2pdf --watch` while you write: the PDF is rebuilt every time you save.

> [!WARNING]
> Mermaid 9 doesn't accept every character in flowchart labels.

## Text and lists

Regular paragraphs with **bold**, *italic*, ~~strikethrough~~, `inline code` and
[links](https://github.com/CtxtArc/md2pdf). Lists nest as expected:

1. Write Markdown
2. Pick a theme
   - `github` or `github-dark`
   - `academic`, `minimal` or `report`
3. Compile

- [x] Cover page and table of contents
- [x] Math and diagrams
- [ ] World domination

## Tables

| Theme | Font | Best for |
|---|---|---|
| github | system sans-serif | READMEs, notes |
| github-dark | system sans-serif | reading on screen |
| academic | serif | reports, papers |
| minimal | sans-serif | handouts |
| report | sans-serif | deliverables with a cover |

# Mathematics

Inline math sits in the text: the energy of a photon is $E = h\nu$, and a damped oscillator
follows $x(t) = A e^{-\gamma t}\cos(\omega t + \varphi)$. Display math gets its own line:

$$
\int_{-\infty}^{+\infty} e^{-x^2}\,dx = \sqrt{\pi}
\qquad
\sum_{n=1}^{\infty} \frac{1}{n^2} = \frac{\pi^2}{6}
$$

GitHub's fenced syntax works too:

```math
\mathbf{A} = \begin{pmatrix} a_{11} & a_{12} \\ a_{21} & a_{22} \end{pmatrix},
\qquad \det \mathbf{A} = a_{11}a_{22} - a_{12}a_{21}
```

Prices like $5 and $10 stay plain text.

![A damped oscillation](img/damped-wave.png)

> [!IMPORTANT]
> A display formula wider than the page is scaled down to fit.

# Code

```python
from dataclasses import dataclass

@dataclass
class Packet:
    """A DNS packet header (RFC 1035)."""
    id: int
    flags: int = 0x0100      # RD set

    def is_response(self) -> bool:
        return bool(self.flags & 0x8000)
```

```c
#include <stdint.h>
// toggle the user LED on an STM32F103 (GPIOA pin 5)
static inline void led_toggle(void) {
    GPIOA->ODR ^= (1u << 5);
}
```

```bash
md2pdf --theme report --toc notes/*.md -o notes.pdf
```

# Diagrams

```mermaid
sequenceDiagram
    participant C as Client
    participant R as Resolver
    participant A as Authoritative server
    C->>R: www.example.org. A (RD)
    R->>A: www.example.org. A
    A->>R: 300 A 93.184.215.14 (AA)
    R->>C: 300 A 93.184.215.14 (RA)
```

```mermaid
flowchart LR
    md[Markdown] --> pandoc[pandoc]
    pandoc --> page[HTML + theme]
    page --> chrome[Chromium]
    chrome --> pdf[(PDF)]
```

> [!CAUTION]
> Diagrams too wide for a portrait page go on a landscape page.
