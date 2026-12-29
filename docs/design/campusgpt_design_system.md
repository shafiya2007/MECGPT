---
name: "CampusGPT — SHA College Design System"
description: "Dark-first royal-purple and midnight-indigo design system for CampusGPT, a bilingual (English and Tamil) AI college assistant and role-based academic portal for SHA College."
---

## Overview

CampusGPT is an AI-powered smart college assistant for **SHA College**, designed around a ChatGPT-inspired conversational core supported by role-based academic and administrative dashboards (Student, Faculty, HOD, and Admin). The visual direction is **Midnight Violet SaaS** — a deliberate dark-first theme anchored on deep plum-indigo surfaces (`#141123`, `#1C192C`, `#201D30`) with luminous royal-purple accents (`#7C3AED`, `#D2BBFF`) that feel calm, focused, and authoritative for long study sessions and high-trust personal data (attendance, internal marks, and fee ledgers).

Both light and dark themes are designed independently (never inverted) and meet **WCAG 2.2 Level AA** contrast across every text, surface, and status pair. Status signals always pair color with an icon and explicit text label (e.g., `Shortage` + warning icon). Decorative illustrations are omitted in favor of subtle tonal gradients and crisp **Lucide** icons.

## Colors

The palette pairs a deep midnight-indigo canvas with royal-violet interactive roles and high-legibility semantic status colors.

- **Primary & Primary Container:** Royal Violet (`#7C3AED` container, `#D2BBFF` dark-mode interactive foreground, `#630ED4` light-mode primary) drives primary CTAs, active navigation states, and AI focus indicators.
- **Secondary & Tertiary:** Soft Orchid (`#DDB7FF`) and Sky Cyan (`#7BD0FF`) differentiate study aids, source citations, and data-visualization series.
- **Neutral Surfaces:** Dark mode steps outward from `#0E0C1E` (recessed) → `#141123` (base canvas) → `#1C192C` (sidebar/low) → `#201D30` (cards/composer) → `#2B273B` (elevated popovers). Pure `#000000` is avoided to prevent text halation.
- **Semantic Status:** Emerald (`#4EDEA3` dark / `#006C49` light) for Present/Paid/Ready, Amber (`#FFB95F` dark / `#855300` light) for Shortage/Pending/Late, and Coral Red (`#FFB3AD` dark / `#B91A24` light) for Critical/Failed/Refused.

```yaml
colors:
  light:
    primary: "#630ED4"
    on-primary: "#FFFFFF"
    primary-container: "#7C3AED"
    on-primary-container: "#EDE0FF"
    secondary: "#8127CF"
    on-secondary: "#FFFFFF"
    secondary-container: "#9C48EA"
    on-secondary-container: "#FFFBFF"
    tertiary: "#005574"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#006E95"
    on-tertiary-container: "#CAEAFF"
    error: "#B91A24"
    on-error: "#FFFFFF"
    error-container: "#FFDAD7"
    on-error-container: "#930013"
    background: "#FDF8FF"
    on-background: "#1C192C"
    surface: "#FDF8FF"
    surface-dim: "#DDD6F1"
    surface-bright: "#FDF8FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F7F1FF"
    surface-container: "#F1EBFF"
    surface-container-high: "#EBE5FF"
    surface-container-highest: "#E6DFFA"
    on-surface: "#1C192C"
    surface-variant: "#E9DEF4"
    on-surface-variant: "#4A4455"
    outline: "#7B7487"
    outline-variant: "#CCC3D8"
    inverse-surface: "#312E42"
    inverse-on-surface: "#F4EEFF"
    inverse-primary: "#D2BBFF"
    success: "#006C49"
    on-success: "#FFFFFF"
    success-container: "#6FFBBE"
    on-success-container: "#002113"
    warning: "#855300"
    on-warning: "#FFFFFF"
    warning-container: "#FFDDB8"
    on-warning-container: "#2A1700"
  dark:
    primary: "#D2BBFF"
    on-primary: "#3F008E"
    primary-container: "#7C3AED"
    on-primary-container: "#EDE0FF"
    secondary: "#DDB7FF"
    on-secondary: "#490080"
    secondary-container: "#6F00BE"
    on-secondary-container: "#D6A9FF"
    tertiary: "#7BD0FF"
    on-tertiary: "#00354A"
    tertiary-container: "#006E95"
    on-tertiary-container: "#CAEAFF"
    error: "#FFB3AD"
    on-error: "#68000A"
    error-container: "#930013"
    on-error-container: "#FFDAD7"
    background: "#141123"
    on-background: "#E6DFFA"
    surface: "#141123"
    surface-dim: "#141123"
    surface-bright: "#3A374B"
    surface-container-lowest: "#0E0C1E"
    surface-container-low: "#1C192C"
    surface-container: "#201D30"
    surface-container-high: "#2B273B"
    surface-container-highest: "#363246"
    on-surface: "#E6DFFA"
    surface-variant: "#4A4455"
    on-surface-variant: "#CCC3D8"
    outline: "#958DA1"
    outline-variant: "#4A4455"
    inverse-surface: "#E6DFFA"
    inverse-on-surface: "#312E42"
    inverse-primary: "#732EE4"
    success: "#4EDEA3"
    on-success: "#003824"
    success-container: "#005236"
    on-success-container: "#6FFBBE"
    warning: "#FFB95F"
    on-warning: "#472A00"
    warning-container: "#653E00"
    on-warning-container: "#FFDDB8"
```

