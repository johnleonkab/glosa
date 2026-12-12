# Glosa design system

A _glosa_ is a note written in the margin of a manuscript to explain or comment on the text.
That is the whole visual idea: **a page of writing, with its history in the margin.**
Glosa should feel like paper, ink and a careful editor, not like a SaaS dashboard.

The tokens below are implemented in [`src/styles/tokens.css`](src/styles/tokens.css).
Tailwind's default palette, fonts, radii and shadows are **removed**, so only these tokens exist.
If you need a new token, add it to both files in the same change.

## Principles

1. **The document is the interface.** Chrome (bars, panels, buttons) is quiet and thin.
   The text gets the space, the contrast and the best typeface.
2. **Red means change.** Vermilion (`rubric`) is the color of a medieval rubricator's ink.
   It marks things that changed or need attention: unsaved state, diffs, the current file, errors.
   It is never decoration and never the default button color.
3. **Notes go in the margin.** Secondary information (help, warnings, history) appears as a
   gloss: a thin rule on the left and smaller text, set inline. Not floating cards, not toasts.
4. **Plain words.** No Git jargon in the UI. See [docs/vocabulary.md](docs/vocabulary.md).
5. **Calm, not cute.** No illustrations, emoji, confetti or bouncy animation.

## Color

| Token            | Light     | Dark      | Use                                                 |
| ---------------- | --------- | --------- | --------------------------------------------------- |
| `paper`          | `#f5f0e6` | `#18160f` | Page background                                     |
| `paper-raised`   | `#fbf8f2` | `#211e17` | Document page, dialogs                              |
| `paper-sunken`   | `#ece5d7` | `#12100b` | Sidebar, code blocks, hover                         |
| `rule`           | `#d8cdb9` | `#353026` | Hairlines, dividers                                 |
| `rule-strong`    | `#b9ac94` | `#4d473a` | Input borders, outline buttons                      |
| `ink`            | `#1e1b16` | `#ebe4d4` | Body text, primary buttons                          |
| `ink-muted`      | `#5c564b` | `#a59e8e` | Secondary text                                      |
| `ink-faint`      | `#857d6e` | `#7a7364` | Metadata, placeholders, read-only files             |
| `rubric`         | `#a8321c` | `#e06a4f` | **Change**: unsaved dot, current file, removed text |
| `rubric-wash`    | `#f3dcd3` | `#3a1f17` | Selection, removed-line background                  |
| `verdigris`      | `#2f6a45` | `#7fb68f` | Added text in diffs                                 |
| `verdigris-wash` | `#dbe9dc` | `#1d2e22` | Added-line background                               |
| `lapis`          | `#2b4c8c` | `#8eaee6` | Links, focus ring                                   |
| `on-ink`         | `#fbf8f2` | `#18160f` | Text on `ink` backgrounds                           |

The three accent pigments (vermilion, verdigris, lapis) are the classic manuscript pigments.

**File types.** Each file in the tree and in tabs shows its extension as a small mono tag
(`MD`, `PNG`) colored from `--ext-1` … `--ext-8`: lapis, verdigris, ochre, teal, olive, umber,
indigo, slate. The color comes from a stable hash of the extension, so the same extension always
has the same color; Markdown is always `--ext-1`. There is deliberately no red in this palette:
red means change. Every tag color meets WCAG AA on every surface, in both themes. Folders use the
folder icon (open or closed); files without an extension use the plain page icon.
Dark mode follows the OS (`prefers-color-scheme`). Both themes must keep body text at WCAG AA
contrast or better; `ink-faint` is for non-essential text only.

## Typography

| Role    | Family                      | Where                                        |
| ------- | --------------------------- | -------------------------------------------- |
| `serif` | Newsreader (variable, opsz) | Documents (the editor), page titles          |
| `sans`  | IBM Plex Sans 400/500/600   | Interface: buttons, labels, menus            |
| `mono`  | IBM Plex Mono 400/500       | Metadata: paths, dates, branch names, status |

