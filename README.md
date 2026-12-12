# Glosa

A Markdown editor for people who don't know Git, with everything Git gives you:
every version kept, drafts you can work on safely, and proposals before you publish.

Glosa has no database. Your documents live in your own GitHub repositories.

> Early development. Not ready for production use yet.

## Features (so far)

- Sign in with GitHub, or with Google and then connect GitHub
- Choose which repositories Glosa can access (GitHub App, private repos included)
- Browse every file in a repository; edit Markdown, view everything else
- Visual (WYSIWYG) Markdown editor: headings, lists, task lists, tables, code, links, images
- Files keep their exact Markdown: raw HTML, footnotes and frontmatter are preserved
- Unsaved changes are kept on your device; "Save version" stores them on GitHub
- Spanish and English

## Run it

```sh
cp .env.example .env   # then fill it in, see docs/self-hosting.md
npm install
npm run dev
```

Open http://localhost:5173.

To host it on your own server, see [docs/self-hosting.md](docs/self-hosting.md).

## Contributing

Read [AGENTS.md](AGENTS.md) (project rules and commands), [DESIGN.md](DESIGN.md) (design system)
and [docs/vocabulary.md](docs/vocabulary.md) (product language). Run `npm run check` before
opening a pull request.

## License

Glosa is free software, licensed under the [GNU Affero General Public License v3.0 or later](LICENSE).
If you run a modified version of Glosa for other people over a network, you must offer them its
source code: set `SOURCE_URL` to where your version is published, and Glosa links to it from the
landing page and Settings.
