# Properties formats

A folder can fix the properties (YAML frontmatter) of its Markdown documents with a file named
`properties.glosa.yaml` inside it. Glosa reads it, edits it visually, and keeps the folder's
documents in line with it.

## What it governs

- The `.md` files **directly** in that folder. Subfolders are free (an `assets/` folder, for
  example), unless they have their own `properties.glosa.yaml`.
- Not `README.md`, and not the file names listed under `x-glosa.exclude`.
- Every governed document has **exactly** the format's properties: none missing, none extra.
  Properties marked "needs a value" can't be empty.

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

- A document that doesn't follow its folder's format says so in its properties panel, with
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

> Markdown files in a folder with `properties.glosa.yaml` must have exactly the properties that
> JSON Schema describes (README.md and `x-glosa.exclude` aside).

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
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { parse } from 'yaml';

const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
let failed = 0;

function check(dir, schemaPath) {
  const schema = parse(readFileSync(schemaPath, 'utf8'));
  const excluded = ['readme.md', ...(schema['x-glosa']?.exclude ?? [])].map((n) => n.toLowerCase());
  const validate = ajv.compile(schema);
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.md') || excluded.includes(name.toLowerCase())) continue;
    const text = readFileSync(join(dir, name), 'utf8');
    const block = /^---\r?\n([\s\S]*?\r?\n)?---/.exec(text);
    const data = (block?.[1] && parse(block[1], { schema: 'core' })) ?? {};
    if (!validate(data)) {
      failed++;
      console.error(`${join(dir, name)}: ${ajv.errorsText(validate.errors)}`);
    }
  }
}

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (name === '.git' || name === 'node_modules') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name === 'properties.glosa.yaml') check(dir, path);
  }
}

walk('.');
process.exit(failed > 0 ? 1 : 0);
```