## Typography

**Plus Jakarta Sans** anchors all Latin headlines, UI controls, and body copy for crisp geometric legibility on both 360px mobile screens and 1440px+ admin monitors. **Noto Sans Tamil** renders all Tamil (`ta`) copy with dedicated taller line-height tokens (`1.65`–`1.75`) so Tamil vowel modifiers and stacked glyphs never clip when English and Tamil mix in the same chat bubble. **Source Code Pro** is used with `tabular-nums` for registration numbers, receipt IDs, marks, and attendance percentages.

Icons: Lucide

```yaml
typography:
  display-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.15px
  title-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.3px
  tamil-title-md:
    fontFamily: "Noto Sans Tamil"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  tamil-body-md:
    fontFamily: "Noto Sans Tamil"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 25px
    letterSpacing: 0px
  tamil-label-md:
    fontFamily: "Noto Sans Tamil"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
```

## Layout & Spacing

CampusGPT uses a **4px base spacing unit** across all components and page shells.
- **Desktop (`1024px`, `1440px`):** Persistent left sidebar (`260px` width) with role badge, primary navigation, and recent chat sessions, paired with a fluid main workspace (`max-w-3xl` centered reading column for AI Chat; `max-w-6xl` 12-column grid for dashboards).
- **Tablet (`768px`):** Collapsible navigation drawer + responsive 2-column dashboard grid.
- **Mobile (`360px`):** Single-column layout with a sticky top header, slide-over navigation drawer for secondary tools/chat history, and a fixed bottom tab bar (Chat, Dashboard, Academics, Search/More). Data tables automatically transform into stacked cards below `768px`.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  3xl: 48px
  sidebar-w: 260px
  page-pad: 24px
```

## Elevation & Depth

Hierarchy is expressed through **tonal surface layering** and subtle `1px` `outline-variant` borders rather than heavy drop shadows. In dark mode, deeper recessed containers (`surface-container-lowest`) house chat history and inputs, while cards and assistant responses sit on `surface-container` (`#201D30`), and active popovers or modals step up to `surface-container-high` (`#2B273B`) with crisp `outline-variant` borders.

## Shapes

Corners are friendly yet structured for an academic SaaS workspace: `12px` (`md`) for cards, source chips, and chat bubbles; `8px` (`DEFAULT`) for buttons and inputs; `16px` (`lg`) for the chat composer and modals; and `9999px` (`full`) for follow-up chips, status pills, and avatars.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp and functional, respecting `prefers-reduced-motion: reduce` (where all durations collapse to `0ms` and transforms are disabled). Small interactive state changes land in `150ms`, panel and drawer transitions take `250ms`, and modal/waveform entries take `400ms`. Only `transform`, `opacity`, and `color` are animated.

```yaml
motion:
  micro:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  panel:
    duration: 250ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  emphasis:
    duration: 400ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone:** Clear, trustworthy, concise, and respectful of student privacy. Never guess or fabricate college policy; when records are absent, use the distinct `Not found in college records` state with an actionable office/HOD contact.
- **Bilingual Parity:** English and Tamil (`தமிழ்`) coexist seamlessly; mixed-language queries are answered in the user's chosen or detected language without layout shifts.
- **Demo Transparency:** Every fictional record from the demo pack carries an explicit `DEMO` badge until replaced by live college data.
- **Action Labels:** Use specific verb-object phrases (`Mark Attendance`, `Download Receipt`, `Upload Syllabus PDF`) rather than generic `Submit` or `OK`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
