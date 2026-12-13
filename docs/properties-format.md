# Properties formats

A folder can fix the properties (YAML frontmatter) of its Markdown documents with a file named
`properties.glosa.yaml` inside it. Glosa reads it, edits it visually, and keeps the folder's
documents in line with it.

## What it governs

Two kinds of format file:

- `properties.glosa.yaml` governs the `.md` files **directly** in its folder. Subfolders are
  free (an `assets/` folder, for example). `README.md` is left out.
- `<name>.properties.glosa.yaml` governs every `<name>.md` in its folder **and all its
  subfolders**, at any depth. For example, with

  ```
  changes/
    intent.properties.glosa.yaml   → every intent.md under changes/
    spec.properties.glosa.yaml     → every spec.md under changes/
    login/intent.md
    login/spec.md
  ```

Each document follows only its **nearest** format: in its own folder, the one named after it,
then `properties.glosa.yaml`; then, going up folder by folder, only formats named after it.
Paths listed under `x-glosa.exclude` (relative to the format's folder, like `login/intent.md`)
are left out.

Every governed document has **exactly** the format's properties: none missing, none extra.
Properties marked "needs a value" can't be empty. Formats only cover properties, not the
document's text.

## The file

It is [JSON Schema](https://json-schema.org) (draft 2020-12) written in YAML, so editors, CI and
Claude can read it too. Glosa writes this shape:

```yaml
$schema: https://json-schema.org/draft/2020-12/schema
type: object
properties:
  title: { type: string, minLength: 1 } # text that needs a value
  status: { type: [string, 'null'], enum: [draft, done, null], default: draft }
  date: { type: [string, 'null'], format: date }
  tags: { type: [array, 'null'], items: { type: string } }
  author:
    type: object
    properties:
      name: { type: [string, 'null'] }
    required: [name]
    additionalProperties: false
required: [title, status, date, tags, author] # every property, always
additionalProperties: false
x-glosa:
  exclude: [index.md]
```

Kinds Glosa edits: text, number (`integer` for whole numbers), yes/no, date (`format: date`),
date and time (`date-time`), link (`uri`), email, list of texts, and group (nested object).
`'null'` in `type` means the property may be empty. Other JSON Schema keywords are kept as they
are, but Glosa doesn't check them.

## Changing the format

Saving the format in Glosa writes one version with the format and every document it affects:
new properties are added (with their default, or empty), renamed ones are renamed, removed ones
are removed (after a confirmation that says how many values go). Changing a property's kind or
options never rewrites values: documents whose values no longer fit point it out.

## When someone skips the format

Git and GitHub can't stop a change that ignores the format: Claude, github.com or a `git push`
can write anything. Glosa doesn't block, it shows and repairs:

- A document that doesn't follow its format says so in its properties panel, with
  "Add the missing ones", and for each extra property "It's the property…" (a rename made
  elsewhere) or "Delete".
- The format's page lists the folder's documents that don't follow it, and "Fix…" brings them
  all back in one version: missing properties are added; for each extra property you choose to
  remove it, keep it, or say which property it really is. Values of the wrong kind are listed
  to fix by hand.
- Reviewing another draft (for example Claude's) marks the documents that don't follow their
  folder's format before you bring them over or publish them.
- If the format itself can't be read, Glosa says so and lets properties be edited freely until
  it is fixed.

### Telling Claude

Claude reads `CLAUDE.md`. A line like this helps:

> Markdown files governed by a `properties.glosa.yaml` (same folder) or a
> `<name>.properties.glosa.yaml` (any folder above, for `<name>.md`) must have exactly the
> properties that JSON Schema describes. See docs/properties-format.md.

### Blocking it on GitHub (optional)

Glosa never adds workflows to your repository. If you want GitHub to refuse publish proposals
whose documents don't follow their format, add this check yourself and make it required in the
branch protection of the published version.

`.github/workflows/properties.yml`:

```yaml
name: Properties format
on: [pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm install --no-save yaml@2 ajv@8 ajv-formats@3
      - run: node .github/scripts/check-properties.mjs
```

`.github/scripts/check-properties.mjs`:

```js
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { posix } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';

const FOLDER_FORMAT = 'properties.glosa.yaml';
const NAMED_SUFFIX = '.properties.glosa.yaml';
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir || '.')) {
    if (name === '.git' || name === 'node_modules') continue;
    const path = dir ? `${dir}/${name}` : name;
    if (statSync(path).isDirectory()) walk(path);
    else files.push(path);
  }
})('');
const all = new Set(files);

/** Nearest format: own folder (named, then folder-wide), then named ones in folders above. */
function formatFor(file) {
  const stem = posix.basename(file).replace(/\.[^.]+$/, '');
  let dir = posix.dirname(file) === '.' ? '' : posix.dirname(file);
  for (let own = true; ; own = false) {
    const named = dir ? `${dir}/${stem}${NAMED_SUFFIX}` : `${stem}${NAMED_SUFFIX}`;
    if (all.has(named)) return named;
    const folder = dir ? `${dir}/${FOLDER_FORMAT}` : FOLDER_FORMAT;
    if (own && all.has(folder)) return folder;
    if (!dir) return null;
    dir = posix.dirname(dir) === '.' ? '' : posix.dirname(dir);
  }
}

const compiled = new Map();
let failed = 0;
for (const file of files) {
  if (!file.endsWith('.md')) continue;
  const format = formatFor(file);
  if (!format) continue;
  if (!compiled.has(format)) {
    const schema = parse(readFileSync(format, 'utf8'));
    compiled.set(format, { schema, validate: ajv.compile(schema) });
  }
  const { schema, validate } = compiled.get(format);
  const base = posix.dirname(format) === '.' ? '' : `${posix.dirname(format)}/`;
  const relative = file.slice(base.length).toLowerCase();
  const excluded = (schema['x-glosa']?.exclude ?? []).map((e) => e.toLowerCase());
  const folderWide = posix.basename(format) === FOLDER_FORMAT;
  if (excluded.includes(relative)) continue;
  if (folderWide && posix.basename(file).toLowerCase() === 'readme.md') continue;
  const text = readFileSync(file, 'utf8');
  const block = /^---\r?\n([\s\S]*?\r?\n)?---/.exec(text);
  const data = (block?.[1] && parse(block[1], { schema: 'core' })) ?? {};
  if (!validate(data)) {
    failed++;
    console.error(`${file}: ${ajv.errorsText(validate.errors)}`);
  }
}
process.exit(failed > 0 ? 1 : 0);
```
