# AGENTS.md

Instructions for AI coding agents and human contributors working on Glosa.
Read this file, [DESIGN.md](DESIGN.md) and [docs/vocabulary.md](docs/vocabulary.md) before changing code.

## What Glosa is

A Markdown editor that uses GitHub repositories as its only storage. It gives people who don't
know Git the benefits of Git (history, drafts, publish proposals) through plain language and a
clean editor. Open source and self-hostable (laptop or VPS). Web first; an Electron app comes later.

## Commands

| Command             | What it does                                               |
| ------------------- | ---------------------------------------------------------- |
| `npm run dev`       | Web (Vite, :5173) and auth server (:8787) together         |
| `npm run lint`      | ESLint (typescript-eslint strict, react-hooks, jsx-a11y)   |
| `npm run format`    | Prettier write (`format:check` in CI)                      |
| `npm run typecheck` | `tsc` for the app, the server and the tooling configs      |
| `npm test`          | Vitest (core, i18n and server tests)                       |
| `npm run build`     | `dist/` (web) and `dist-server/` (server)                  |
| `npm start`         | Production server: serves `dist/` and the auth routes      |
| `npm run check`     | Everything CI runs. **Run this before you finish a task.** |
| `npm run desktop`   | Build and open the macOS app (see docs/desktop.md)         |

Node 24+ (see `.nvmrc`). npm is the package manager; commit `package-lock.json`.
Setup for GitHub/Google sign-in: [docs/self-hosting.md](docs/self-hosting.md).

## Architecture

```
server/            Stateless Node server (Hono). Sign-in (GitHub App, Google OIDC), encrypted
                   session cookie, GitHub token refresh, static files. No database, ever.
src/core/          Pure TypeScript. No React, no DOM-bound app code, no platform code.
  github/          GitHub API (Octokit core): repos, tree, blobs, save version
  auth/            AuthProvider interface
  storage/         KeyValueStore interface
  drafts/          Unsaved changes kept on the device
  markdown/        Frontmatter, line endings and blank-line tidying around the editor
src/platform/web/  Web implementations of the core interfaces (server auth, IndexedDB)
src/app/           App shell: routes, providers, TanStack Query hooks
src/features/      Screens and feature components (auth, repos, file-tree, editor, workspace)
src/state/         Zustand stores for UI preferences only
src/ui/            Small shared primitives (Button, Notice, Wordmark…)
src/i18n/          i18next setup and locale files (es, en)
src/styles/        tokens.css (DESIGN.md in code) and prose.css (rendered Markdown)
```

Data flow: `features → app/queries (TanStack Query) → core/github → GitHub REST API`.
The browser calls `api.github.com` directly with a short-lived token from `POST /api/github/token`.
The refresh token stays in the encrypted cookie on the server side.

**Desktop (macOS preview):** `desktop/` is an Electron app with its own `package.json`
(Electron never enters the web build or its CI). It serves the web build from `app://glosa/`;
`desktop/main.ts` signs in through the Glosa website (`/auth/desktop/*`: a sealed, PKCE-bound
code sent back to 127.0.0.1; refreshes go through the website) or with GitHub's device flow,
and keeps tokens in `safeStorage`, and
`desktop/preload.ts` exposes a small bridge that `src/platform/electron/` turns into a
`Platform` (`src/platform/types.ts`). `main.tsx` picks the platform. `core/` and the UI don't
know which one runs. See docs/desktop.md.

**Runtimes:** `server/app.ts` is runtime-neutral (web standards only: Web Crypto, fetch,
`btoa`). `server/index.ts` runs it on Node (dev, Docker, VPS) and adds static files;
`server/worker.ts` runs it on Cloudflare Workers, where Cloudflare serves `dist/`. Keep Node-only
APIs out of `app.ts`, `session.ts`, `config.ts` and `providers.ts`.

## Hard rules

1. **No database and no stored user content on the server.** GitHub is the only storage.
   The server may only hold what fits in the encrypted session cookie.
