# CampusGPT — Design Brief & Architecture (SHA College)

> **Status:** Baseline Design Specification (v1.0) · **Grounded in:** `CampusGPT_SRS_v1.0.pdf` · **Demo Data:** Marked `DEMO` throughout

---

## One-Page Design Brief

**Product:** CampusGPT is an AI-powered smart college assistant for **SHA College** (`DEMO` dataset: *Demo Institute of Technology*, Department of Computer Science & Engineering, III CSE-A). Its hero experience is a ChatGPT-style bilingual conversational assistant (English + Tamil) backed by verified college documents (RAG via `pgvector`) and Row-Level Security (RLS) personal records.

**Core Design Goals:**
1. **AI Chat is the Hero:** Every authenticated user lands in the conversational workspace and can reach any factual answer in ≤ 3 clicks or 1 search.
2. **High-Trust Personal Data:** Attendance, internal marks, leave records, and fee ledgers are clearly scoped by role, never leaked across users, and never rely on color alone (e.g., `Shortage` always pairs amber/red with a warning icon and text).
3. **Dark-First Midnight Violet Aesthetic:** Deep plum-indigo surfaces (`#141123` → `#201D30`) paired with royal-purple (`#7C3AED` / `#D2BBFF`) accents reduce eye strain during study sessions while maintaining WCAG 2.2 AA contrast.
4. **Bilingual & Multi-Device:** Seamless English and Tamil (`Noto Sans Tamil` with dedicated line-height) across `360px`, `768px`, `1024px`, and `1440px` breakpoints.

**Flagged Brand Assumptions (per OI-01 / SRS Section 8.3):**
- *Assumption 1:* Official SHA College logo and crest are not yet supplied; a geometric monogram (`SHA`) in royal violet is used as a placeholder.
- *Assumption 2:* Official brand hexes are not yet finalized; a dark-first Midnight Violet palette (`#7C3AED` / `#141123`) is proposed for approval.
- *Assumption 3:* Demo pack (`csv/` — 6 students, 6 faculty, 7 subjects, III CSE-A) is used for all sample values and labeled `DEMO`.

---

## A. Design System Tokens

### A1. Color Tokens (WCAG 2.2 AA Verified)

| Role | Light Mode | Dark Mode (Primary) | Rationale |
| :--- | :--- | :--- | :--- |
| `background` / `surface` | `#FDF8FF` | `#141123` | Deep midnight plum avoids `#000000` halation while keeping 13.5:1+ contrast with `#E6DFFA`. |
| `surface-container` | `#F1EBFF` | `#201D30` | Separates cards and assistant bubbles without heavy drop shadows. |
| `primary` | `#630ED4` | `#D2BBFF` | High-contrast royal violet interactive foreground for links and active states. |
| `primary-container` | `#7C3AED` | `#7C3AED` | Brand anchor for primary CTAs and user chat bubbles (`#EDE0FF` text). |
| `secondary` | `#8127CF` | `#DDB7FF` | Differentiates study-assistant actions and secondary badges. |
| `tertiary` | `#005574` | `#7BD0FF` | Crisp sky-cyan accent for source citation chips and chart series. |
| `success` | `#006C49` | `#4EDEA3` | Conveys Present, Paid, and Indexed Ready states alongside a check icon. |
| `warning` | `#855300` | `#FFB95F` | Signals Attendance Shortage (65–74% / <75%) and Pending fees with an alert icon. |
| `error` (danger) | `#B91A24` | `#FFB3AD` | Highlights failed indexing, overdue penalties, and permission refusals. |
| `on-surface` (text-primary) | `#1C192C` | `#E6DFFA` | Primary reading text exceeding 4.5:1 AA across all surface tiers. |
| `on-surface-variant` (text-secondary) | `#4A4455` | `#CCC3D8` | Secondary metadata, timestamps, and table headers. |
| `outline-variant` (border) | `#CCC3D8` | `#4A4455` | Subtle 1px structural dividers and card hairlines. |

