---
name: Origen
defaultTheme: dark
description: "Tiempo profundo: mineral paper, vegetal ink and a quiet celestial landscape."
colors:
  paper: "#f5f7f2"
  ink: "#233d35"
  muted: "#57675e"
  line: "#cbd4c8"
  accent: "#70513d"
  green: "#285d48"
  soft: "#e9eee5"
  cosmic: "#56536d"
  white: "#ffffff"
typography:
  display:
    fontFamily: '"Bodoni Moda", Georgia, serif'
    fontSize: "96px"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "0"
  headline:
    fontFamily: '"Bodoni Moda", Georgia, serif'
    fontSize: "52px"
    fontWeight: 500
    lineHeight: 1.25
  title:
    fontFamily: '"Bodoni Moda", Georgia, serif'
    fontSize: "30px"
    fontWeight: 500
    lineHeight: 1.25
  body:
    fontFamily: '"Manrope", sans-serif'
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.8
    letterSpacing: "0"
  label:
    fontFamily: '"Manrope", sans-serif'
    fontSize: "13px"
    fontWeight: 600
rounded:
  control: "4px"
spacing:
  compact: "8px"
  control-gap: "12px"
  inset: "16px"
  section-gap: "24px"
  wide: "40px"
components:
  button-primary:
    backgroundColor: "{colors.green}"
    textColor: "{colors.white}"
    rounded: "{rounded.control}"
    padding: "12px 22px"
  button-primary-hover:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "12px 22px"
  button-icon:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    width: "44px"
    height: "44px"
  input:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "10px 12px"
---

# Design System: Origen

## Overview

**Creative North Star: "Tiempo profundo"**

Mineral paper, vegetal ink and a natural celestial photograph place current events in a wider landscape. High-contrast serif titles bring contemplation; clear sans-serif reading and controls keep the interface practical.

This records the completed replacement world, not a catalog seed. The public and admin surfaces share materials while retaining open editorial layouts and denser operational structures. Preserve Origen's brand, existing copy and functions. Implementation in [src/app/globals.scss](src/app/globals.scss), supported by the homepage, feed and shared layout, is authoritative over the brief.

**Key Characteristics:**
- Open editorial surfaces divided by fine rules.
- Expressive serif titles with restrained sans-serif reading and controls.
- Natural imagery, mineral accents and conventional admin controls.

Verification context supplied with this documentation: rendering reviewed at widths (320, 390, 768 and 1440px) across five routes, with no overflow, console JavaScript errors or duplicate h1 elements reported. Independent finish review: ship on accessible surfaces. Private data and an actual published article were not fully verified. Six pre-existing typecheck errors in [src/lib/supabase.ts](src/lib/supabase.ts) are unrelated and remain unresolved. This documentation pass does not repeat those reviews. The existing dev server remains at http://127.0.0.1:3100.

## Colors

The frontmatter records the light mineral palette. Dark is the default theme: deep vegetal surfaces, pale mineral text and restrained cosmic accents. Both variants use the same semantic SCSS custom properties; never hardcode light surfaces in shared components.

- **Primary / green:** topic links, actions, statistics, summary text and icon accents.
- **Secondary / accent:** earth-toned link hover, text links and the wordmark dot.
- **Tertiary / cosmic:** focus outlines and the empty-state illustration.
- **Neutral / paper, ink:** page ground and primary text; ink also darkens primary actions on hover.
- **Neutral / muted, line, soft, white:** secondary text, fine dividers, quiet grouped surfaces and field/action contrast respectively.

The masthead keeps its photographic base and light text in both themes. Alerts, fields, selections, scrollbars and table hover states have theme-specific semantic tokens. Buttons use `--button-bg`, `--button-ink` and `--button-hover`, independently of the reading colors. Sidecar tonal ramps are synthesized preview aids only, not additional implemented application tokens.

## Themes

