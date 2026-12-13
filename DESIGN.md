# Glosa design system: "Blue pencil"

A _glosa_ is a note written in the margin of a text to explain or comment on it. Glosa's visual
world is **the copy editor's desk**: white paper, black ink, and the editor's blue pencil for
every annotation. Correction red appears only where something changed and isn't saved yet.
Glosa should feel like a careful editor at work, not like a SaaS dashboard.

The tokens below are implemented in [`src/styles/tokens.css`](src/styles/tokens.css).
Tailwind's default palette, fonts, radii and shadows are **removed**, so only these tokens exist.
If you need a new token, add it to both files in the same change.

> History: the first system (cream paper, high-contrast serif, vermilion, all-caps mono labels)
> landed in the "tasteful AI" defaults named by the `frontend-design` and `avoid-ai-design`
> skills (SD1, SD2, SD4). This direction replaced it. Check new work with
> `node .agents/skills/avoid-ai-design/scripts/detect.mjs src` when the skill is installed.

## Principles

1. **The document is the interface.** Chrome (bars, panels, buttons) is quiet and thin.
   The text gets the space, the contrast and the best typeface.
2. **Blue pencil annotates.** Comments, links, focus and selection are blue pencil (`lapis`,
   `note`). Anything a person adds _about_ the text is blue.
3. **Red means change.** Correction red (`rubric`) marks unsaved changes, errors and destructive
   actions. Nothing else. Never decoration, never a brand color.
4. **Notes go in the margin.** Secondary information (help, warnings, history, comments) appears
   beside or under what it's about: a thin rule on the left and smaller text, set inline.
   Not toasts.
5. **Plain words.** No Git jargon in the UI. See [docs/vocabulary.md](docs/vocabulary.md).
6. **Calm, not cute.** No illustrations, emoji, confetti or bouncy animation.

## Color

| Token            | Light     | Dark      | Use                                                  |
| ---------------- | --------- | --------- | ---------------------------------------------------- |
| `paper`          | `#fbfbf8` | `#1e1e1c` | Page background (white paper / graphite)             |
| `paper-raised`   | `#ffffff` | `#262624` | The document page, dialogs, panels                   |
| `paper-sunken`   | `#f1f1ec` | `#171716` | Sidebar, code blocks, hover                          |
| `rule`           | `#e3e3de` | `#34342f` | Hairlines, dividers                                  |
| `rule-strong`    | `#c9c9c2` | `#4a4a44` | Input borders, outline buttons                       |
| `ink`            | `#1d1d1b` | `#edede8` | Body text, primary buttons, the open document's rule |
| `ink-muted`      | `#605f59` | `#aaa9a1` | Secondary text (AA everywhere)                       |
| `ink-faint`      | `#85847d` | `#82817a` | Non-essential text only (below AA on some surfaces)  |
| `lapis` / `note` | `#2357c6` | `#93b3f6` | **Blue pencil**: comments, links, focus, selection   |
| `note-wash`      | `#e4ecfb` | `#22304d` | Commented text, selection background                 |
| `rubric`         | `#c42b1c` | `#f07563` | **Correction red**: unsaved changes, errors, destroy |
| `rubric-wash`    | `#fbe5e2` | `#3d2420` | Removed text in diffs                                |
| `verdigris`      | `#2a6b3f` | `#86bd95` | Added text in diffs                                  |
| `on-ink`         | `#ffffff` | `#1e1e1c` | Text on `ink` backgrounds                            |

The dark theme is graphite (the desk with the lamp off): neutral greys, not navy, and the same
job for each color. Both themes keep body text at WCAG AA or better.

**File types.** Each file in the tree and in tabs shows its extension as a small lowercase tag
(`md`, `png`) colored from `--ext-1` … `--ext-8`: blue pencil, verdigris, ochre, teal, olive,
umber, indigo, slate. The color comes from a stable hash of the extension; Markdown is always
`--ext-1`. There is no red in this palette: red means change. Every tag color meets AA on every
surface, in both themes. Folders use the folder icon; files without an extension, a page icon.

## Typography

| Role    | Family                   | Where                                        |
| ------- | ------------------------ | -------------------------------------------- |
| `serif` | IBM Plex Serif 400–700   | Documents, headings, the landing's headlines |
| `sans`  | IBM Plex Sans (variable) | The interface: buttons, labels, menus, notes |
| `mono`  | IBM Plex Mono 400        | Code only: code blocks, YAML, version ids    |