### A2. Typography, Spacing, Shapes & Motion

- **Latin:** `Plus Jakarta Sans` (`36px` display → `11px` micro-label); **Tamil:** `Noto Sans Tamil` (`lineHeight: 25px` at `14px` body, `28px` at `16px` title so Tamil vowel glyphs never clip). **Mono:** `Source Code Pro` (`tabular-nums`) for reg. nos., marks, and receipts.
- **Spacing:** `4px` base (`4, 8, 12, 16, 24, 32, 48px`). **Icons:** `Lucide`. **Radius:** `4px` sm, `8px` default, `12px` md, `16px` lg, `9999px` pill.
- **Motion:** `150ms` micro-interactions, `250ms` panels/drawers, `400ms` emphasis/waveforms; collapses to `0ms` under `prefers-reduced-motion: reduce`.

---

## B. Information Architecture & Sitemap

- **Desktop (`≥ 1024px`):** Persistent `260px` left sidebar with role switcher/badge, primary nav, and chat session history.
- **Mobile (`< 768px`):** Fixed bottom tab bar (4 core tabs: Chat, Dashboard, Academics/Work, Search) + slide-over drawer for secondary views and chat history.

| Screen | Guest | Student | Faculty | HOD | Admin | Rationale |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| 1. Login & Role Selection | ✓ | ✓ | ✓ | ✓ | ✓ | Single entry point with college email + demo role selector (`DEMO`). |
| 2. AI Chat Home | Public only | ✓ | ✓ | ✓ | ✓ | Hero workspace; RAG + RLS-filtered structured answers. |
| 3. Student Dashboard | — | ✓ | — | — | — | Glanceable attendance rings, exams, fees, deadlines. |
| 4. Student Academics | — | ✓ | — | — | — | Timetable, unit syllabus, notes, previous papers, marks. |
| 5. Student Profile | — | ✓ | Advisees | Dept | ✓ | Personal details, leave requests, and fee ledger with receipts. |
| 6. Faculty Dashboard | — | — | ✓ | ✓ | — | Today's classes, period attendance grid, marks entry, announcements. |
| 7. HOD Dashboard | — | — | — | ✓ | — | Dept KPIs, faculty workload, class attendance heatmap, condonation. |
| 8. Admin Dashboard | — | — | — | — | ✓ | Users, CSV import, document indexing, fee editor, audit log. |
| 9. Events & History | Public | ✓ | ✓ | ✓ | ✓ | Campus timeline, photo gallery, and student achievements. |
| 10. Global Search Results | Public | ✓ | ✓ | ✓ | ✓ | Permission-filtered search across English and Tamil content. |
| 11. Settings | — | ✓ | ✓ | ✓ | ✓ | Theme (Light/Dark/System), Language (EN/TA), Voice, Notifications. |

---

## C. Screen Inventory (All 11 Screens)