- Start in dark mode, regardless of the operating-system preference. The root document ships with `data-theme="dark"` and `color-scheme: dark`.
- The header's sun/moon icon button switches themes. Its stable accessible name is "Modo oscuro", `aria-pressed` describes whether dark mode is enabled, and its tooltip names the next action.
- Persist explicit choices under `origen-theme` in local storage and restore them before the first paint. If storage is unavailable or invalid, start dark; the switch still works without persistence.
- Synchronize preferences between tabs. Clearing the preference restores the dark default.
- Dark base palette: paper `#101b18`, ink `#e1e9de`, muted `#a8b8ac`, line `#354a40`, green `#a5c4a0`, soft `#1a2a23`, cosmic `#beb8d0`, accent `#d4b28b`.
- Preserve the 44px square control. At widths up to 640px, keep the brand and theme button on the first header row and navigation on the second.

## Typography

**Display Font:** Bodoni Moda, with Georgia and serif fallbacks.
**Body / Control Font:** Manrope, with a sans-serif fallback. No separate mono family.

Fonts are self-hosted with SCSS-owned `@font-face`, normal style and `font-display: swap`; the variable weight ranges are Bodoni Moda (400-900) and Manrope (200-800), not separate static-weight files. Static source references actually loaded by SCSS:
- [assets/fonts/bodoni-moda-latin.woff2](assets/fonts/bodoni-moda-latin.woff2)
- [assets/fonts/manrope-latin.woff2](assets/fonts/manrope-latin.woff2)

The Latin-ext counterparts also exist in the same directory but are not referenced by the current font-face declarations. Do not describe this as `next/font` or remote font loading.

- **Display:** homepage brand title; desktop role in frontmatter, stepped down at the documented breakpoints.
- **Headline:** page titles; smaller screens use (36px). General headings are balanced, medium weight, with line-height (1.25).
- **Title:** feed titles; mobile (26px). Section headings use Bodoni Moda (32px, weight 400), then (28px) on mobile.
- **Body:** base reading role in frontmatter; feed summaries (15px, maximum 68ch). Article text uses (17px, line-height 1.95), then (16px) on mobile.
- **Article hierarchy:** serif h2 (30px, then 28px); sans-serif h3 (21px). Answer summary (20px, line-height 1.8), then (18px).
- **Labels:** controls use the label role; navigation is regular (13px, then 12px), metadata generally (12px). Letter spacing stays zero; admin numerals are tabular.

**The Two Voices Rule.** Use Bodoni Moda for editorial identity and titles; use Manrope for reading, metadata and operational controls.

## Layout

The outer shell is centered (maximum 1280px including gutters). Main sections use the available width minus two gutters, capped at (1200px); the masthead alone spans the full width. Article reading is capped at (740px), login at (460px). Spacing repeats compact control gaps and generous ruled section intervals rather than a decorative card grid.

| Width condition | Implemented changes |
| --- | --- |
| Above 900px | Gutters (40px); masthead minimum height (470px); brand display uses the frontmatter role; feed columns (170px + remaining width), gap (40px). |
| At most 900px | Gutters (28px); masthead minimum height (440px); brand title (80px); feed metadata column (130px), gap (28px). |
| At most 640px | Gutters (20px); header minimum height (82px); masthead minimum height (420px), title (68px). Feed becomes one column with wrapping horizontal metadata. Footer becomes two columns with full-width brand; statistics become two columns instead of four. |
| At most 360px | Header wraps and centers; masthead title (56px); topic gaps tighten; empty-state icon is hidden. |

These are inclusive `max-width` breakpoints, not device categories or viewport-scaled type. Long page headings, article paragraphs and sources wrap; tables scroll inside their own horizontal wrapper.

## Elevation & Depth

No box shadows are implemented. Depth comes from the masthead photograph and overlay, soft tonal bands, white fields and fine borders. The image is [public/images/origen-aurora.jpg](public/images/origen-aurora.jpg); [its provenance sidecar](public/images/origen-aurora.jpg.json) records Unsplash origin, non-generated status and decorative nature/sky use, not a news event.