One superfamily, IBM Plex, drawn to carry an engineering company's documents and its code in
one voice: exactly Glosa's job, Markdown documents that live in Git. The serif reads well at
length on screen, the sans stays clear at small UI sizes, and the three share proportions, so
documents, interface and code feel like one hand. Plex Serif is static: weights between steps
(the document's 560 and 650) resolve to the next weight up.
Fonts are self-hosted through Fontsource. **Never load fonts from a CDN** (privacy, self-hosting).

| Token     | Size / line height | Use                          |
| --------- | ------------------ | ---------------------------- |
| `meta`    | 12 / 16            | Metadata, status, hints      |
| `ui`      | 14 / 20            | Interface default            |
| `body`    | 17 / 27.2          | Document text                |
| `lede`    | 20 / 28            | Intro paragraphs, list items |
| `title`   | 28 / 34            | Screen titles                |
| `display` | 44–52 / 1.08       | The landing's headline only  |

**Labels are sentence case in the interface face** (`text-meta font-semibold`), never ALL CAPS,
never mono. Keep a label only when it says something the heading doesn't. Mono is for code a
reader actually reads (code blocks, YAML, short version ids, a repository's technical name).
Don't join metadata with middle dots; use separate elements or a real sentence.

Document text is set at a 68ch measure. Headings in documents use weight 500–600.

## The signature: the proofreader's caret

The wordmark is "Glosa" in IBM Plex Serif followed by a caret (‸) in blue pencil: the mark a copy
editor draws to say "insert here". It's Glosa's one decorative gesture; don't add others.

## Space, shape, depth

- 4px base grid (Tailwind's default spacing scale).
- Corners are slightly rounded: noticeable, never soft or pill-shaped.

  | Token          | Radius | Use                                              |
  | -------------- | ------ | ------------------------------------------------ |
  | `rounded-sm`   | 4px    | Buttons, inputs, selects, tags, tree rows, chips |
  | `rounded-md`   | 6px    | Blocks: code, tables, images, tab tops, panels   |
  | `rounded-lg`   | 8px    | Dialogs and menus                                |
  | `rounded-full` | —      | Status dots only                                 |

- Anything with a visible border gets a radius. Layout panes (sidebar, editor) stay square.
- One shadow, `shadow-sheet`, only for dialogs, menus and floating buttons.
- Borders are 1px hairlines in `rule`. The open document and notices use a 2px left rule.

## Icons

A tiny in-house set in `src/ui/icons.tsx`: 16px grid, 1.5px stroke, round caps and joins,
`currentColor`. Use an icon only where it identifies an action faster than a word; always with
a text label or an accessible name. Never add an icon library.

Where icons go: every menu item (create, file actions, account); a screen's main action and its
undo (Save version, Discard); the actions that move work between drafts (Review changes, Bring,
Publish, Update); icon-only toggles (comments, history, news). Not on ordinary text buttons
(Cancel, Close, Open), and never as decoration in body text. 14px inside `xs` buttons.

## Layout

- **Workspace:** header, resizable file tree, the document, and one optional side column
  (history or comments) per tab. The document area is one visual editor at a 68ch measure.
- **Landing** (signed-out `/`): left-aligned hero with the headline and sign-in, and as its image
  Glosa itself: a page with a passage marked in blue pencil, its margin note and its history,
  drawn with the product's own components. Then "Git, without the jargon" as a real table,
  then "your documents stay yours" as a definition list. No feature-card grids.
- Works from 360px wide. The file tree and side columns become overlays below `md`.

## Components

- **Buttons:** `primary` (ink fill) for the one main action on screen; `outline` for the
  alternative; `quiet` (text only) for everything else. One primary per view. No arrows on CTAs.
  Sizes are a prop, never height or padding classes on top: `lg` 40px (landing calls to
  action), `md` 36px (a screen's main actions; quiet 32px), `sm` 32px (panels, notices,
  dialogs' secondary rows), `xs` 28px with `meta` text (list rows, cards).
- **Bars:** the header is 48px; tab bar and file-tree header 36px (they line up); every
  document, history, comments and format toolbar 44px with 16px side padding.
- **Dialog:** header `px-6 pt-6 pb-4` with a rule below, body `p-6`, footer `px-6 py-4` with a
  rule above and actions on the right, so buttons line up with the content. Small dialogs are
  one `p-6` block: title, description at `mt-2`, first field `mt-5`, fields `mt-4` apart,
  label to input `mt-2`, actions `mt-6`.
- **Menus** show an item's shortcut on the right in `ink-faint`, as native menus do.
- **Counts and badges** use `text-micro` (11px) and `rounded-sm`; `rounded-full` stays for dots.
- **Tags** ("You're here", "Pending", counts, list values) are filled, never outlined:
  `note-wash` with `ink` when they're about you or this place, `paper-sunken` otherwise.
- **Selection in lists and the file tree** is a `note-wash` fill (the same as selected text),
  never a frame. The document open in the editor is raised (`paper-raised`) with a short 2px ink
  rule inside the row.
- **Notice:** inline, 2px left rule (`rule-strong`, or `rubric` for problems).
- **Dialog:** native `<dialog>`, `paper-raised`, `rounded-lg`, `shadow-sheet`.
- **Status:** a 6px dot (`rubric` when there are unsaved changes) plus a short label.

## Motion

Motion explains a change of state; it never decorates. Color transitions of 100ms on hover. One
orchestrated moment on the landing (the blue-pencil mark draws in, then its note appears).
Beyond that, a short vocabulary (`src/styles/motion.css`), and nothing else:

- **Panels and menus** open with a fade and a 4px drop in 180ms. Menus close at once; panels
  that stay open for reading (news) close in 120ms.
- **Dialogs** rise 6px over a backdrop that fades in (200ms) and close at once.
- **Things that appear in place** (notices, side columns) fade in (160ms), without moving.
- **Something arriving on its own** (news) marks itself once: a count grows in (200ms), the bell
  swings once (400ms), a margin note reveals from what it's about. Nothing loops or repeats.
- **Unseen becomes seen** as fresh blue-pencil ink drying: the `note-wash` fades over 1.5s.
- Easing `cubic-bezier(0.16, 1, 0.3, 1)` for arrivals; exits are faster than entrances. No bounce,
  no elastic, no staggered lists, no page-load choreography.

`prefers-reduced-motion` removes movement (sliding, swinging, growing) but keeps fades and color
changes that carry meaning. Elements using the vocabulary carry `data-motion`.

## Keyboard

Every frequent action has a shortcut, listed in one place (`SHORTCUTS` in
`src/ui/shortcuts.ts`) and shown where the action lives: on the right of menu items, in the
button's tooltip, and as `aria-keyshortcuts`. ⌘/ (Ctrl+/) lists them all. Labels follow Apple's
order on Macs (⌥⇧⌘) and `Ctrl+Alt+Shift+` elsewhere. ⌘F stays the browser's find (people search
the document with it) and ⌘K stays "insert link", as in every writing tool. Never take a shortcut the browser or the
system keeps (⌘N, ⌘T, ⌘W, ⌘⇧C, ⌥⌘H…), and never override typing inside the document beyond
the formatting shortcuts people expect.

| Shortcut | Action                                       |
| -------- | -------------------------------------------- |
| ⌘S       | Save version (the visible document)          |
| ⇧⌘D      | Drafts                                       |
| ⌥⌘N      | New document in the folder in focus          |
| ⌥⌘M      | Comment on the selection                     |
| ⌘,       | Settings                                     |
| ⌘/       | Keyboard shortcuts                           |
| F2       | Rename the item in focus in the file tree    |
| Delete   | Delete the item in focus (asks first)        |
| ⇧F10     | Actions for the item in focus (context menu) |

## Accessibility

- Visible focus everywhere: 2px `lapis` outline, 2px offset. Rows in trees, lists and tab
  strips draw it inside (`-2px`, `.focus-inset`), following their corners.
- Every control has an accessible name. Icon-only buttons are not allowed without a label.
- Dialogs use native `<dialog>` (focus trap and Escape for free).
- Language of the page follows the selected locale (`<html lang>`).

## Don't

- No cream, parchment, beige or sand grounds; no navy or slate grounds; no espresso + orange.
- No gradients as decoration, no glassmorphism, blur, glow or orbs.
- No Inter, Roboto or system-ui as the brand font, and no default Tailwind palette.
- No ALL-CAPS eyebrows, no mono labels, no `A · B · C` metadata strings, no `→` on links.
- No accenting one word of a headline. No decorative 01 / 02 / 03.
- No centered hero cards, no grids of identical feature cards, no fake window chrome.
- No emoji or illustrations. No icon libraries; only the in-house set, only where needed.
- No toasts for important information: put it inline, where it applies.
- No Git words in the UI (commit, branch, merge, pull request, push), except the landing's
  table that explains them. Use the glossary.