Fonts are self-hosted through Fontsource. **Never load fonts from a CDN** (privacy, self-hosting).

| Token     | Size / line height | Use                          |
| --------- | ------------------ | ---------------------------- |
| `meta`    | 12 / 16            | Metadata, status, hints      |
| `ui`      | 14 / 20            | Interface default            |
| `body`    | 17 / 27.2          | Document text                |
| `lede`    | 20 / 28            | Intro paragraphs, list items |
| `title`   | 28 / 34            | Screen titles                |
| `display` | 44 / 1.05          | Sign-in headline only        |

Document text is set at a 68ch measure. Headings in documents use weight 500–600, never bold 700+.

## Space, shape, depth

- 4px base grid (Tailwind's default spacing scale).
- Corners are slightly rounded: noticeable, never soft or pill-shaped.

  | Token          | Radius | Use                                              |
  | -------------- | ------ | ------------------------------------------------ |
  | `rounded-sm`   | 4px    | Buttons, inputs, selects, tags, tree rows, chips |
  | `rounded-md`   | 6px    | Blocks: code, tables, images, tab tops           |
  | `rounded-lg`   | 8px    | Dialogs and menus                                |
  | `rounded-full` | —      | Status dots only                                 |

- Anything with a visible border gets a radius (tables use separate borders so the frame can
  round). Layout panes (sidebar, editor) stay square: they are the page, not objects on it.
- One shadow, `shadow-sheet`, only for dialogs and menus (paper lifted off the desk).
- Borders are 1px hairlines in `rule`. The current file and notices use a 2px left rule.

## Icons

A tiny in-house set in `src/ui/icons.tsx`: 16px grid, 1.5px stroke, round caps and joins,
`currentColor`. Use an icon only where it identifies an action faster than a word (create
document, create folder); always next to a text label or with an accessible name.
Never add an icon library.

## Layout

- **Workspace:** 48px header · 288px sunken sidebar (file tree) · document area.
  The document area is one visual editor: a thin formatting toolbar above a page set at 68ch.
  There is no source view and no split preview: what you see is the document.
- **Screens without a workspace** (sign-in, repo picker) are left-aligned on an editorial grid
  with a wide left offset (`lg:pl-[12vw]`) and an optional margin note. Never a centered card.
- Works from 360px wide. The sidebar becomes a toggled panel below `md`.

## Components

- **Buttons:** `primary` (ink fill) for the one main action on screen; `outline` for the
  alternative; `quiet` (text only) for everything else. One primary per view.
- **Notice:** inline gloss, 2px left rule (`rule-strong`, or `rubric` for problems).
- **Dialog:** native `<dialog>`, `paper-raised`, `shadow-sheet`.
- **Status:** a 6px dot (`rubric` when there are unsaved changes) plus a mono label.

## Motion

Color transitions of 100ms on hover. Nothing slides, bounces or fades in.
`prefers-reduced-motion` turns transitions off.

## Accessibility

- Visible focus everywhere: 2px `lapis` outline, 2px offset.
- Every control has an accessible name. Icon-only buttons are not allowed without a label.
- Dialogs use native `<dialog>` (focus trap and Escape for free).
- Language of the page follows the selected locale (`<html lang>`).

## Do

- Let the text breathe: generous margins around documents, tight chrome around them.
- Use `rubric` sparingly so it keeps its meaning.
- Prefer one hairline over a box; prefer whitespace over a hairline.
- Use mono for anything machine-like (paths, dates, sizes), serif for anything human-written.

## Don't

- No purple, blue-to-purple or any gradients. No glassmorphism or blur.
- No Inter, Roboto, system-ui as the brand font, and no default Tailwind palette.
- No centered hero cards, no grids of identical feature cards, no "bento" layouts.
- No emoji or illustrations in the UI. No icon libraries; only the in-house set, only where needed.
- No toasts for important information: put it inline, where it applies.
- No shadows on cards, buttons or the sidebar.
- No Git words in the UI (commit, branch, merge, pull request, push). Use the glossary.
