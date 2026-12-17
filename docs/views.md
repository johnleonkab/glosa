# Views

A view file (`<name>.view.glosa.yaml`) shows a folder's Markdown documents through their
properties (YAML frontmatter), as a **table** or a **board**. It is Glosa's take on Obsidian's
Bases: plain YAML in the repository, so people, Claude and CI can read and write it too.

## The file

```yaml
source:
  folder: . # relative to the view file's folder; documents at any depth
  format: properties.glosa.yaml # optional, relative too
views:
  - name: All
    layout: table # table | board
    properties: [file.name, status, owner, date] # optional: shown properties, in order
    filters:
      - { property: status, op: is-not, value: done }
    sort:
      - { property: date, direction: desc }
    group: status # table: optional row groups
  - name: Board
    layout: board
    group: status # board: one column per value
    properties: [owner, date] # what each card shows
    order: [doing, idea, done, null] # optional: column order (null is "No value")
```

- **source.folder**: which documents (Markdown files in that folder and below).
- **source.format**: only the documents that properties format governs. Their properties then
  take the format's kinds (options become a select, dates a date picker…). Without a format,
  kinds are guessed from the values.
- **properties**: names in the frontmatter; `a.b` reaches into a group. `file.name` and
  `file.folder` are the document's own name and folder. Without `properties`, a table shows every
  property and a card shows the first few.
- **filters** (all must hold): `is`, `is-not`, `contains` (text, case-insensitive), `empty`,
  `not-empty`, `gt` and `lt` (numbers as numbers, dates and text in order). On a list, `is`
  means "has this item".
- **sort**: by one property after another; documents without a value always go last.
- **group**: in a table, rows grouped by value; on a board, its columns. A board's columns are
  the format's options for that property (or yes/no), then other values found, then "No value".

- **order** (board): the columns' order, set by dragging a column's name or with its menu
  ("Move left/right"). Columns not listed follow in their usual order.

While typing a filter's value, Glosa offers the values the documents have (folders for
`file.folder`). In the app a view is shown by its own name: `Hoja de ruta.view.glosa.yaml` is
"Hoja de ruta", with a table icon, in the file tree, tabs and ⌘P; renaming keeps the ending.

Keys Glosa doesn't know are kept as they are.

## Editing

Cells of a table are edited in place, and dragging a card to another column (or "Move to…" from
the keyboard) changes that property. Changing a view's filters, order, properties or adding
views changes the view file. None of this is saved right away: it is kept on the device
(IndexedDB, like any unsaved change) and "Save version" writes every changed document and the
view file as **one version**, on top of the draft's latest version, touching only the edited
properties (`core/markdown/frontmatter.ts` keeps comments, order and quoting; the body never
changes). Documents that someone else changed meanwhile keep their other changes.

A document open in another tab with unsaved changes combines with the new version as usual.

## Limits

A view loads up to 500 documents (their contents are cached by SHA, so only the first load is
slow). Formulas and embedding views in documents are not there yet.
