---
name: VeriGreen
description: Financial disclosure review in English, Vietnamese and Traditional Chinese (Hong Kong)
colors:
  bg: "#f6f7f5"
  surface: "#ffffff"
  surface-2: "#e5f0ea"
  fg: "#162d27"
  muted: "#53645d"
  accent: "#00634e"
  accent-fg: "#ffffff"
  line: "#d9dfdb"
  control: "#798a83"
typography:
  display:
    fontFamily: "Noto Serif, Georgia, serif"
    fontWeight: 600
    lineHeight: 1.16
  body:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    lineHeight: 1.5
rounded:
  sm: "0.125rem"
  md: "0.1875rem"
  lg: "0.25rem"
  xl: "0.25rem"
spacing:
  gap: "1rem"
  panel: "1.25rem"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-fg}"
    rounded: "{rounded.lg}"
    padding: "0.5rem 1rem"
---

# VeriGreen

## Overview

Keep the current financial editorial style. On Home, let the airport question lead. In the desk, lead with the selected instrument, the next task and a passage the analyst can inspect. [Home](screenshots/home-vi.png) · [Documents](screenshots/desk-vi.png) · [Mobile](screenshots/desk-vi-mobile.png) · [Dark mode](screenshots/desk-zh-dark.png). These references show the starting point for the [workflow specification](docs/ux/README.md).

## Colors

Use the semantic variables in [styles.css](src/styles.css). In dark mode, surface is `#192825`, text `#f1f7f4`, secondary text `#b0c6bd` and accent `#87e4bf`. Reserve accent for active navigation, source links and the primary action. Name a warning or error in words. A matched quotation uses ordinary text; a green check could be mistaken for a reviewer endorsement.

## Typography

Use Noto Serif for the T2 question (30/36/44 px across breakpoints), with Noto Serif TC first for `zh-HK`. Use IBM Plex Sans and system fallbacks for forms, lists and decisions. Preserve verbatim source language and punctuation. Use tabular numerals; keep signs, units and dates visible. Restrict monospaced IDs to technical details. At narrow widths wrap the full title, quote, ISIN or URL.

## Layout

- Home: 72rem maximum; single column below 48rem, otherwise two columns with the attributed illustration. Place the computed change after the two linked observations, never in a separate chart.
- Desk: at 64rem and above keep the 16rem navigation column; below that use the existing compact disclosure pattern. Show the active group and task even when collapsed. Use 16–20 px between related blocks and larger whitespace between tasks.
- Documents: preserve the title, publication date and action grid at 48rem and above. Place status under the title. On phones use reading order title → source/status → date → action. Separate rows with whitespace and hover/focus treatment. Add a single subtle separator only where wrapping makes a dense list hard to scan.
- Review: claim and decision alongside the source on wide screens. Stack claim → citation → assessment → save on phones. Keep the source accessible while editing. A sticky preview must yield to zoom, a short viewport or the onscreen keyboard.

## Elevation & Depth

Use a flat surface and a slightly darker navigation background. Keep overlays for focused edits, consent and destructive confirmation. Keep the current focus outline (2 px, 3 px offset) visible over both surfaces. Avoid repeated frames around metadata, quotes and actions.

## Shapes

Use the existing 2–4 px radius scale. Keep the T2 illustration rectangular. Use the active underline only for tabs and a visible border on fields. Display the four evidence dimensions as labelled values rather than a row of pills.

## Components

Reuse [Button, Field, Panel, Badge and Modal](src/components/ui/product.tsx). Give each task one primary action. Use a link for navigation, button for mutation, explicit disabled reason for unmet prerequisites, `aria-current` on the active destination, and native disclosure controls for detail. Retain tab keyboard semantics only for actual tab panels. Keep the [reader](src/components/product/reader.tsx) and [review form](src/components/product/reader-review.tsx) as shared interactions.

## Do's and Don'ts

Acceptance targets for changes: keyboard access and focus return, 44 px primary touch targets, 4.5:1 normal text contrast, 3:1 large text and essential control contrast, reduced motion, and reflow at 320 CSS px. Test visible labels in all three languages and both themes. Allow intrinsic scrolling inside a zoomed PDF, never across the whole desk. No hover-only evidence, automatically moving carousel, simulated progress, colour-only decision or untranslated status code in the main task.
