# Personal Notes: Product & Technical Plan

> A OneNote-style notes app, mainly for **personal use**, with a full-featured canvas page and a polished modern design. It can also turn your notes into **mind maps, graphs, timelines, task boards and flashcards**. You sign in with your Gmail, and notes sync **within seconds** between your **Windows laptop** and your **Android phone**, **end-to-end encrypted**. Sharing notebooks with other people is planned for later and needs a new design without a live channel (v8). It uses only a free Google service (Google Drive); there is no server of your own to host and nothing to pay for.
>
> **Status:** Phase 1 in progress; Google setup under way · **Version:** 8 (Drive-only) · **Updated:** 2026-12-31
>
> **Version 8 change:** Firebase is no longer used. Sync goes through Google Drive alone, so changes reach your other device in about 5–10 seconds instead of under a second. Sections that still mention Firebase, the live channel or live co-editing (§9.1–9.4, §9.9, §10.7, §11.4, Phase 4) describe the version-7 design and are kept for reference; where they disagree, this note and §9.0 win.

### Confirmed decisions
| Decision | Choice |
|---|---|
| Who uses it | Mainly you, plus people you choose to share notebooks with (they install the app and sign in with their own Google account) |
| Hosting | **No server of your own**, no website, no app stores. Uses one free Google service, **Google Drive** (hidden `appDataFolder`). Nothing to deploy or maintain |
| Sync account | **Google**: Gmail sign-in (Google Identity Services in the browser, native Google Play services sign-in on Android); **Google Drive** for all sync |
| Sync speed | **Within seconds**: about 5–10 s when both devices are online with the app open (save ~2 s after an edit, check every 5 s) |
| Sharing | **Share notebooks** by email as Viewer or Editor; **live co-editing** with cursors, presence and comments; still end-to-end encrypted |
| Devices | **Windows laptop + Android phone** |
| End-to-end encryption | **Yes, from day one.** Google can't read your notes |
| Page style | **Full-featured canvas** (OneNote-style free placement, images, ink) with a **premium, modern ("calm futuristic") design** |
| Knowledge features | **Mind maps** built from your notes, plus graph view, timeline, calendar, task board, flashcards, insights and slides. All on-device; AI is optional and off by default |
| Cost | **$0, guaranteed.** No billing account or credit card is ever added anywhere, so nothing can be charged. Free limits are hard stops, not bills ([§18](#18-cost)) |

---

## Table of contents

1. [Overview](#1-overview)
2. [Goals and non-goals](#2-goals-and-non-goals)
3. [Feature list](#3-feature-list)
4. [Design system and visual direction](#4-design-system-and-visual-direction)
5. [The page: a full-featured canvas](#5-the-page-a-full-featured-canvas)
6. [Knowledge and visualization (mind maps and more)](#6-knowledge-and-visualization-mind-maps-and-more)
7. [Tech stack](#7-tech-stack)
8. [System architecture](#8-system-architecture)
9. [How sync works (without a server)](#9-how-sync-works-without-a-server)
10. [End-to-end encryption](#10-end-to-end-encryption)
11. [Data model](#11-data-model)
12. [Screen layouts](#12-screen-layouts)
13. [Project structure](#13-project-structure)
14. [Roadmap and milestones](#14-roadmap-and-milestones)
15. [Non-functional requirements](#15-non-functional-requirements)
16. [Testing strategy](#16-testing-strategy)
17. [Building and installing on your devices](#17-building-and-installing-on-your-devices)
18. [Cost](#18-cost)
19. [Risks and mitigations](#19-risks-and-mitigations)
20. [Next steps](#20-next-steps)
21. [Revision history](#21-revision-history)

---

## 1. Overview

### What we are building
A notes app that uses OneNote's structure (**Notebooks → Sections → Pages**). Every page is a **free-form canvas**: type anywhere, drop images anywhere, draw with a pen. It runs as:

| Device | How it runs |
|---|---|
| Windows laptop | Desktop app you install yourself (`.exe`) |
| Android phone | Mobile app you install yourself (`.apk`, no Play Store) |

### How "synced with email" works
1. **Sign in with your Gmail** on the laptop and on the phone.
2. **Unlock with your notes passphrase** once per device. This is separate from your Google password, and it's what keeps your notes private.
3. **Every note is saved on the device first**, so the app works fully offline.
4. **Every change is encrypted and sent instantly** over a live channel (Firebase). Your other device shows it in **under a second**.
5. **A permanent encrypted copy is kept in a hidden app folder in your Google Drive.** Google only ever stores scrambled data.
6. **Offline edits merge automatically.** Both devices' edits are kept, with no "conflicted copy" files.
7. **Shared notebooks work the same way** between you and the people you invite: changes appear for everyone instantly.

### Core promise (definition of success)
> "I write on my laptop and it appears on my phone in under a second; if I wrote it offline, it catches up the moment I reconnect. I can share a notebook and edit it live with someone. It looks beautiful, only we can read it, and I never run or pay for a server."

### Where your data lives
| Copy | Location | Protection |
|---|---|---|
| 1 | Laptop (local database) | Windows sign-in + app lock |
| 2 | Phone (local database) | Encrypted database + fingerprint app lock |
| 3 | Your Google Drive (hidden app folder) | **End-to-end encrypted** with your passphrase |
| 4 | Firebase live channel | Recent changes (kept 7 days) and shared notebooks, all **end-to-end encrypted** |

---

## 2. Goals and non-goals

### Goals
- One codebase for the Windows app and the Android app.
- **Full-featured canvas pages:** free placement, rich text, images, files, ink, sticky notes, shapes.
- **Beautiful, modern design:** themes, smooth motion, glass effects, focus mode.
- **Knowledge views:** see your notes as mind maps, graphs, timelines, task boards and flashcards, all on-device.
- **Offline-first:** every feature works without internet.
- **Instant sync:** changes appear on your other device in under a second.
- **Sharing and collaboration:** share notebooks with people you choose and edit together live, with cursors, presence and comments.
- **No server of your own:** only free Google services (Drive + Firebase), with no data loss.
- **End-to-end encrypted:** nothing readable leaves your devices, including shared notebooks.
- **$0 forever:** only free plans and no card on file. If a free limit is ever reached, the app slows down (falls back to Drive) instead of costing money.

### Non-goals
- Sign-up forms or passwords (everyone signs in with Google).
- A website, web version or public web links (sharing works through the app only).
- iPhone / Mac apps.
- Publishing to Play Store / Microsoft Store.

---

## 3. Feature list

**Phase key:** **P1** = MVP · **P2** = daily-driver · **P3** = knowledge and visualization · **P4** = sharing and collaboration · **P5** = canvas and power · **P6** = later / nice-to-have (see [Roadmap](#14-roadmap-and-milestones))

### 3.1 Account and security
| Feature | Details | Phase |
|---|---|---|
| Sign in with Google | Your Gmail links your devices | P1 |
| Notes passphrase | Separate from your Google password; encrypts everything | P1 |
| Recovery key | Shown once at setup; unlocks your notes if you forget the passphrase | P1 |
| End-to-end encryption | Every file is encrypted before it leaves the device (AES-256-GCM) | P1 |
| Remember on this device | Key kept in OS secure storage, so you unlock once per device | P1 |
| App lock | PIN / fingerprint to open the app | P2 |
| Encrypted local database (Android) | SQLCipher, key stored in Android Keystore | P2 |
| Change passphrase | Instant, no re-upload needed | P2 |
| Devices list / Forget device | See synced devices; remove an old phone | P2 |
| Storage usage | Drive space used by notes | P2 |
| Encrypted local database (Windows) | Extra layer on top of BitLocker / Device Encryption | P5 |
| Locked sections | Extra passphrase for specific sections (e.g. Finance) | P6 |

### 3.2 Organization (OneNote structure)
| Feature | Details | Phase |
|---|---|---|
| Notebooks | Name, color, icon, gradient cover | P1 |
| Sections | Colored tabs inside a notebook | P1 |
| Pages and subpages | Page list per section; subpages can be indented | P1 |
| Quick Notes inbox | Default place for fast capture | P1 |
| Recent pages | Last opened or edited | P1 |
| Drag and drop reorder | Pages, sections, notebooks | P1 |
| Move / copy pages | Between sections and notebooks | P2 |
| Section groups | Folders of sections | P2 |
| Favorites / pinned pages | Quick access | P2 |
| Trash (Recycle Bin) | 30-day restore, then auto-purge | P2 |
| Page templates | Meeting notes, to-do, journal, project plan, mood board | P5 |

### 3.3 Page canvas (details in [§5](#5-the-page-a-full-featured-canvas))
| Feature | Details | Phase |
|---|---|---|
| Type anywhere | Click/tap empty space to create a text box there | P1 |
| Move and resize text boxes | Drag handle, resize width | P1 |
| Pan and zoom | Infinite canvas; Ctrl+scroll / pinch | P1 |
| Document start | New pages open with a full-width text box, so typing feels like a normal doc | P1 |
| Images and files anywhere | Drop, paste or snap a photo; move, resize, rotate | P2 |
| Alignment guides and snapping | Smart guides while dragging | P2 |
| Reading view (phone) | Reflows canvas boxes into one clean column for small screens | P2 |
| Multi-select | Box-select / Shift+click; move or delete together | P2 |
| Page backgrounds | Plain, dots, ruled, grid; page color | P5 |
| Sticky notes | Colored note cards on the canvas | P5 |
| Shapes and arrows | Rectangles, circles, lines, arrows, connectors | P5 |
| Minimap | Overview of large pages | P5 |
| Lock / layer order | Lock items, bring to front / send to back | P5 |

### 3.4 Text and content (inside text boxes)
| Feature | Details | Phase |
|---|---|---|
| Rich text | Bold, italic, underline, strikethrough, highlight, text color | P1 |
| Structure | Headings H1–H3, bullet / numbered lists, indent / outdent, quotes, divider | P1 |
| Checklists | To-do items with checkboxes | P1 |
| Undo / redo | Per device, sync-aware | P1 |
| Markdown shortcuts | `#`, `-`, `[ ]`, `**bold**`, `` `code` `` | P1 |
| Floating format toolbar | Appears when you select text | P1 |
| Slash command menu | Type `/` to insert any block | P2 |
| Tables | Add/remove rows and columns, resize | P2 |
| Code blocks | Syntax highlighting | P2 |
| Links | Web links with preview cards; internal links to other pages (`[[Page]]`) with backlinks | P2 |
| Note tags | To Do, Important, Question, Idea, custom tags | P2 |
| Find and replace in page | Ctrl+F / Ctrl+H | P2 |
| Math equations | LaTeX via KaTeX | P5 |
| Audio recording | Record and embed voice clips | P5 |
| Word count and page info | Created / modified / on which device | P5 |

### 3.5 Ink and drawing
| Feature | Details | Phase |
|---|---|---|
| Pen and highlighter | Colors, thickness, smooth pressure-sensitive strokes | P5 |
| Eraser | Stroke eraser + partial eraser | P5 |
| Lasso select | Select, move, resize, recolor ink | P5 |
| Stylus support | S Pen / Windows pen: pressure, palm rejection, auto-switch to draw | P5 |
| Draw over anything | Annotate images, screenshots, text | P5 |
| Ink to shape | Rough circle → perfect circle | P6 |
| Handwriting to text | Convert handwriting to typed text | P6 |

### 3.6 Sync and offline
| Feature | Details | Phase |
|---|---|---|
| Offline-first storage | Everything saved locally before syncing | P1 |
| Instant sync | Live encrypted channel; changes appear on the other device in under a second | P1 |
| Encrypted Google Drive storage | Permanent copy in a hidden app folder; also the fallback if the live channel is down | P1 |
| Automatic merge (CRDT) | Offline edits from both devices never overwrite each other | P1 |
| Sync status indicator | Live / Syncing / Offline / Error + "last synced" time | P1 |
| "Sync now" | Button / `F5` on laptop; pull-to-refresh on phone | P1 |
| Restore on new device | Sign in + passphrase → everything downloads | P1 |
| Attachment sync | Encrypted upload queue; works offline | P2 |
| "Available offline" per notebook | Pre-download whole notebooks on phone | P2 |
| Version history | Browse and restore older versions of a page | P2 |
| Background sync on phone | Periodic sync when the app is closed (OS-limited) | P2 |
| Device presence | See which of your devices is online right now | P2 |
| Wi-Fi sync without internet | Laptop ↔ phone sync on the same network even when the internet is down | P6 |

### 3.7 Search
| Feature | Details | Phase |
|---|---|---|
| Title search | Instant, on device | P1 |
| Command palette | `Ctrl+P`: jump to any page or run any command | P2 |
| Full-text search | Page content, on device, offline | P2 |
| Filters | By notebook, section, tag, date range | P2 |
| Search in images (OCR) | Text inside photos and screenshots | P6 |
| Search in PDFs | Text inside attached PDFs | P6 |

### 3.8 Email-related features (no server needed)
| Feature | Details | Phase |
|---|---|---|
| Google account sign-in | Your email links all your devices | P1 |
| Send a page by email | Opens your mail app / share sheet with the page as text, HTML or PDF | P2 |
| Invite by email | Share dialog opens your mail app with a ready-made invite (app download link + steps) | P4 |
| Email-to-note via Gmail label | Emails sent to `yourname+notes@gmail.com` get a "Notes" label; the app imports them into Quick Notes (encrypted) | P6 |

### 3.9 Reminders and tasks
| Feature | Details | Phase |
|---|---|---|
| Due dates | On any checklist item or page | P3 |
| Local notifications | Each device schedules its own; no server needed | P3 |
| Task board and "All tasks" view | Every to-do across all notebooks (see [§6.5](#65-task-board)) | P3 |

### 3.10 Phone-only features
| Feature | Details | Phase |
|---|---|---|
| Quick-capture button | Floating "+" with quick actions: text, photo, voice, ink | P1 (text) / P5 (all) |
| Share into the app | Share text, links or images from any app | P2 |
| Fingerprint unlock | Also unlocks the encryption key | P2 |
| Haptic feedback | Subtle vibration on actions | P2 |
| Home screen widget | Quick note + recent pages | P5 |
| Voice notes | Record from quick capture | P5 |
| Document scanner | Camera → auto-crop → page | P6 |

### 3.11 Laptop-only features
| Feature | Details | Phase |
|---|---|---|
| Three-pane layout | Notebooks · pages · canvas | P1 |
| Keyboard shortcuts | See [§12.4](#124-keyboard-shortcuts-laptop) | P1 |
| Windows 11 glass look | Mica / acrylic translucent sidebar | P2 |
| Print / print to PDF | Page or whole section | P2 |
| Global quick-note hotkey | `Ctrl+Alt+N` from anywhere in Windows | P5 |
| System tray and start on login | Always ready, syncs in the background | P5 |
| Multiple windows | Open a page in a new window | P5 |

### 3.12 Import, export and backup
| Feature | Details | Phase |
|---|---|---|
| Export Markdown / HTML | Page, section or notebook | P2 |
| Full backup ZIP | All notes + attachments; optionally password-protected | P2 |
| Export PDF / DOCX / PNG | Canvas pages export as they look | P5 |
| Import Markdown folder | e.g. from Obsidian | P5 |
| Import from OneNote | Via Microsoft Graph API (one-time) | P6 |
| Import from Evernote | `.enex` files | P6 |

### 3.13 Design and personalization (details in [§4](#4-design-system-and-visual-direction))
| Feature | Details | Phase |
|---|---|---|
| Light and Dark themes | Follows system or manual | P1 |
| Smooth animations | Page transitions, drag "lift", checkbox ticks | P1 |
| Aurora theme (signature) | Dark with soft violet→cyan gradient accents | P2 |
| AMOLED Black theme | True black for phone battery life | P2 |
| Accent color picker | 8 presets + custom | P2 |
| Focus mode | Hides everything except the page | P2 |
| Notebook covers | Gradient covers on the home screen | P2 |
| Fonts | Choice of body font and size | P2 |
| Accessibility | Contrast-checked themes, keyboard navigation, reduce-motion, font scaling | P2 |

### 3.14 Knowledge and visualization (details in [§6](#6-knowledge-and-visualization-mind-maps-and-more))
| Feature | Details | Phase |
|---|---|---|
| Mind map of a page or notebook | Built automatically from headings and bullets | P2 |
| Outline panel and backlinks | Table of contents; which pages link here | P2 |
| Editable and free mind maps | Two-way with page text; brainstorm maps on the canvas | P3 |
| Graph view, timeline, calendar, task board | Your notes seen as connections, time and tasks | P3 |
| Flashcards, insights, presentation mode | Study, stats, slides | P3 |
| Smart collections, related notes, diagrams | Saved searches, suggestions, Mermaid diagrams | P3 |
| Word cloud, semantic search | | P6 |

### 3.15 AI assistant (optional, off by default; details in [§6.9](#69-optional-ai-features-off-by-default))
| Feature | Details | Phase |
|---|---|---|
| AI mind map, summaries, action items, ask your notes, flashcard generation | Free local model on your laptop; nothing leaves your devices | P6 |

### 3.16 Sharing and collaboration (details in [§9.9](#99-shared-notebooks) and [§10.7](#107-shared-notebooks))
| Feature | Details | Phase |
|---|---|---|
| Share a notebook | Invite someone by their Google email as **Viewer** or **Editor** | P4 |
| Shared with me | Notebooks others shared with you, in their own sidebar area | P4 |
| Live co-editing | Edit the same page at the same time; changes merge instantly | P4 |
| Live cursors and presence | See who's on a page, with their cursor, selection, name and color | P4 |
| Comments | Comment on text or canvas items; reply and resolve | P4 |
| @mentions | Mention someone in a comment; they get an in-app notification | P4 |
| Who changed what | Author colors in version history; "edited by" on pages | P4 |
| Change role / remove access | The owner switches Viewer ↔ Editor or removes someone; the notebook key is changed so removed people can't read new content | P4 |
| Safety code | Optional check that you're sharing with the right person (compare a short code) | P4 |
| Share a single page | Share one page instead of a whole notebook | P6 |

---

## 4. Design system and visual direction

### 4.1 Direction: "Calm futuristic"
A premium, spacious and modern look, with subtle futuristic touches that never get in the way of writing:
- **Content first:** the interface fades back while you write.
- **Depth and light:** translucent glass sidebar (Windows 11 Mica), soft shadows, gentle glows on focus.
- **Fluid motion:** spring-based animations, 150–250 ms, never flashy.
- **Color as meaning:** notebook and section colors guide you, like OneNote's colored tabs, but in a harmonious palette.
- **Consistent everywhere:** the same components and tokens on laptop and phone.

### 4.2 Themes
| Theme | Feel | Base colors (initial proposal) |
|---|---|---|
| **Light** | Warm paper | Background `#FAFAF9`, surface `#FFFFFF`, text `#1C1917` |
| **Dark** | Deep slate, easy on eyes | Background `#0F1117`, surface `#171A23`, text `#E7E9EE` |
| **Aurora** (signature) | Futuristic dark with gradient accents | Dark base + accent gradient `#7C5CFF → #22D3EE` on active items, focus rings and covers |
| **AMOLED Black** | Battery-friendly phone theme | Background `#000000`, surface `#0B0B0F` |
| **System** | Follows Windows / Android setting | |

All themes are checked for **WCAG AA contrast**.

### 4.3 Design tokens
| Token | Values |
|---|---|
| Spacing | 4 px grid: 4, 8, 12, 16, 24, 32, 48 |
| Corner radius | 6 (inputs), 10 (cards, text boxes), 16 (dialogs, sheets) |
| Elevation | Light: soft layered shadows · Dark: 1 px borders + subtle glow |
| Motion | Fast 150 ms, normal 220 ms, spring for drag/drop; respects "reduce motion" |
| Notebook palette | 12 curated colors tuned to work in both light and dark |

### 4.4 Typography
- **Interface:** Inter (variable font), bundled with the app so it works offline.
- **Note body:** choice of Inter (clean), Source Serif (bookish) or JetBrains Mono (code-like).
- **Scale:** 12 / 14 / 16 / 20 / 24 / 32 px; body line height 1.6.

### 4.5 Signature UI elements
- **Command palette** (`Ctrl+P`): jump anywhere, run anything.
- **Floating format toolbar:** appears on text selection with a soft glass background.
- **Canvas:** subtle dot-grid background, smooth infinite pan/zoom, minimap for big pages.
- **Home screen:** notebook cards with gradient covers and recent pages.
- **Sync indicator:** a small animated ring next to a lock icon (🔒 = encrypted).
- **Focus mode:** sidebars slide away and the page centers.
- **Phone quick capture:** "+" button that expands into text / photo / voice / ink actions.
- **Unlock screen:** blurred background, fingerprint prompt.
- **Live presence:** small avatars of who's on a shared page; colored cursors with name tags.
- **Friendly empty states:** simple illustrations and one-line tips.
- **Icons:** Lucide (consistent line icons) and a custom app icon.

### 4.6 Design process
1. **Phase 0:** build a **clickable design prototype** of the key screens (home, canvas page, ink, mind map, graph view, phone reading view, unlock/passphrase setup) in Light, Dark and Aurora, and refine it with you.
2. Lock the design tokens in code (`theme/tokens.ts`) before building features.
3. Each phase ends with a polish pass (spacing, motion, empty states).

---

## 5. The page: a full-featured canvas

### 5.1 How a page works
Every page is a **hybrid canvas**: simple like a document, free like OneNote.

| Behavior | What happens |
|---|---|
| New page | Opens with a title and one full-width text box, so you just start typing |
| Click/tap empty space | Creates a new text box exactly there |
| Drag the box handle | Moves the box; smart guides help align |
| Drag the box edge | Changes width; height grows with content |
| Drop/paste an image or file | Placed where you dropped it; resize, rotate, caption |
| Draw tool / stylus | Ink on a layer above everything (P5) |
| Canvas size | Infinite; grows right and down as you add content |
| Background | Plain, dots, ruled, grid (P5) |

### 5.2 Item types on a page
| Item | Contents | Phase |
|---|---|---|
| **Text box** | Full rich-text editor: headings, lists, checklists, tables, code, math, links, tags | P1 |
| **Image** | Photo / screenshot / pasted image, resizable, rotatable, caption | P2 |
| **File** | Attachment card (PDF, Word, Excel…); opens with the default app | P2 |
| **Link card** | Web link preview | P2 |
| **Audio** | Recorded clip with player | P5 |
| **Sticky note** | Colored card with short text | P5 |
| **Shape / arrow** | Rectangle, ellipse, line, arrow, connector | P5 |
| **Ink stroke** | Pen or highlighter stroke | P5 |

### 5.3 Interactions: laptop vs phone
| Action | Laptop | Phone |
|---|---|---|
| New text box | Click empty space | Tap empty space (canvas view) / just type (reading view) |
| Move item | Drag handle | Long-press + drag |
| Zoom | `Ctrl` + scroll, `Ctrl +/-`, `Ctrl+0` reset | Pinch |
| Pan | Scroll / `Space` + drag | Two-finger drag |
| Draw | Draw tab or pen automatically | S Pen automatically; finger when pen tool is on |
| Select many | Drag a rectangle / `Shift` + click | Lasso tool |

### 5.4 Phone: canvas view vs reading view
Wide canvas pages are hard to read on a narrow screen, so the phone has two views:
- **Reading view** (default for pages wider than the screen): boxes are shown in a single column, in reading order (top-to-bottom, left-to-right). Editing text works normally.
- **Canvas view:** the exact layout with pinch-zoom, used for drawing and arranging.

A toggle in the top bar switches between them. The page itself isn't changed; it's only a different way of showing it.

### 5.5 How it's built
- A **custom React canvas**: text boxes, images and cards are positioned elements on a layer that pans/zooms with CSS transforms; ink is drawn on an SVG layer above.
- **Gestures:** `@use-gesture/react` handles drag, pinch, wheel and pan.
- **Ink:** `perfect-freehand` turns pen points (with pressure) into smooth strokes.
- **Text boxes:** each is a **TipTap** editor bound to its own part of the page's Yjs document, so every box syncs and merges independently.
- **Performance:** only the text box you're editing runs a live editor; the others render as static HTML until clicked. Items outside the visible area aren't rendered.

---

## 6. Knowledge and visualization (mind maps and more)

Your notes can also be shown as **mind maps, graphs, timelines, task boards and flashcards**. These views are built from what you already write (headings, bullets, checklists, `[[links]]`, tags and dates), so there's no extra work.

**Everything here runs on your devices, works offline, and keeps your notes end-to-end encrypted.** No AI is needed. The optional AI features in [§6.9](#69-optional-ai-features-off-by-default) only add extra help when you ask for it.

### 6.1 All views at a glance
| View | What it shows | Built from | Phase |
|---|---|---|---|
| **Mind map of a page** | Page title in the center, headings as branches, bullets as sub-branches | Headings, lists, checklists | P2 |
| **Mind map of a notebook** | Notebook → sections → pages → page headings | Notebook tree | P2 |
| **Outline panel** | Collapsible table of contents beside the page | Headings | P2 |
| **Backlinks** | Every page that links to the current page | `[[links]]` | P2 |
| **Editable mind map** | Edit in mind-map form; the page text updates too | Page content (two-way) | P3 |
| **Free mind map** | Brainstorming map placed on any canvas page | Its own nodes | P3 |
| **Graph view** | All pages as dots, connected by links and shared tags | Links, tags | P3 |
| **Timeline** | Your notes and dated items along a time line | Created/edited dates, dates in text, reminders | P3 |
| **Calendar and daily notes** | Month / week / agenda; one journal page per day | Dates, reminders, journal | P3 |
| **Task board** | Every to-do from every note in To do / Doing / Done columns | Checklist items | P3 |
| **Flashcards** | Study cards with spaced repetition | `Question :: Answer` lines, `==highlights==` | P3 |
| **Insights** | Writing streak, activity heatmap, most-edited and forgotten pages | Edit activity | P3 |
| **Presentation mode** | A page as slides, or a walk-through of a mind map | Headings | P3 |
| **Smart collections** | Saved searches, e.g. "#important in Work, last 30 days" | Search + filters | P3 |
| **Related notes** | "You might also want…" list beside each page | On-device text similarity | P3 |
| **Diagrams from text** | Flowcharts and sequence diagrams from Mermaid code blocks | Code blocks | P3 |
| **Word cloud** | Most-used words in a page or notebook | Text | P6 |
| **Semantic search** | Find notes by meaning, not just exact words | Small on-device model | P6 |
| **AI mind map** | Turns messy paragraphs into a clean mind map | Optional AI | P6 |

**Where to find them**
- Each page has a view switcher in its top bar: **Page · Outline · Mind map · Slides**.
- The sidebar has an **Explore** area: Graph, Timeline, Calendar, Tasks, Flashcards, Insights.
- Mind maps and the graph work on the phone too: pinch to zoom, tap to fold a branch.

### 6.2 Mind maps

**From a page (automatic).** Write normally and the mind map builds itself:

```
 PAGE TEXT                         MIND MAP
 ─────────                         ────────
 Trip to Goa        (title)                               ╭── Flights
 ## Travel                                 ╭── Travel ────┤
 - Flights                                 │              ╰── Train backup
 - Train backup              Trip to Goa ──┼── Stay ─────── Beach resort
 ## Stay                                   │              ╭── ☐ Book hotel
 - Beach resort                            ╰── To do ─────┤
 ## To do                                                 ╰── ☑ Pack bags
 - [ ] Book hotel
 - [x] Pack bags
```

Rules:
- Page title → center node.
- Headings → branches (H1 → main branch, H2 → sub-branch, …).
- Bullets, numbered items and checklist items → child nodes, keeping their nesting; checkboxes show their state.
- Paragraphs → a short note under their branch (first line, expandable).
- Canvas pages with several text boxes → each box becomes a main branch, in reading order.
- Tags → colored chips on nodes; images → optional small thumbnails.

**Free mind maps (brainstorming).** Use Insert → Mind map on any page. Start from a central idea, add branches with the keyboard, and give nodes colors, icons, notes and links to other pages. A free map can be turned into a page outline, and an outline into a map.

| Mind map feature | Phase |
|---|---|
| Layouts: right tree, radial (both sides), top-down | P2 |
| Fold/unfold branches, zoom, pan, fit to screen | P2 |
| Branch colors from your theme, with Aurora-style glowing lines | P2 |
| Click a node → jump to that spot in the page | P2 |
| Export PNG, SVG, PDF, Markdown outline, OPML | P2 |
| Edit text, add child (`Tab`) / sibling (`Enter`), drag to re-parent; the page text updates | P3 |
| Free mind maps on the canvas; icons, colors, notes, links to pages | P3 |
| Convert mind map ↔ page outline | P3 |
| Focus on one branch; step-through presentation | P3 |
| Import from FreeMind, XMind, OPML | P6 |
| AI: build a mind map from unstructured text | P6 |

### 6.3 Graph view
- Every page is a dot: **size** = how many links it has, **color** = its notebook.
- Lines show `[[links]]` between pages; shared tags can be shown as lines too.
- **Local graph:** only the current page and its neighbors (up to 2 steps away).
- Filter by notebook, tag or date. Click a dot to open the page.
- Uses WebGL, so it stays smooth with thousands of pages.

### 6.4 Timeline, calendar and daily notes
- **Timeline:** scroll through time and see pages created or edited, dates written in your notes ("meeting on 15 Jan" is detected automatically), reminders and journal entries.
- **Calendar:** month / week / agenda views of journal pages, reminders and due tasks.
- **Daily notes:** click a day to open (or create) that day's journal page, optionally from a template.

### 6.5 Task board
- Collects every checklist item from every note into **To do / Doing / Done** columns.
- Group by notebook, tag or due date; filter by "due this week", "overdue" and so on.
- Dragging a card updates the checkbox in the original note, which syncs to the other device. Click a card to jump to its note.

### 6.6 Flashcards (study from your notes)
- Write `What is a CRDT? :: A data type that merges edits without conflicts`, and it becomes a card.
- Text marked `==like this==` on pages tagged `#flashcards` becomes a fill-in-the-blank card.
- Daily review with spaced repetition (FSRS algorithm): Again / Hard / Good / Easy.
- Progress syncs, so you can study on the phone and continue on the laptop.

### 6.7 Insights dashboard
- Writing streak and an activity heatmap (like GitHub's contribution chart)
- Pages and words per notebook; most-edited pages; "forgotten" pages you haven't opened in months
- Open vs completed tasks over time; tag usage
- Calculated on your devices only

### 6.8 Presentation mode
- **Page → slides:** each heading starts a new slide; full screen and themed, with arrow-key navigation and a laser pointer. Images and ink are included.
- **Mind map walk-through:** reveals one branch at a time.

### 6.9 Optional AI features (off by default)
| Feature | What it does |
|---|---|
| AI mind map | Turns messy paragraphs or meeting notes into a structured mind map |
| Summarize / key points / action items | For a page or a selection |
| Ask your notes | Answers a question and links to the pages the answer came from |
| Generate flashcards or a quiz | From a page or section |
| Suggest tags and titles | |
| Rewrite / translate / fix grammar | |

**Free and private by design.** AI runs only on a **free, open-source model on your own laptop** (e.g. via Ollama):
- **$0:** no paid AI services or API keys are used.
- **Private:** your notes never leave your devices, so end-to-end encryption is never undone.
- **Offline:** works without internet.
- **Off by default:** turn it on in Settings when you want it.
- **Laptop only:** phones are too small to run these models well. A laptop with 8 GB RAM works; 16 GB is better.

### 6.10 How it's built
| Part | Library / approach |
|---|---|
| Automatic mind map (read-only) | Page → Markdown outline → **markmap** (fast, foldable SVG mind maps) |
| Editable and free mind maps | **React Flow** (`@xyflow/react`) + **d3-hierarchy** for tree and radial layouts |
| Graph view | **Sigma.js** + **graphology** (WebGL) |
| Timeline / calendar | Custom components + **date-fns**; date detection with **chrono-node** |
| Task board | **dnd-kit** drag and drop |
| Flashcards | **ts-fsrs** spaced repetition |
| Diagrams | **Mermaid** |
| Related notes | MiniSearch similarity (already used for search) |
| Semantic search (later) | **transformers.js** with a small embedding model, on-device |
| Stable block IDs | Small custom TipTap extension that gives every heading, paragraph and list item a permanent id |

**Design rule: derived data is not synced.** The link graph, task list, timeline and stats are rebuilt on each device from the synced notes, so there's nothing extra to sync or conflict. Only things you create directly sync: free mind maps, task status, flashcard progress, saved views and activity counters.

---

## 7. Tech stack

**Decision: write one TypeScript/React app, wrap it as a Windows app (Tauri) and an Android app (Capacitor), and sync through two free Google services: a Firebase live channel for instant updates and Google Drive for permanent storage.** Everything is encrypted on the device first. There is no backend of your own.

| Layer | Choice | Why |
|---|---|---|
| Language | **TypeScript** | One language everywhere |
| UI framework | **React + Vite** | Mature ecosystem, fast builds |
| Styling / components | **Tailwind CSS + shadcn/ui (Radix)** | Accessible components, easy theming |
| Animation | **Motion** (formerly Framer Motion) | Spring animations, gestures, layout transitions |
| Icons / fonts | **Lucide**, **Inter** (bundled) | Consistent, offline |
| Canvas | **Custom React canvas** + **@use-gesture/react** | Full control over OneNote-style behavior |
| Ink | **perfect-freehand** | Smooth, pressure-sensitive strokes |
| Rich-text editor | **TipTap** (ProseMirror) | Extensible, built-in Yjs support (open-source core) |
| Sync / merge engine | **Yjs** (CRDT) | Merges edits from both devices with no server |
| App state | **Zustand** | Simple, small |
| Local database | **SQLite**: Tauri SQL plugin (Windows), `@capacitor-community/sqlite` with SQLCipher encryption (Android) | Durable offline storage |
| Desktop shell | **Tauri 2** | Small installer (~10 MB), Windows 11 Mica window effects |
| Mobile shell | **Capacitor** | Same app on Android; camera, share-sheet, notifications, biometrics, secure storage |
| Sign-in | **Google OAuth 2.0 + PKCE** | Windows: system browser + loopback redirect · Android: native Google sign-in plugin. The same Google sign-in also signs you into Firebase |
| Instant live channel | **Firebase Realtime Database** (free Spark plan) | Pushes encrypted changes to your other devices and collaborators in ~0.1–0.5 s; presence; invites; shared notebooks |
| Access rules | **Firebase Security Rules** | Only you can read your private channel; only members can read a shared notebook; only editors can write |
| Permanent storage | **Google Drive API v3, `appDataFolder`** | Hidden, app-only folder in your Drive; free |
| Fallback change detection | **Drive Changes API** (polling) | Catches up from Drive if the live channel is unavailable |
| Encryption | **WebCrypto** AES-256-GCM, **X25519** key exchange (or `@noble/curves`), **Argon2id** (`hash-wasm`), **fflate** compression | Strong and standard; X25519 lets you share notebook keys safely |
| Key storage | **Android Keystore** / **Windows Credential Manager** | Unlock once per device |
| Search | **MiniSearch** (on-device full-text index) | Fast, offline, works with encrypted cloud data |
| Knowledge views | **markmap**, **React Flow** + **d3-hierarchy**, **Sigma.js**, **dnd-kit**, **ts-fsrs**, **Mermaid**, **chrono-node** | Mind maps, graph, task board, flashcards, diagrams, date detection ([§6.10](#610-how-its-built)) |
| Notifications | Tauri notification plugin / Capacitor Local Notifications | Reminders without a server |
| Ordering | **Fractional indexing** (string sort keys) | Reordering on two devices never conflicts |
| Testing | **Vitest**, **Playwright**, Android emulator + your phone | |

### Google permissions requested (minimal)
| Scope | Purpose | Sensitivity |
|---|---|---|
| `openid email profile` | Know which Google account is signed in | Basic |
| `drive.appdata` | Read/write **only** the app's own hidden folder | Non-sensitive |
| `drive.file` *(P2)* | Save visible backup/export files the app creates | Non-sensitive |
| `gmail.readonly` *(P6, optional)* | Email-to-note via Gmail label | Restricted ([see risks](#19-risks-and-mitigations)) |

---

## 8. System architecture

```
┌──────────── LAPTOP (Windows · Tauri) ───────────┐   ┌──────────── PHONE (Android · Capacitor) ────────┐
│  Same React app: canvas · TipTap · ink · themes  │   │  Same React app: canvas · TipTap · ink · themes │
│  ┌───────────┐  ┌─────────────┐  ┌───────────┐  │   │  ┌───────────┐  ┌─────────────┐  ┌───────────┐  │
│  │ Yjs docs  │◄►│ Sync engine │◄►│  SQLite   │  │   │  │ Yjs docs  │◄►│ Sync engine │◄►│ SQLite    │  │
│  │ per page  │  │             │  │  (local)  │  │   │  │ per page  │  │             │  │(SQLCipher)│  │
│  └───────────┘  └──────┬──────┘  └───────────┘  │   │  └───────────┘  └──────┬──────┘  └───────────┘  │
│                 ┌──────▼──────┐                 │   │                 ┌──────▼──────┐                 │
│                 │ 🔒 Encrypt / │  key in Windows │   │                 │ 🔒 Encrypt / │  key in Android │
│                 │   Decrypt   │  Credential Mgr │   │                 │   Decrypt   │  Keystore       │
│                 └──────┬──────┘                 │   │                 └──────┬──────┘                 │
└────────────────────────┼────────────────────────┘   └────────────────────────┼────────────────────────┘
                         │ live channel (WebSocket) + Drive files (HTTPS)       │
                         ▼                                                      ▼
   ═══════════ FREE GOOGLE SERVICES · your Google account · no server of your own ═══════════
     Google Sign-In ............ identifies you and the people you share with
     Firebase Realtime DB ...... LIVE channel: pushes encrypted changes in < 1 s,
                                 device presence, invites, shared notebooks
     Google Drive .............. hidden appDataFolder: permanent ENCRYPTED copies
                                 (random names, unreadable without your keys)
   ═══════════════════════════════════════════════════════════════════════════════════════════
                                          ▲
                                          │ same live channel (shared notebooks only)
                                Collaborator's laptop / phone
```

### Components
- **React app:** all screens, the canvas, the editor and the themes. About 95% of the code is shared between laptop and phone.
- **Platform adapters:** a thin layer (`platform/desktop.ts`, `platform/mobile.ts`) for file access, notifications, secure storage, share-sheet, hotkeys and window effects.
- **Local SQLite:** the source of truth on each device. The UI always reads from here, which keeps it instant and offline-capable.
- **Sync engine:** sends each change instantly on the live channel, saves permanent copies to Drive, and merges everything it receives.
- **Crypto layer:** encrypts everything on the way out and decrypts on the way in. The sync engine never sends plain data.
- **Firebase Realtime Database:** the live channel. It relays encrypted changes in real time, tracks who's online and holds shared notebooks. It can't read anything.
- **Google Drive:** permanent storage for your private notebooks and attachments, as encrypted files. It can't read anything either.

---

## 9. How sync works (without a server)

### 9.0 Version 8: Drive only
- There is **no live channel**. Each device saves its own encrypted copy of a document to Drive about **2 s** after you stop editing, and checks Drive for the other devices' copies every **5 s** while the app is open.
- Everything else below about **permanent copies** still holds: each device writes only its own files, and Yjs merges them.
- Sign-in: Google Identity Services token client in a browser; `GoogleDriveAuthPlugin` (Google Play services `AuthorizationClient`) in the Android app. Tokens last about an hour and are renewed quietly; if that fails the app shows **Reconnect Google**.
- Scopes: `openid`, `email`, `profile`, `drive.appdata`. Nothing else.
- The Windows (Tauri) app still needs a desktop sign-in (loopback + PKCE with a Desktop client).
- Shared notebooks (§9.9) need a new design based on Drive file sharing, without live cursors.

### 9.1 Two channels: live and permanent
| Channel | Service | What it does | Speed |
|---|---|---|---|
| **Live** | Firebase Realtime Database | Pushes each small encrypted change to your other devices (and collaborators) the moment it happens | ~0.1–0.5 s |
| **Permanent** | Google Drive (`appDataFolder`) | Keeps the full encrypted copy of every document; used by new devices, after long offline periods, and as a fallback | In the background, ~30 s after changes |

Both carry only encrypted data. If the live channel is unavailable, sync still works through Drive, just slower (5–15 s).

**Permanent copies: each device only writes its own files.**
- Every page (and the notebook structure) is a **Yjs document**.
- **Each device saves its copy of a document to its own encrypted file** in Drive, for example `page.<id>.<laptopId>` and `page.<id>.<phoneId>`.
- **A device never overwrites another device's file.**
- To read a page, a device **decrypts and merges all device files** for that page. Yjs guarantees the same result in any order, and merging the same data twice is harmless.

So conflicts can't happen at the file level, and edits merge at the content level. Live updates are small Yjs changes, so they merge the same way.

### 9.2 Example: write on the laptop, see it on the phone

```
 LAPTOP                          FIREBASE (live)     DRIVE (permanent)      PHONE
 ──────                          ───────────────     ─────────────────      ─────
 1. You type "Buy milk"
 2. Saved locally, instantly
 3. ~50 ms later: 🔒 encrypt
    the tiny change, send ─────► relay ─────────────────────────────────► 4. 🔓 decrypt, merge:
                                                                             "Buy milk" appears
                                                                             (~0.1–0.5 s total)
 5. In the background (~30 s,
    or when you pause): 🔒
    encrypt full page, upload ──────────────────────► pg.<id>.<laptop>
                                                      (permanent copy)
```
A device uploads a permanent copy only when **it** has made edits. Merging the other device's changes doesn't trigger an upload, so devices don't ping-pong.

### 9.3 When a device has been offline
1. While offline, edits are saved locally and queued.
2. On reconnect (or app open), the device **sends its queued changes** on the live channel and **receives the ones it missed**. The live channel keeps recent changes for 7 days.
3. If it was away longer than that, it catches up from the **permanent copies in Drive** instead.
4. Yjs merges everything; all devices end up identical.

**Conflict examples:**
- Laptop (offline) adds a new line at the top of "Shopping"; phone (offline) checks off "Bread". After reconnecting, both devices show both changes.
- Laptop moves a text box to the right; phone edits the text inside it. Both changes apply.
- Both devices move the *same* box: one position wins, the same one on both devices. Nothing is lost.
- Both devices edit *the exact same word*: both edits are kept side by side in a consistent order. You may need to tidy it, but no text disappears.

### 9.4 Sync timing
| Situation | Behavior |
|---|---|
| Typing / drawing (online) | Each change is sent on the live channel within ~50 ms; other devices show it in ~0.1–0.5 s |
| Permanent copy | Uploaded to Drive ~30 s after changes, when you pause, on page close and when the app goes to background |
| App opened / resumed | Reconnects to the live channel and receives missed changes in ~1 s |
| "Sync now" / pull-to-refresh | Immediate full check of both channels |
| Phone app closed | Android may stop the live connection; changes arrive the moment you open the app. A background job also syncs roughly every 15+ min |
| Laptop app in tray (P5) | Stays connected, so it's always up to date |
| Live channel unavailable | Falls back to Drive polling every ~10 s; status ring shows "Live off" |
| Errors / rate limits | Retry with exponential backoff; status ring turns orange |

### 9.5 New device / reinstall
1. Sign in with Google.
2. Enter your notes passphrase (or recovery key).
3. Download and decrypt the **workspace** (notebook tree). This is small and fast.
4. Download **recent pages** first, then the rest in the background.
5. Attachments download when a page is opened, or up front for notebooks marked "available offline".

### 9.6 Version history and safety nets
- **Local snapshots:** each device keeps page snapshots (hourly for 7 days, daily for 30 days) for the version history UI. This works offline.
- **Drive file revisions:** Drive keeps recent revisions of each file (about 30 days) as an extra safety net.
- **Full backup ZIP** (P2): one click to export everything.
- **Three live copies:** laptop, phone, Drive.

### 9.7 Attachments
- Stored once in Drive as **immutable encrypted files**. The name is a keyed hash of the content, so identical files are stored once and Google can't tell what they are.
- Images are compressed on the device before encryption and upload.
- Offline-added files go into an upload queue; the page shows the local copy meanwhile.
- Attachments don't travel over the live channel. They upload to Drive right away, and the other device shows a placeholder for the few seconds until the file arrives.

### 9.8 Forgetting an old device
"Forget device" checks that the remaining device's files already contain everything the old device wrote (Yjs state vectors make this exact), then deletes the old device's files.

### 9.9 Shared notebooks
- A shared notebook lives in a **room** on the live channel, encrypted with the **notebook's own key** (not your personal master key). Only members have that key ([§10.7](#107-shared-notebooks)).
- The room keeps a compacted **snapshot plus recent changes**, so a member who was offline for weeks can still catch up.
- Every member's devices keep a full local copy, and each member's own Google Drive keeps an encrypted backup. The notebook survives even if the room were lost.
- **Firebase Security Rules** let only members read the room and only editors write to it.
- Attachments in shared notebooks are stored encrypted in the room, in chunks (up to 5 MB per file, to stay well inside Firebase's free limit).
- **Live co-editing:** everyone's changes merge instantly (Yjs). Cursors and presence are sent as encrypted "awareness" messages that are never stored.

---

## 10. End-to-end encryption

### 10.1 Goal
Everything in Google Drive and Firebase is **unreadable without your keys**. Google sees only random-looking data with sizes and timestamps. It can't see titles, text, notebook names, tags, images or attachments.

### 10.2 Keys

```
 Your notes passphrase ──Argon2id + salt──► Passphrase key ──┐
                                                             ├── each wraps ──► MASTER KEY (random 256-bit)
 Recovery key (random, shown once) ─────────────────────────┘                     │
                                                                                  ▼
                                                    encrypts every file (AES-256-GCM)
```
- The **master key** is random and generated once, on first setup.
- In Drive, it exists **only in wrapped (encrypted) form** inside `manifest`: one copy wrapped by your passphrase, one by your recovery key.
- On each device, after you unlock once, the master key is kept in **OS secure storage** (Android Keystore / Windows Credential Manager). On Android it can require your **fingerprint** (P2).

### 10.3 Setup flows
**First device**
1. Sign in with Google.
2. Create a notes passphrase (with a strength meter).
3. The app shows your **recovery key** (e.g. `7KQ4-M2XD-9PTA-…`). Save or print it.
4. Confirm by typing part of it back. Done.

**Second device (your phone)**
1. Sign in with Google.
2. Enter your passphrase (or recovery key).
3. Sync starts.

### 10.4 How each file is protected
- Compressed with `fflate`, then encrypted with **AES-256-GCM** using a fresh random nonce for every upload.
- A small header stores the format version, key id and nonce.
- **Authenticated data** binds each file to its kind, document id and device id, so a file can't be swapped or tampered with undetected.
- Drive file names and properties use **random IDs only**; titles never appear outside the encrypted data.

### 10.5 Passphrase scenarios
| Situation | What happens |
|---|---|
| Change passphrase | Re-wraps the master key only; instant, nothing re-uploaded |
| Forgot passphrase | Unlock with the recovery key, then set a new passphrase; or set a new one from a device that's already unlocked |
| Lost passphrase **and** recovery key **and** all devices | Notes in Drive can't be recovered, by design. The app warns about this clearly at setup |

### 10.6 Data on the devices
- **Android:** local database encrypted with SQLCipher (key in Android Keystore) plus fingerprint app lock (P2).
- **Windows:** protected by your Windows sign-in + BitLocker / Device Encryption + app lock; an encrypted local database is a P5 extra.

### 10.7 Shared notebooks

```
 You (owner)                                        Collaborator
 ───────────                                        ────────────
 Identity key pair (X25519)                         Identity key pair (X25519)
   public key published ───► Firebase ◄──────────── public key published
 Create a random NOTEBOOK KEY
 Wrap it for the collaborator's public key ──► invite ──► unwrap with own private key
                                                          → can decrypt the notebook
```
- Each person gets an **identity key pair** at setup. The private key is stored encrypted with their master key (so it reaches all their devices); the public key is published so others can share with them.
- Each shared notebook has its own random **notebook key**. Everything in it (pages, structure, attachments, comments, cursors) is encrypted with that key.
- **Inviting** wraps the notebook key for the invitee's public key. Firebase only ever sees wrapped keys and ciphertext.
- **Safety code (optional):** both of you see a short code (e.g. 6 words). If the codes match when you compare them in person or on a call, nobody swapped the keys in between.
- **Removing someone** creates a new notebook key for future changes. They keep whatever was already on their devices (as with any shared document) but can't read anything new.
- **Viewer vs Editor** is enforced by Firebase Security Rules (who may write). Both roles hold the key so they can read.

---

## 11. Data model

There is no server database. Data lives in **Yjs documents**, which are synced as encrypted files in Drive and cached in local SQLite.

### 11.1 Yjs documents

```ts
// 1) WORKSPACE document: the whole notebook tree (one per account)
workspace: Y.Doc
  notebooks : Y.Map<notebookId, Y.Map { name, color, icon, cover, sortKey, createdAt, deletedAt,
                                        shared?: { roomId, role } }>
  sections  : Y.Map<sectionId,  Y.Map { notebookId, parentId?, isGroup, name, color, sortKey, deletedAt }>
  pages     : Y.Map<pageId,     Y.Map { sectionId, parentPageId?, title, sortKey,
                                        createdAt, updatedAt, deletedAt, tagIds[], favorite }>
  tags      : Y.Map<tagId,      Y.Map { name, color, icon }>
  reminders : Y.Map<reminderId, Y.Map { pageId, itemId, dueAt, done }>
  settings  : Y.Map             { theme, accent, bodyFont, fontSize, defaultSectionId }
  reviews   : Y.Map<cardId,     { due, stability, difficulty, reps, lapses, lastReview }>  // flashcard progress
  views     : Y.Map<viewId,     Y.Map { kind, name, filters, options }>  // saved collections, board/graph settings
  activity  : Y.Map<'YYYY-MM-DD', Y.Map<deviceId, { edits, words }>>    // insights; each device writes only its own counter

// 2) PAGE document: one per page (the canvas)
page: Y.Doc
  meta  : Y.Map { background: 'plain'|'dots'|'ruled'|'grid', pageColor }
  items : Y.Map<itemId, Y.Map {
            type: 'text'|'image'|'file'|'link'|'audio'|'sticky'|'shape'|'mindmap',
            x, y, w, h?, rotation, z, locked,
            content?: Y.XmlFragment,      // rich text for 'text' and 'sticky' (TipTap)
            attachmentId?, caption?, color?, shape?,
            mindmap?: Y.Map { layout: 'right'|'radial'|'down',
                              nodes: Y.Map<nodeId, Y.Map { parentId, label: Y.Text, color, icon,
                                                           collapsed, sortKey, note?, pageLink? }> }
          }>
  ink   : Y.Map<strokeId, { points: number[] /* x,y,pressure… */,
                            tool: 'pen'|'highlighter', color, width }>
```
- Concurrent changes to *different* things (move a box on one device, edit its text on another) both apply.
- Concurrent changes to the *same* field resolve deterministically, with the same winner on both devices.
- Deletes are soft (`deletedAt`) for pages and notebooks, which powers the Trash.
- Ink strokes never change once drawn; erasing removes the stroke (partial erase replaces it with pieces).
- Every text block (paragraph, heading, list item) has a permanent `blockId`. Checklist items also store a `status` (`todo` / `doing` / `done`) and an optional `due` date. Mind maps, backlinks, flashcards and the task board all point to blocks by this id.
- A **shared notebook** keeps its sections, pages and content in its own documents inside the shared room ([§11.4](#114-firebase-realtime-database-layout-all-payloads-encrypted)). Your private workspace stores only a link to it (`shared: { roomId, role }`).

### 11.2 Google Drive layout (hidden `appDataFolder`, all encrypted)

```
appDataFolder/
  manifest                         format version, KDF salt + params, wrapped master keys
  device.<deviceId>                device name, platform, app version, last sync (encrypted)
  ws.<deviceId>                    this device's copy of the workspace document
  pg.<pageId>.<deviceId>           this device's copy of each page it has edited
  at.<keyedHash>                   attachments (immutable)
```
Drive `appProperties` hold only non-sensitive routing info (`kind`, random `docId`, random `deviceId`).

### 11.3 Local SQLite (on each device)

| Table | Purpose |
|---|---|
| `docs` | Latest merged Yjs state per document + state vector |
| `page_index` | Flattened page list (id, title, section, snippet, updated_at) for fast lists and search |
| `remote_files` | Drive file id, doc id, device id, version last merged, so only changed files are downloaded |
| `dirty_docs` | Documents with local edits not yet uploaded |
| `upload_queue` | Attachments waiting to upload |
| `file_cache` | Local paths of downloaded attachments |
| `snapshots` | Version history snapshots per page |
| `sync_state` | Drive changes token, last sync time, device id |
| `search_index` | Serialized MiniSearch index |
| `blocks` *(derived)* | Every heading, list item and task with its page, parent, text, status and due date |
| `links` *(derived)* | Page-to-page links, used for backlinks and the graph |
| `dates` *(derived)* | Dates found in note text, used for the timeline |
| `cards` *(derived)* | Flashcards found in notes |

Derived tables are rebuilt on each device from the synced notes and are never uploaded.

### 11.4 Firebase Realtime Database layout (all payloads encrypted)

```
users/{uid}/
  publicKey                        X25519 public key (for sharing)
  devices/{deviceId}/online        presence (true while connected)
live/{uid}/{docId}/{pushId}        your private live changes: { deviceId, ciphertext, time }, kept 7 days
rooms/{roomId}/
  members/{uid}                    'owner' | 'editor' | 'viewer'
  keys/{uid}/{keyVersion}          notebook key wrapped for that member
  snapshot/{docId}                 compacted encrypted state
  updates/{docId}/{pushId}         encrypted changes since the snapshot
  attachments/{id}/{chunk}         encrypted file chunks
  comments/{threadId}              encrypted comment threads
  presence/{uid}                   encrypted cursor/selection (removed on disconnect)
invites/{emailKey}/{roomId}        { role, from, fromKey, wrappedKey, keyVersion }, readable only by the invited email
```
`emailKey` is the lowercase email with `.` replaced by `,` (Firebase keys can't contain dots). Invites are keyed by room, so the rules can check an invitee's role and key in one lookup. The rules live in [`firebase/database.rules.json`](firebase/database.rules.json) and are tested against the local emulator (`npm run test:rules`).

**Security rules summary**
| Path | Read | Write |
|---|---|---|
| `users/{uid}` | Anyone signed in (public key only) | Only that user |
| `live/{uid}` | Only that user | Only that user |
| `rooms/{roomId}` content | Members | Owner and editors |
| `rooms/{roomId}/members`, `keys` | Members | Only the owner (and an invitee accepting a valid invite) |
| `invites/{emailKey}` | Only the signed-in user with that verified email | Only the owner of the room |

---

## 12. Screen layouts

### 12.1 Laptop (three panes + canvas)

```
┌────────────────────────────────────────────────────────────────────────────────┐
│ ◐ Personal Notes        [ Search or jump to…   Ctrl+P ]       🔒 ● Live       ⚙ │
├──────────────┬───────────────────┬─────────────────────────────────────────────┤
│ * Favorites  │ WORK › MEETINGS   │  Text   Insert   Draw   View      ⤢ Focus   │
│ ◷ Recent     │ ───────────────── │ ─────────────────────────────────────────── │
│ ▤ Quick Notes│ + New page        │  Weekly sync – Dec 2                        │
│              │                   │  Tue 2 Dec 2026 · 11:15    ·  ·  ·  ·  ·  · │
│ ■ Work       │ ▸ Weekly sync     │  ┌─────────────────────┐   ·  ·  ·  ·  ·  · │
│   ▌Meetings  │   Client call     │  │ ## Agenda           │    ┌─────────────┐ │
│   ▌Projects  │   Sprint ideas    │  │ • Release status    │    │   [photo]   │ │
│ ■ Personal   │     ↳ UI ideas    │  │ • Hiring            │    │  whiteboard │ │
│   ▌Journal   │   1:1 notes       │  └─────────────────────┘    └─────────────┘ │
│   ▌Finance   │                   │    ┌──────────────────────────┐    ↖        │
│              │                   │    │ ☐ Send slides  ⏰ Dec 4  │   ╭──╮ ink  │
│ + Notebook   │                   │    │ ☑ Book room              │   ╰──╯      │
│ ⌫ Trash      │                   │    └──────────────────────────┘             │
└──────────────┴───────────────────┴─────────────────────────────────────────────┘
  glass (Mica) sidebar               page list                 canvas with dot grid
```

### 12.2 Phone

```
   HOME                         PAGE · reading view           PAGE · canvas + ink
┌─────────────────────┐      ┌─────────────────────┐      ┌─────────────────────┐
│ Good morning   🔍 ⚙ │      │ ←  Weekly sync  ⇄ ⋮ │      │ ←  Weekly sync  ⇄ ⋮ │
│─────────────────────│      │─────────────────────│      │ ·  ·  ·  ·  ·  ·  · │
│ ┌───────┐ ┌───────┐ │      │ ## Agenda           │      │ ┌──────┐  ┌──────┐  │
│ │░Work ░│ │▒Pers.▒│ │      │ • Release status    │      │ │Agenda│  │photo │  │
│ │░13   ░│ │▒27   ▒│ │      │ • Hiring            │      │ └──────┘  └──────┘  │
│ └───────┘ └───────┘ │      │                     │      │   ╭──╮ ink          │
│ RECENT              │      │ [ photo: whiteboard]│      │   ╰──╯              │
│ • Weekly sync       │      │                     │      │                     │
│ • Grocery list      │      │ ☐ Send slides  ⏰   │      │─────────────────────│
│ • Trip ideas        │      │ ☑ Book room         │      │ ✎ pen ▮ hl ◌ erase  │
│                 (+) │      │ B I U • ☐ 📷 🎤 …   │      │ ⬚ lasso  ● ● ● ●    │
└─────────────────────┘      └─────────────────────┘      └─────────────────────┘
  gradient notebook cards      ⇄ = switch reading/canvas    ink toolbar
```

### 12.3 Screens
1. Welcome → "Sign in with Google"
2. Create passphrase → show and confirm recovery key (first device)
3. Unlock (passphrase / fingerprint)
4. First sync / restore progress
5. Home (notebook cards + recent pages)
6. Section and page list
7. Page canvas (laptop) / reading + canvas views (phone)
8. Search and command palette
9. Trash
10. Version history (per page)
11. Tags view and "All tasks" view
12. Settings: account, security (passphrase, recovery key, app lock), devices, sync and storage, appearance (theme, accent, fonts), offline notebooks, import/export/backup, AI (off by default)
13. Explore: mind map, graph, timeline, calendar, task board, flashcards, insights
14. Presentation mode
15. Share dialog: invite by email, Viewer / Editor, members list, safety code
16. Shared with me; comments panel; presence avatars and live cursors on shared pages

### 12.4 Keyboard shortcuts (laptop)
| Action | Shortcut |
|---|---|
| Command palette / jump to page | `Ctrl+P` |
| Search everywhere | `Ctrl+E` |
| New page / new section | `Ctrl+N` / `Ctrl+T` |
| Find in page | `Ctrl+F` |
| Checkbox / to-do | `Ctrl+1` |
| Heading 1 / 2 / 3 | `Ctrl+Alt+1/2/3` |
| Bullet / numbered list | `Ctrl+.` / `Ctrl+/` |
| Highlight | `Ctrl+Shift+H` |
| Insert link | `Ctrl+K` |
| Draw mode on/off | `Ctrl+Shift+D` |
| Zoom in / out / reset | `Ctrl +` / `Ctrl -` / `Ctrl+0` |
| Focus mode | `Ctrl+\` |
| Mind map view on/off | `Ctrl+M` |
| Graph view | `Ctrl+G` |
| Present page as slides | `Ctrl+Shift+Enter` |
| Mind map: add child / sibling / fold | `Tab` / `Enter` / `Space` |
| Share notebook | `Ctrl+Shift+S` |
| Add comment | `Ctrl+Alt+M` |
| Sync now | `F5` |
| Quick note (global) | `Ctrl+Alt+N` |

---

## 13. Project structure

```
Personal_Notes/
├─ PLAN.md                       ← this file
├─ design/
│  └─ prototype/project/         clickable design prototype (Phase 0): one .dc.html per screen
├─ app/                          single React codebase
│  ├─ src/
│  │  ├─ theme/                  tokens.ts, themes (light, dark, aurora, amoled), fonts
│  │  ├─ features/
│  │  │  ├─ auth/                Google sign-in, token refresh
│  │  │  ├─ security/            passphrase, recovery key, unlock, app lock
│  │  │  ├─ notebooks/           notebooks, sections, pages tree (workspace doc)
│  │  │  ├─ canvas/              pan/zoom, items, selection, guides, reading view
│  │  │  ├─ editor/              TipTap setup + custom extensions
│  │  │  ├─ ink/                 pen, highlighter, eraser, lasso (perfect-freehand)
│  │  │  ├─ sync/
│  │  │  │  ├─ engine.ts         DocSync: live + permanent channels, merge, catch-up, fallback
│  │  │  │  ├─ live/             firebaseRelay.ts · broadcastRelay.ts (two-tab demo) · fakeRelay.ts (tests)
│  │  │  │  └─ cloud/            CloudStore interface · googleDrive.ts · localStorageCloud.ts · memoryCloud.ts
│  │  │  ├─ crypto/              vault.ts (master/recovery keys) · kdf.ts (Argon2id, HKDF) · envelope.ts (AES-GCM files)
│  │  │  ├─ spike/               Phase 0 sync spike screen (replaced by the real app in Phase 1)
│  │  │  ├─ sharing/             invites, members, roles, comments, mentions, presence UI
│  │  │  ├─ search/              MiniSearch index + command palette
│  │  │  ├─ attachments/         upload queue, cache
│  │  │  ├─ history/             local snapshots, restore
│  │  │  ├─ reminders/           local notifications
│  │  │  ├─ knowledge/
│  │  │  │  ├─ outline/          page → outline tree (shared by every view)
│  │  │  │  ├─ mindmap/          automatic + editable mind maps
│  │  │  │  ├─ graph/            graph view
│  │  │  │  ├─ timeline/         timeline, calendar, daily notes
│  │  │  │  ├─ board/            task board
│  │  │  │  ├─ flashcards/       cards + spaced repetition
│  │  │  │  ├─ insights/         stats dashboard
│  │  │  │  └─ present/          presentation mode
│  │  │  ├─ ai/                  optional AI actions (free local model on the laptop)
│  │  │  └─ settings/
│  │  ├─ lib/
│  │  │  ├─ localdb/             SQLite wrapper (Tauri / Capacitor)
│  │  │  └─ sortkeys.ts          fractional indexing
│  │  ├─ platform/               desktop.ts · mobile.ts
│  │  ├─ components/             shared UI (shadcn/ui + custom)
│  │  └─ main.tsx
│  ├─ tests/                     (inside app/ so tests share its packages)
│  │  ├─ sync.test.ts            multi-device tests: live, offline merge, Drive fallback, restore
│  │  ├─ crypto.test.ts          vault, recovery key, encryption round-trip and tamper tests
│  │  ├─ rules/                  Firebase security rules + real relay tests (local emulator)
│  │  └─ e2e/                    Playwright tests in Edge (two-tab sync; later screenshots per theme)
│  ├─ src-tauri/                 Windows shell (Rust, mostly config)
│  ├─ android/                   Capacitor Android project
│  ├─ capacitor.config.ts
│  ├─ vite.config.ts · vitest.config.ts · playwright.config.ts
│  ├─ .env.example               copy to .env.local (git-ignored) with your Firebase/OAuth IDs
│  └─ package.json
├─ firebase/
│  ├─ database.rules.json        security rules (who can read/write what)
│  └─ firebase.json              project config for the Firebase CLI / emulator
└─ docs/
   └─ google-cloud-setup.md      step-by-step Google Cloud + Firebase setup
```

---

## 14. Roadmap and milestones

> Estimates assume **one developer working roughly full-time**. Double them for evenings and weekends.

### Phase 0: Design and setup (≈1.5 weeks)
- [x] **Clickable design prototype**: home, canvas page, ink, mind map, graph view, phone reading view, passphrase setup, unlock; Light / Dark / Aurora / AMOLED switchable on every screen. [Open the prototype](https://claude.ai/artifact/PeGSXFT7FRa2S99hBFBt2R) · source in `design/prototype/`
- [ ] Review and refine the design with you; freeze design tokens (already in `app/src/theme/tokens.ts`) ← **waiting for your comments**
- [x] Initialize git repo (local, branch `main`; a **private** GitHub backup is still optional)
- [x] Scaffold React + Vite + Tailwind + theme tokens (TypeScript, Inter bundled offline). shadcn/ui components get added as Phase 1 screens need them
- [ ] Tauri shell running on Windows; Capacitor shell running on your Android phone. Status:
  - Both shells are scaffolded (`app/src-tauri`, `app/android`, app id `com.personalnotes.app`).
  - The Windows build needs Rust installed first ([README](README.md)).
  - **Android debug build works:** `app/android/app/build/outputs/apk/debug/app-debug.apk` (about 7 MB). Left to do: install it on your phone (USB debugging + `adb install`, or copy the file across).
- [ ] Google Cloud project: enable Drive API; consent screen **"In production"** with non-sensitive scopes; OAuth clients for Desktop + Android ← **your step**, [guide](docs/google-cloud-setup.md) Part D
- [ ] Firebase project (free Spark plan): Realtime Database + Google sign-in ← **your step**, guide Parts A–C, E. The security rules are written and pass 13 emulator tests
- [ ] **Spike:** one TipTap text box syncing laptop ↔ phone **instantly** through the Firebase live channel, with Drive as the permanent copy, all **encrypted**. **Built and tested:**
  - two browser tabs sync in a few ms;
  - laptop → phone through the real Firebase code on the emulator takes under 1 s;
  - with the live channel off, the Drive fallback works;
  - a fresh install restores everything;
  - nothing readable leaves the device.

  Left to do: a run on your real laptop and phone once the Google setup is done.

### Phase 1: MVP, "write on laptop, see it on phone instantly, privately" (≈7 weeks)

> **Progress (29 Dec 2026):** the app now opens to the real three-pane layout instead of the spike (the spike is still at `/?spike`). Built and tested in the two-tab local demo: the workspace document, page documents, the main screens, and a phone-sized layout. Not yet tried on your real laptop and phone, because that needs the Google setup.

- [ ] Google sign-in on both devices; secure token storage
- [ ] Passphrase setup, recovery key, unlock flow, master key in OS secure storage
- [ ] Encryption layer for every uploaded file
- [ ] Local SQLite layer on both platforms
- [x] Workspace: notebooks / sections / pages: create, rename, delete, reorder. Deletes go to a Trash with Restore and "delete forever". Order uses fractional sort keys (`lib/sortkeys.ts`). Tests: `tests/workspace.test.ts` (two-device merges through the real encryption) and `tests/e2e/app.spec.ts`
- [ ] **Canvas v1:** text boxes anywhere, move, resize, pan/zoom, document-style start
- [ ] TipTap editor: rich text, headings, lists, checklists, undo/redo, markdown shortcuts, floating toolbar. **Done:** rich text, headings, lists, quotes, code blocks, undo/redo and markdown shortcuts, with a fixed toolbar; each page's text syncs live. **Left:** checklists (needs the TipTap task-list extension) and the floating toolbar
- [ ] Sync engine: **instant live channel** (Firebase) + permanent Drive copies; dirty tracking, catch-up after offline, Drive fallback, retry/backoff
- [ ] Restore everything on a fresh install. Works in the local demo (unit and end-to-end tests); still to check on a real device
- [ ] Sync + lock status indicator; "Sync now" / pull-to-refresh
- [ ] Quick Notes + phone quick-capture button
- [ ] Title search; recent pages; home screen
- [ ] Light + Dark themes, core animations. **Done:** all four themes (Light, Dark, Aurora, AMOLED) across the new screens. **Left:** core animations
- [ ] Windows installer + Android APK installed on your devices

**Exit criteria**
- A note written on the laptop appears on the phone in **under 1 second** when both apps are open and online.
- With the live channel switched off, sync still works through Drive (5–15 s).
- Edits made **offline on both devices** merge correctly, with **zero lost text** (including moved boxes).
- Files downloaded manually from Drive are **unreadable** (encrypted).
- Reinstall the phone app → sign in → enter passphrase → all notes come back.
- The app works fully in airplane mode.

### Phase 2: Daily-driver + first mind maps (≈6 weeks)
- [ ] Images, files and link cards on the canvas; encrypted upload queue; offline cache
- [ ] Guides/snapping, multi-select; **reading view** on phone
- [ ] Tables, code blocks, slash menu, note tags, links
- [ ] Permanent block IDs; `[[links]]` + backlinks panel; outline panel
- [ ] **Mind map v1:** automatic mind map of any page and any notebook; right / radial / top-down layouts; fold/unfold; click to jump; export PNG / SVG / Markdown / OPML
- [ ] Command palette, full-text search, filters
- [ ] Trash; version history (local snapshots + restore UI)
- [ ] Move/copy pages, section groups, favorites
- [ ] Fingerprint app lock; encrypted local DB on Android; change passphrase
- [ ] Share-into-app; "available offline" notebooks; Android background sync
- [ ] Devices list + Forget device; storage usage; device presence (which devices are online now)
- [ ] Send page by email; export Markdown/HTML; full ZIP backup; print
- [ ] **Design:** Aurora + AMOLED themes, accent picker, Mica sidebar, focus mode, notebook covers, fonts, accessibility pass

### Phase 3: Knowledge and visualization (≈5 weeks)
- [ ] **Editable mind maps:** edit in mind-map form and the page text updates; free mind maps on the canvas; convert mind map ↔ outline; branch focus
- [ ] Graph view (whole workspace + local graph for the current page)
- [ ] Timeline, calendar and daily notes; automatic date detection
- [ ] Due dates and reminders with local notifications
- [ ] Task board (To do / Doing / Done) across all notes; "All tasks" view
- [ ] Flashcards with spaced repetition
- [ ] Insights dashboard (streak, heatmap, stats)
- [ ] Presentation mode (page → slides; mind map walk-through)
- [ ] Smart collections, related notes, Mermaid diagrams

### Phase 4: Sharing and collaboration (≈4 weeks)
- [ ] Identity keys (publish public keys); per-notebook keys
- [ ] Share dialog: invite by email, Viewer / Editor roles, invite email through your mail app
- [ ] Accept invite; "Shared with me"; shared rooms with snapshot + updates
- [ ] Firebase Security Rules for members and roles, with emulator tests
- [ ] Live co-editing with cursors, selections and presence avatars
- [ ] Comments, replies, resolve; @mentions with in-app notifications
- [ ] Author colors in version history; "edited by"
- [ ] Change role / remove member with key rotation; optional safety code
- [ ] Shared attachments (encrypted chunks); backup of shared notebooks to each member's own Drive

**Exit criteria**
- You and a second Google account edit the same page at the same time and see each other's changes and cursors in under a second.
- A viewer can't change anything; the rules block it, not just the UI.
- Firebase contains only encrypted content.
- A removed member can't read new changes.

### Phase 5: Canvas and power (≈5 weeks)
- [ ] **Ink:** pen, highlighter, eraser, lasso, stylus pressure, palm rejection
- [ ] Sticky notes, shapes and arrows, backgrounds, minimap, lock / layer order
- [ ] Math, audio recording, page templates
- [ ] PDF / DOCX / PNG export; Markdown import
- [ ] Global quick-note hotkey, tray + start on login, multi-window
- [ ] Phone widget; voice notes; full quick-capture menu
- [ ] Encrypted local DB on Windows

### Phase 6: Later / nice-to-have
- [ ] Ink to shape; handwriting to text
- [ ] OCR search in images and PDFs; document scanner
- [ ] Email-to-note via Gmail label
- [ ] Wi-Fi sync between laptop and phone when the internet is down
- [ ] Share a single page (instead of a whole notebook)
- [ ] Import from OneNote and Evernote
- [ ] Locked sections (extra passphrase)
- [ ] Optional AI: AI mind map, summaries, action items, ask your notes, flashcard generation (free local model on the laptop)
- [ ] On-device semantic search; word cloud
- [ ] Import mind maps from FreeMind / XMind / OPML

---

## 15. Non-functional requirements

| Area | Target |
|---|---|
| Sync latency (both apps open, online) | **Under 1 s** (typically 0.1–0.5 s) through the live channel |
| Sync latency (live channel down) | Typically 5–15 s through the Drive fallback |
| Catch-up on app open | ≤ 2 s for a normal day's changes |
| Offline | 100% of features usable offline (except first sign-in and restore) |
| Data safety | No edit ever lost; 3 copies + local snapshots + Drive revisions |
| Privacy | All Drive and Firebase content end-to-end encrypted; minimal Google scopes |
| App start (cold) | ≤ 2 s on laptop, ≤ 3 s on a mid-range Android phone (excluding unlock) |
| Unlock | Passphrase unlock ≤ 1.5 s on the phone (Argon2 tuned for this) |
| Page open | ≤ 200 ms for pages already on the device |
| Canvas | Smooth 60 fps pan/zoom with 100+ items on a page |
| Mind map | Opens in ≤ 300 ms for a page with 500 items; smooth zoom and fold |
| Graph view | Smooth with 5,000+ pages |
| Collaboration | Up to ~5 people editing the same page at once without lag |
| Ink | Strokes follow the pen with no visible lag |
| Typing | No visible lag on long text boxes |
| Scale | 10,000+ pages, several GB of attachments (limited by your Drive space) |
| Design | WCAG AA contrast in all themes; respects reduce-motion and font scaling |

---

## 16. Testing strategy

| Level | What | Tools |
|---|---|---|
| Unit | Sort keys, Yjs helpers, dirty tracking, canvas math (zoom, guides, reading order) | Vitest |
| **Crypto** | Encrypt/decrypt round-trip, wrong passphrase, tampered file rejected, key wrap/unwrap, recovery key | Vitest |
| **Knowledge views** | Page → outline → mind map conversion; mind map edits change the right blocks; date detection; spaced-repetition scheduling | Vitest |
| **Live channel** | Instant delivery, reconnect catch-up, fallback to Drive when the relay is off, duplicate and out-of-order messages | Vitest + fake relay + Firebase emulator |
| **Security rules** | Non-members can't read rooms; viewers can't write; invites readable only by the invited email | Firebase emulator |
| **Sharing crypto** | Key wrap for invitee, key rotation on removal, matching safety codes | Vitest |
| **Collaboration** | Two Google accounts editing one page live: content, cursors, comments | Playwright (two browser contexts) |
| **Multi-device sync** | 2–3 simulated devices on an in-memory fake Drive: edit, move boxes, draw, go offline, reconnect, check identical result | Vitest + `FakeCloudProvider` |
| **Chaos / convergence** | Random edits, delays, dropped uploads, out-of-order downloads; all devices must converge | Custom harness |
| Drive integration | Real `appDataFolder` with a test Google account | Vitest (manual trigger) |
| UI / E2E | Setup, unlock, create notebook, canvas editing, search, trash, restore | Playwright |
| **Visual** | Screenshot tests of key screens in every theme | Playwright screenshots |
| Accessibility | Contrast checks, keyboard navigation | axe-core + manual |
| Device | Your Windows laptop + your Android phone (with stylus if available) | Manual checklist per build |
| Performance | 100-item canvas, long ink sessions, 10k-page workspace | Scripts + profiler |

---

## 17. Building and installing on your devices

Everything is built on your laptop and installed directly. There are no stores and no servers.

| Target | Build | Install |
|---|---|---|
| **Windows** | `npm run tauri build` → `.exe` installer | Run it. SmartScreen warns because the app is unsigned: click **More info → Run anyway**. Install new versions the same way |
| **Android** | `npx cap build android` → signed `.apk` | Copy to phone (USB / `adb install`), allow "Install unknown apps" once |

**Important:**
- **Back up the Android signing keystore.** Updates must be signed with the same key.
- **Store your recovery key safely** (printed, or in a password manager). Without the passphrase or the recovery key, Drive data can't be decrypted.
- Keep the source code in a **private** Git repository.
- Updates are manual: build, then install over the old version. Data is preserved.
- **Firebase setup (once):** create a free Firebase project, turn on Realtime Database and Google sign-in, and deploy `firebase/database.rules.json`. Step by step in `docs/google-cloud-setup.md`.
- **Sharing with others:** send them your `.apk` / `.exe` (e.g. as a Drive link). They sign in with their own Google account. Google may show an "unverified app" screen once because this is your personal app, not a published one; they click through it.

---

## 18. Cost

| Item | Cost | Why it stays free |
|---|---|---|
| Google account + Google Drive (15 GB) | **$0** | Free storage that comes with every Google account |
| Google Cloud project (sign-in + Drive API) | **$0** | No billing account needed |
| Firebase Spark plan (live channel + sign-in) | **$0** | The free plan has no billing account. Its limits (1 GB stored, 10 GB/month downloaded, 100 simultaneous connections) are hard stops, not charges |
| Server of your own / hosting / domain | **None** | Not needed |
| Android app (sideloaded) and Windows app (unsigned) | **$0** | No store fees, no signing certificate |
| AI (optional) | **$0** | Free open-source model running on your laptop |
| Fonts, icons, libraries | **$0** | Open source |

**Total: $0, guaranteed.**

**Rules that keep it at $0**
- **Never add a billing account or credit card** to Google Cloud or Firebase, and never upgrade Firebase to its pay-as-you-go (Blaze) plan. Without a billing account, Google *cannot* charge you anything.
- **Don't turn on paid-only products** (e.g. Cloud Storage for Firebase, which needs the paid plan). This plan doesn't use any.
- **No paid AI APIs.** AI runs locally on your laptop.
- **If a free limit is ever reached,** Firebase stops serving the over-limit part until the limit resets; it never sends a bill. The app automatically switches to Drive-only sync (5–15 s) until then. Nothing is lost.
- **Staying far inside the limits:**
  - Private live changes are deleted after 7 days (Drive keeps the permanent copy).
  - Shared rooms are compacted.
  - Shared attachments are capped at 5 MB each.
  - Settings shows Firebase and Drive usage and warns at 80%.
  - Typical personal use is roughly 20–50 MB stored and well under 1 GB/month downloaded, about 5% of the free limits.
- **If Google Drive fills up (15 GB),** the app warns at 80% and helps you find and remove large attachments. No paid upgrade needed.

---

## 19. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Sync bug causes data loss | 🔴 High | Each device writes only its own files; Yjs merge; local snapshots; Drive revisions; ZIP backup; local data kept until upload confirmed; chaos tests |
| Forgotten passphrase **and** lost recovery key | 🔴 High | Recovery key shown at setup with a confirmation step; any unlocked device can set a new passphrase; periodic reminder to check the recovery key is saved |
| Canvas is a big build (OneNote-level) | 🟠 Medium | Canvas data model in place from day one; features added in layers (text → images → ink → shapes) |
| Canvas awkward on a small phone screen | 🟠 Medium | Reading view (single column) by default for wide pages; canvas view for drawing/arranging |
| Many editors on one page slow things down | 🟠 Medium | Only the focused text box runs a live editor; others are static HTML; off-screen items not rendered |
| Ink lag in Android WebView | 🟠 Medium | Pointer Events with coalesced points, `perfect-freehand`, finished strokes cached; test with stylus during Phase 0 |
| Argon2 too slow on the phone | 🟡 Low | Tune parameters to ~1 s; unlock happens once per device (then Keystore/fingerprint) |
| Google OAuth app left in **"Testing"** mode: sign-in expires every 7 days | 🟠 Medium | Set consent screen to **"In production"**; only non-sensitive scopes, so no Google review. If an "unverified app" notice appears, click through it; it's your own app |
| Firebase free limits reached (1 GB stored, 100 connections) | 🟡 Low | Private live changes pruned after 7 days; shared rooms compacted; private attachments stay in Drive; shared attachments capped at 5 MB; usage shown in settings with an 80% warning; if a limit is ever hit, the app falls back to Drive-only sync instead of paying |
| Accidentally turning on something paid | 🟡 Low | No billing account exists, so Google can't charge; the setup guide lists exactly which free options to pick |
| Live channel unavailable (outage, blocked network) | 🟡 Low | Automatic fallback to Drive polling; nothing is lost, it's just slower |
| Someone swaps public keys to read a shared notebook | 🟡 Low | Optional safety-code check; rules allow only the signed-in user to publish their own key |
| Removed collaborator keeps old content | 🟡 Design | Same as any shared document: they keep what they had; key rotation blocks new content; share carefully |
| Collaborators see an "unverified app" screen | 🟡 Low | Expected for a personal app; they click through once; up to 100 users allowed |
| Sharing adds complexity | 🟠 Medium | Built in its own phase after sync and the data model are stable; private notebooks are unaffected |
| Android limits background sync | 🟡 Low | Always sync on open/resume; background sync is a bonus |
| Drive API rate limits / errors | 🟡 Low | Debounced uploads, backoff; single-user usage is far below quotas |
| Lost Android signing key | 🟡 Low | Back up keystore; worst case reinstall + restore from Drive |
| Phone lost or stolen | 🟠 Medium | Encrypted local DB + fingerprint lock; revoke app access at Google Account → Security → Third-party connections |
| Email-to-note needs Gmail access (restricted scope) | 🟡 Low | Optional P6; Google allows unverified apps for personal use with a warning screen |
| Two-way mind map editing is tricky (keeping map and text in step) | 🟠 Medium | Read-only mind map first (P2); editing in P3 using permanent block IDs; round-trip tests |
| AI could cost money or send notes outside your devices | 🟢 Avoided | AI runs only on a free local model on your laptop; nothing is paid and nothing leaves your devices |
| Big mind maps / graphs slow on the phone | 🟡 Low | WebGL graph; deep branches folded by default; local graph for the current page |
| Design polish takes longer than expected | 🟡 Low | Prototype first, freeze tokens early, polish pass at the end of each phase |

---

## 20. Next steps

All major decisions are made. Small choices still open:
- **App name and icon** ("Personal Notes" is the working name)
- **Default theme and accent color** (Aurora + violet proposed)
- **Default note font** (Inter proposed)

**Done in Phase 0 so far:** the design prototype, the project scaffold, the encryption layer, the sync engine with its tests, the Firebase security rules with their tests, and the setup guide. See the [Phase 0 checklist](#phase-0-design-and-setup-15-weeks).

**Done in Phase 1 so far:** notebooks, sections and pages (create, rename, reorder, delete, Trash), the page editor, the main three-pane screen with a phone-sized layout, and a start screen for the local demo or Google. See the [Phase 1 checklist](#phase-1-mvp-write-on-laptop-see-it-on-phone-instantly-privately-7-weeks).

**Done for version 8 (Drive-only):** Firebase removed from the app; Google sign-in without Firebase in the browser and natively on Android; a "Reconnect Google" banner; the project's own debug signing key; a new Google Cloud project `personal-notes-519210` with the Drive API on.

**What's next:**
1. **You:** review the design prototype and leave comments; then the design tokens are frozen.
2. **Finish the Google setup** in [`docs/google-cloud-setup.md`](docs/google-cloud-setup.md): sign-in screen, the web and Android clients, `app/.env.local`. Then test laptop (browser) ↔ phone (APK).
3. **You (optional):** install Rust (see [README](README.md)) so the Windows app can be built.
4. Then: try the app on your real laptop and phone.
5. Next Phase 1 steps that don't need the Google setup: checklists and the floating toolbar, Quick Notes, title search with recent pages and a home screen, then Canvas v1 (text boxes anywhere).

---

## 21. Revision history

| Version | Date | Change |
|---|---|---|
| 1 | 2026-12-02 | Initial plan: hosted backend (Supabase), email/password accounts, sharing, web app, app-store releases |
| 2 | 2026-12-02 | Personal use, no hosting: sync through your own Google Drive (`appDataFolder`); removed server, web app, sharing, stores; $0 cost |
| 3 | 2026-12-02 | Decisions confirmed: **Google Drive**, **Android**, **end-to-end encryption from day one**, **full-featured canvas page with premium design**. Added design system (§4), canvas design (§5), encryption design (§9); canvas data model; ink moved to P3; removed iOS and OneDrive |
| 4 | 2026-12-02 | Added **knowledge and visualization** (§6): automatic and editable mind maps, graph view, timeline, calendar and daily notes, task board, flashcards, insights, presentation mode, smart collections; optional privacy-first AI. New Phase 3 for these; canvas and power moved to Phase 4, later items to Phase 5; reminders moved to Phase 3; sections renumbered |
| 5 | 2026-12-02 | **Instant sync** and **sharing and collaboration** moved from non-goals to goals. Added a Firebase Realtime Database live channel (free, no server of your own) for sub-second sync, presence and shared notebooks; Drive stays the permanent store and fallback. Sharing uses per-notebook keys, Viewer / Editor roles, live cursors and comments (§9.9, §10.7, §11.4). New Phase 4 for sharing; canvas and power moved to Phase 5, later items to Phase 6 |
| 6 | 2026-12-02 | **Cost locked at $0:** no billing account or card anywhere; free limits are hard stops with automatic fallback to Drive-only sync; removed the paid-plan and cloud-AI options; AI now runs only on a free local model on the laptop; shared attachments capped at 5 MB; usage meter with an 80% warning (§18) |
| 7 | 2026-12-02 | **Phase 0 started.** Design prototype built (9 screens, 4 themes); app scaffolded; encryption, sync engine and Firebase rules written and tested; setup guide in `docs/`. Plan changes: invites are keyed by room (`invites/{emailKey}/{roomId}`, §11.4); tests live in `app/tests/` (§13) |
| 8 | 2026-12-31 | **Drive-only.** Firebase removed: no live channel, sync through Drive alone (about 5–10 s, §9.0). Google sign-in without Firebase: Google Identity Services in the browser, native Google Play services sign-in on Android. Sharing needs a redesign; desktop sign-in still to build. New Google Cloud project; setup guide rewritten |