2. **`src/core/` stays portable.** No imports from React, `features/`, `state/`, `ui/`, `app/`
   or `platform/`. ESLint enforces this. Use `.ts` extensions on relative imports inside `core/`.
3. **Only Markdown is editable.** Every other file is view-only. Use `isEditable()` from `core/files.ts`.
   The exceptions are properties formats (`properties.glosa.yaml`), which have their own visual
   editor (`features/properties/FormatEditor`), and views (`*.view.glosa.yaml`, `features/views`).
4. **No hardcoded UI text.** Every string goes through i18next, in **all** locales (es, en).
   A test fails if locales have different keys.
5. **No Git jargon in the UI.** Use glossary terms via `$t(glossary:...)` nesting.
   New terms are added to `docs/vocabulary.md` as 🟡 and must be validated by the product owner.
6. **Follow DESIGN.md.** Only design tokens exist (Tailwind defaults are removed).
   No gradients, glassmorphism, Inter, centered hero cards, emoji or icon packs.
7. **Never render raw HTML from documents.** Raw HTML in Markdown is kept verbatim but shown
   as text (`features/editor/preserve.ts`). Never use `dangerouslySetInnerHTML` or `innerHTML`.
8. **Never lose Markdown.** The editor is WYSIWYG (TipTap + `@tiptap/markdown`). Anything it
   can't edit must be preserved byte for byte, and `features/editor/markdown.test.ts` must cover
   it. A new editor feature needs a round-trip test before it ships.
9. **Known libraries and providers only.** Before adding a dependency, check it is widely used,
   maintained and needed. Prefer the platform or a few lines of code. Pin exact versions.
   Mention every new dependency and why in the PR description.
10. **Strict TypeScript.** No `any`, no `@ts-ignore`, no non-null assertions to silence errors.
    `eslint-disable` needs a reason in the same comment.
11. **Secrets never reach the client bundle or the repo.** Only `.env.example` is committed.
12. **Accessibility is not optional.** Keyboard reachable, visible focus, labels on every control,
    native elements first (`<button>`, `<dialog>`, `<select>`).

## Conventions

- Components: function components, named exports, one main component per file, PascalCase file.
- Server state (anything from GitHub or the server) → TanStack Query in `app/queries.ts`.
  UI preferences → Zustand. Content never goes into Zustand or localStorage.
- Query keys are built with `queryKeys` in `app/queries.ts`. Blobs are cached by SHA forever.
- Tests live next to the code as `*.test.ts`. `core/` logic and server routes need tests.
- Commit messages: imperative, short subject (`Add history view`), body explains why.

## Product decisions already made

- Saving: changes are kept on the device continuously (IndexedDB). "Save version" creates a commit
  with a message the person writes (a sensible default is suggested). No automatic commits.
- Editor: a single WYSIWYG view (no source view, no split preview). Opening a file never marks
  it as changed; the first saved version may normalize style (e.g. `_x_` → `*x*`, `*` → `-`
  bullets, setext → `#` headings, reference links → inline links) without changing meaning.
