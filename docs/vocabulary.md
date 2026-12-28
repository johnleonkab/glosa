# Vocabulary / Vocabulario

Glosa hides Git jargon. Every product term lives in one place,
`src/i18n/locales/<lang>/glossary.json`, and UI strings nest it with `$t(glossary:...)`.
Changing a term there changes it everywhere. A test fails if a UI string contains raw Git words.

**Status:** ✅ validated by the product owner · 🟡 proposed, pending validation.
Do not ship a 🟡 term in a user-facing release without validating it.

| Git concept                      | Español                               | English                             | Status                                                          |
| -------------------------------- | ------------------------------------- | ----------------------------------- | --------------------------------------------------------------- |
| commit                           | versión                               | version                             | ✅                                                              |
| "Save version" (create commit)   | Guardar versión                       | Save version                        | ✅                                                              |
| branch                           | borrador                              | draft                               | ✅                                                              |
| pull request                     | propuesta de publicación              | publish proposal                    | ✅                                                              |
| merge (draft → published)        | publicar                              | publish                             | 🟡                                                              |
| merge (another draft → mine)     | traer cambios ("Traer a «X»")         | bring changes ("Bring to X")        | ✅                                                              |
| merge (published → my draft)     | actualizar (con la versión publicada) | update (with the published version) | ✅                                                              |
| default branch (`main`)          | versión publicada                     | published version                   | 🟡                                                              |
| repository                       | espacio                               | space                               | 🟡 (UI copy still says "repositorio" when talking about GitHub) |
| uncommitted local changes        | cambios sin guardar                   | unsaved changes                     | 🟡                                                              |
| locally stored draft (IndexedDB) | guardado en este dispositivo          | saved on this device                | 🟡                                                              |
| frontmatter (YAML at the top)    | propiedades                           | properties                          | 🟡                                                              |
| folder frontmatter schema        | formato de propiedades                | properties format                   | ✅                                                              |
| saved table/board of documents   | vista                                 | view                                | 🟡                                                              |
| issue (comment thread)           | conversación / comentario             | conversation / comment              | 🟡                                                              |
| close issue                      | resolver                              | resolve                             | 🟡                                                              |
| reopen issue                     | reabrir                               | reopen                              | 🟡                                                              |
| diff                             | cambios ("Revisar cambios")           | changes ("Review changes")          | ✅                                                              |
| history (`git log`)              | historial                             | history                             | 🟡                                                              |
| recap of recent activity (AI)    | qué ha cambiado / resumen             | what changed / summary              | 🟡                                                              |
| revert                           | _(to decide)_                         | _(to decide)_                       | —                                                               |
| conflict                         | partes que habéis cambiado los dos    | parts you both changed              | 🟡                                                              |
| resolve conflict                 | elegir qué conservar                  | choose what to keep                 | 🟡                                                              |
| write a custom resolution        | escribirla de nuevo                   | write it again                      | ✅                                                              |
| pull / automatic merge           | combinar (con tus cambios)            | combine (with your changes)         | 🟡                                                              |

## Rules

- Write the term from the glossary, never a synonym, so the product speaks one language.
- "Borrador" means a Git branch. Local unsaved work is "cambios sin guardar", never "borrador".
- When we must name GitHub itself (sign-in, granting access), say "GitHub" and "repositorio"
  plainly: that is the name people will see on github.com.