| # | Screen | Layout & Primary Action | Empty State | Loading Skeleton | Error State | Permission-Denied |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Login & Role Selection** | Centered card; **Sign In** (`DEMO` quick-role pills in dev). | N/A | Button spinner + disabled inputs. | Inline field error + 15-min lockout notice after 5 fails. | Domain restriction message. |
| 2 | **AI Chat Home** | Left history sidebar + central thread + sticky voice composer; **Send Prompt**. | Welcome prompt starters (EN/TA) + role-relevant chips. | 3-dot typing indicator + shimmering source pill. | 503 service banner; prompt preserved in composer. | `PermissionLock` card explaining RLS boundary. |
| 3 | **Student Dashboard** | 12-col grid: Attendance rings, Exams, Fees, Deadlines; **Ask AI about Attendance**. | "No classes recorded yet" (never shows 0%). | Pulsing ring & card skeletons. | Retry banner per widget. | Redirects non-students to their own dashboard. |
| 4 | **Student Academics** | Tabbed view (Timetable, Syllabus, Notes, Papers, Marks); **Download / Open**. | "No notes uploaded for this unit yet." | Table/card row skeletons. | File download retry toast. | Hides other students' marks via RLS. |
| 5 | **Student Profile** | Header card + Leave & Fee Ledger tabs; **Apply for Leave**. | "No leave requests filed." | Ledger row skeletons. | Overlap-date validation banner. | Read-only for students; hidden from other students. |
| 6 | **Faculty Dashboard** | Today's classes + Period attendance grid + Marks entry; **Save Attendance**. | "No classes scheduled today." | Grid row skeletons. | 7-day edit window lock → "Request HOD Approval". | Blocks unassigned subjects/sections. |
| 7 | **HOD Dashboard** | KPI row + Faculty workload + Attendance heatmap; **Approve Condonation**. | "No pending condonation requests." | Heatmap cell skeletons. | Sync retry banner. | Scoped strictly to HOD's own department. |
| 8 | **Admin Dashboard** | Tabbed console (Users, Docs/RAG, Fees, Events, Audit); **Upload Document**. | "No documents queued." | Indexing status row skeletons. | "Needs OCR" / "Failed" badge with reason. | Admin-only; chat content blocked without support ticket. |
| 9 | **Events & History** | Filterable timeline + photo grid + achievements; **Register / View Details**. | "No upcoming events." | Timeline card skeletons. | Image fallback placeholder. | Draft/cancelled events hidden from students. |
| 10 | **Global Search** | Grouped result tabs (Students, Faculty, Notes, Notices, Events); **Open Result**. | "No matching records in English or Tamil." | Result list skeletons. | Query timeout retry. | Filtered pre-render; zero unauthorized rows shown. |
| 11 | **Settings** | Grouped preference cards (Theme, EN/TA, Voice, Alerts); **Save Preferences**. | N/A | Toggle skeletons. | "Voice unsupported in this browser" notice. | Non-mutable fee/exam alerts locked on. |

---

## D. AI Chat Specifics

- **Streaming & Typing Indicator:** Responses stream token-by-token; a 3-dot animated indicator appears within `2s` while awaiting the first token.
- **Sources Row:** Every factual or structured answer renders a `Sources` row of clickable `SourceCard` chips (`title`, `id`, `updated_at`) that open the source PDF/notice drawer.
- **Not-Found State:** When `not_found: true`, renders a dedicated amber-bordered `NotFoundState` card ("Not found in college records") with a suggested contact (Class Advisor, HOD, or Accounts Office) — never styled as a normal answer.
- **Permission-Gated Refusal:** Renders a `PermissionLock` card with a lock icon and one-line explanation without confirming whether another user's record exists.
- **Voice Input & Output:** Mic button triggers Web Speech API (`en-IN` / `ta-IN`) with an active waveform; dictated text populates the composer for user editing before sending. Each answer includes a **Read Aloud** toggle.
- **Bilingual Mixing:** English and Tamil (`Noto Sans Tamil`) share a unified chat bubble without clipping or line-height collisions.

---

## E & F. Responsive, Theming & Accessibility

- **Breakpoints:** Tested at `360px` (mobile), `768px` (tablet), `1024px` (laptop), and `1440px` (desktop). All data tables collapse into stacked cards below `768px`.
- **Keyboard & ARIA:** Full tab order, `2px` visible `primary` focus rings, `aria-label` on all icon-only buttons, and `prefers-reduced-motion` support.
- **Non-Color Signals:** Attendance `< 75%` always shows `[Warning Icon] Shortage`, never red/amber color alone.

---

## G. Component Handoff Inventory

Core components mapped to `tailwind.config.js` tokens:
`Button` (primary, secondary, ghost, danger), `Card` (metric, surface, interactive), `Chip` (filter, follow-up, status), `Table` (responsive → stacked cards `<768px`), `ChatBubble` (user, assistant, streaming), `SourceCard` (document, record, notice), `AttendanceRing` (SVG progress + `Shortage` badge), `FeeLedgerRow` (tabular amounts + receipt CTA), `EmptyState`, `NotFoundState`, and `PermissionLock`.