- Creating documents and folders happens in place in the file tree (no dialog): the "+" menu
  adds a name field inside the focused folder (or the focused file's folder). Renaming is a
  double click (or F2) on the item, and is one atomic version built with the Git Data API, so a
  folder and everything inside it move together. Creating saves a version to GitHub right away. Folders are kept with a
  hidden `.gitkeep` file (Git has no empty folders); the file tree hides it. Only `.md` files
  can be created.
- The file list column can be hidden completely: the button at the start of the header, ⌘\\
  (Ctrl+\\) or quick open. On wide screens it collapses and stays collapsed on the device
  (`state/ui.ts`); on narrow screens it opens over the document. Creating a document shows it.
- The file tree has its own context menu (`ui/ContextMenu`, right click, the menu key or
  Shift+F10) instead of the browser's: open, new document/folder/properties format inside a
  folder, rename, delete. Deleting (also the Delete key) asks first, says how many files a
  folder takes with it and whether unsaved changes go too, and is one version (history keeps
  it). A folder left empty by a delete keeps a `.gitkeep`.
- Mermaid: a ` ```mermaid ` code block shows as a diagram, with a switch to see and edit
  its code (`features/editor/mermaid.ts`); the cursor entering it shows the code. Only the view
  changes, never the Markdown. Mermaid loads on demand, and its SVG is shown through an `<img>`
  (never inserted into the page), with plain-text labels.
- Moving: dragging a file or folder onto another folder in the tree (or onto the empty space,
  for the top level) asks first, saying from where to where, how many documents a folder takes
  and that relative links aren't rewritten; then it is one version, like renaming (unsaved
  changes, pending comments and conversations follow). Hovering a closed folder opens it.
- Tabs are in the person's order: drag them, or ⌥⇧← / ⌥⇧→ (views' own tabs too).
- Suggestions while typing use `ui/Combobox` (ARIA combobox), never the browser's datalist.
- Choices among Glosa's own controls (panels, toolbars) use `ui/Select` (ARIA select-only
  combobox: arrows, Home/End, typing a letter, Enter, Escape) instead of the browser's `<select>`.
- Uploaded images are saved right away to an `assets/` folder next to the document, with a
  unique name, and inserted as a relative path (`![alt](assets/x.png)`) that also works on
  github.com. Private-repo images are shown by resolving the path through the GitHub API.
- Open documents are tabs per repository and draft, remembered on the device. Inactive tabs stay
  mounted so undo history and scroll survive switching. Closing a tab never loses work.
- File history: a history button in each file's bar opens a resizable, closable third column
  with the file's versions (GitHub commits for that path), newest first, grouped by day, with
  unsaved changes on top. Whether it is open and its width belong to the tab (`state/tabs.ts`).
  It does not follow renames yet.
- Versions saved elsewhere (other people, Claude, github.com): the branch head is polled every
  10 s (`useWatchBranch`). An open document without unsaved changes shows the new version and
  says who saved it. With unsaved changes, both are combined line by line (three-way,
  `core/markdown/merge.ts`); when both changed the same lines, a banner asks the person to
  choose what to keep, part by part (`ResolveDialog`). The draft keeps the version it started
  from until then, so saving never silently overwrites someone else's version.
- Drafts (branches): the header shows where the person is (published version or a draft) and
  opens the drafts list (`features/drafts`): the published version, your drafts
  (`glosa/<login>/<name>`), Claude's (`claude/…`) and other people's, with what each has that the
  published version lacks. A draft's changes are reviewed file by file and paragraph by paragraph
  (`core/markdown/changes.ts`), then brought over: "Bring to X" into the current draft, "Publish"
  into the published version (a publish proposal when that branch is protected), "Update" from
  the published version. GitHub combines when it can (`POST /merges`); otherwise Glosa merges each
  document by paragraphs (`core/markdown/merge.ts`, units in `units.ts`) and asks only about parts
  both changed: keep one side, both, or write it again. The result is one version with both drafts
  as parents. Drafts are never deleted automatically; one with nothing left to publish can be.
  Comments that link to a draft (Claude's replies) show a card to review it.
- Properties (YAML frontmatter) are edited in the document's properties panel
  (`DocumentProperties`): values, and without a format also adding, renaming (double click),
  removing and nesting. Edits go through `core/markdown/frontmatter.ts`, which keeps comments,
  order and quoting; the body is never touched. A properties format (JSON Schema in YAML,
  `core/markdown/schema.ts`) fixes properties: `properties.glosa.yaml` for the `.md` files
  directly in its folder (not subfolders or README.md), `<name>.properties.glosa.yaml` for every
  `<name>.md` in its folder and below. Each document follows its nearest format (`formatFor`),
  minus `x-glosa.exclude`. With a format, only values change. Saving
  the format rewrites the affected documents in the same version (add with default, rename,
  remove after confirmation); kind changes never rewrite values. Nothing can stop others from
  skipping the format, so Glosa detects and repairs: issues in the panel, "Fix…" on the
  format's page (extra properties: remove, keep, or "it's property X"), and a mark when
  reviewing drafts. See docs/properties-format.md (with an optional GitHub check we only
  document, never install).
- Views (`features/views`, `core/views`): `<name>.view.glosa.yaml` shows a folder's documents
  (optionally only those a properties format governs, which then types the properties) as a
  table or a board, with filters, order, shown properties and grouping per view (like
  Obsidian's Bases, in our own declarative YAML). Edited cells, moved cards and the view's own
  settings stay on the device (`pendingViews`) until "Save version" writes them as one version,
  touching only the edited properties. Created from the "+" menu, a folder's context menu or ⌘P.
  See docs/views.md.
- News (`features/activity`): the drafts list is checked every 15 s while the page is visible
  (ETag, so unchanged answers are free 304s). When another draft gets versions, is created or
  is deleted, a short notice and the bell in the header say who and the version's message, with
  "Review changes" and "Open". The open draft and your own versions are left out. Only the
  acknowledged versions (names and SHAs) are kept on the device; news is rebuilt from GitHub.
  Webhooks would need a stateful server with live connections, which Glosa doesn't have.
- What changed (`features/recap`, `core/recap`, `core/github/recap.ts`, `server/recap.ts`): a header
  button opens a recap written by Gemini of what changed since the person's last visit to the
  space, 7 days back at most, with the dates it covers always in sight. The browser reads GitHub
  (the activity log gives the exact before and after of each draft, plus proposals), picks the
  changes that matter (documents first, no lockfiles) and sends one text to `POST /api/recap`; the
  server holds the key and the instructions. Off without `GEMINI_API_KEY`, and in the desktop app.
  Nothing is sent until someone opens it, and the AI isn't asked when nothing changed. Each point
  links to its versions and proposals; the AI's text is always shown as plain text. A visit ends
  after 30 minutes away; only its times are kept, on the device (`glosa:visit:…`).
- Comments: each conversation is a GitHub issue labeled `glosa` (replies are issue comments,
  resolving closes it). Glosa's data (path, quote with context) is a hidden HTML comment at the
  top of the issue body (`core/comments/format.ts`); on github.com it reads as a normal issue.
  Quotes are anchored W3C-style (exact text + prefix/suffix) against the editor's plain text and
  painted as decorations, so comments never change the Markdown. Comments on text that isn't
  saved yet stay on the device and are published when the version is saved; discarding the
  changes discards them. Everyone needs a GitHub account to comment.
- Claude in comments: Claude answers when a space has a GitHub Actions workflow running
  `anthropics/claude-code-action` (`core/github/claude.ts` reads `.github/workflows` on the
  default branch). The @ list offers Claude first and says whether it will answer here (new
  conversations and replies are separate triggers); typing its trigger phrase shows a note
  before sending. Glosa never writes workflows or secrets.
- New spaces: created from the spaces page with the "Repository creation" permission (never
  "Administration", which could delete repositories). Repos start with `auto_init` (a README),
  so they have a default branch. If the installation only covers selected repositories, Glosa
  explains how to give it access; without the permission it offers GitHub's own form.
- Visual direction "Blue pencil" (see DESIGN.md): white paper, ink, blue pencil for annotations,
  correction red only for unsaved changes/errors. The signed-out `/` is the landing page;
  `/self-hosting` is a public installation guide (keep it in sync with docs/self-hosting.md).
  Run the avoid-ai-design scanner on UI changes when the skill is installed.
- Sign-in: GitHub, or Google plus a mandatory GitHub connection. Google never grants repo access.
- GitHub App (not an OAuth App): per-repository access chosen by the person at install time.
- Multi-locale from day one: Spanish and English.
- Private repositories are supported.
- Analytics (PostHog) is optional and off without a token. It sends only named events, never
  document text, names of spaces or files (addresses are redacted in
  `platform/web/analytics-privacy.ts`), emails, clicks or recordings. Nothing is stored on the device.
  Use `track()` from `platform/web/analytics.ts`; posthog-js is loaded on demand.