The masthead reveals once through a clipped lower edge (8% to 0; 900ms; cubic-bezier(0.16, 1, 0.3, 1)), only under `prefers-reduced-motion: no-preference`. Other documented controls change color without an implemented transition.

**The Flat Surface Rule.** Establish hierarchy with space, lines and tonal changes rather than invented elevation.

## Shapes

Editorial sections, feed rows and the empty-state band are unrounded. Buttons, fields and alerts use the small control radius from the frontmatter; the status dot is circular. The organic character comes from imagery and orbital iconography, not rounded floating containers. Borders are thin (1px).

## Components

### Buttons
Primary actions are solid green, with white text, a matching border and minimum height (48px). Hover changes fill and border to ink. Secondary actions are transparent with a line-colored border; hover uses soft ground and a green border. Icon actions are square, using the frontmatter dimensions, with the same secondary hover treatment. Text-action gaps are compact (8px).

Keyboard focus uses a cosmic outline (2px, offset 5px). Disabled buttons use reduced opacity (0.55) and a not-allowed cursor; hover styles exclude disabled buttons. Lucide icons are used by the implemented components, not text glyph substitutes.

### Inputs / Fields
White fields have line-colored borders, green carets, minimum height (48px) and muted placeholders. Labels are semibold. Textareas resize vertically from minimum height (160px); checkbox and radio controls are native with green accent (18px). Focus uses the shared outline. Alerts have red text on pale red ground with padding (12px 16px); no additional field-error or disabled-field appearance is established here.

### Navigation
The header pairs the serif wordmark and orbital icon with wrapping text links. Header and topic links have minimum height (44px); footer links (36px). Hover uses the earth accent. Small screens hide only the header links' decorative arrows, not their labels. The skip link becomes visible on focus. Pagination uses ordinary previous/next links and arrow icons; the feed remains navigable without JavaScript.

### Feed / Empty State
Publications are semantic list rows with a metadata rail, serif linked title, directional icon and muted summary. Fine top borders and generous vertical padding (36px) replace cards. The empty state is a soft, ruled band with an orbital icon, title and existing copy; its icon contracts on mobile and disappears at the narrowest breakpoint. No chip or decorative card primitive is established.

### Article / Editorial Reading
The shared page header uses breadcrumbs, dates and a serif title. The narrow reading column supports an answer-summary band, soft disclosure, section sources and a ruled source list. Sources wrap rather than overflow. These are source-evidenced styles, not a claim that a real published article was rendered during review.

### Administration
Login, action controls, statistics, data tables and review forms retain conventional operational structure. Statistics use four columns, green tabular values (28px) and muted labels; mobile uses two columns. Tables have collapsed borders, soft green-text headers, ruled cells with padding (16px), tabular numerals and a subtle row hover. Horizontal overflow belongs to the table wrapper. Toolbar forms wrap; review forms stack and textareas remain resizable. Private-data rendering and authenticated workflows are not certified by the accessible-surface review.

## Do's and Don'ts

### Do:
- **Do** preserve Origen's existing brand, copy and functions across public and admin surfaces.
- **Do** retain the serif/sans role split and SCSS-owned local font loading.
- **Do** use open ruled layouts for editorial content and conventional controls for administration.
- **Do** preserve visible keyboard focus, reduced-motion handling and local table scrolling.

### Don't:
- **Don't** turn editorial sections into floating cards or add unsupported shadows.
- **Don't** replace the implemented breakpoint steps with viewport-scaled typography.
- **Don't** present synthesized preview ramps, unverified data states or unused font files as shipped application behavior.

Not canonized or repaired: any eyebrow/kicker styling carried by the stylesheet is not a reusable house rule. No application changes were authorized; the pre-existing typecheck failures and unverified private/article states remain outside this documentation pass.