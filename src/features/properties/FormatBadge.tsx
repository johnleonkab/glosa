import { useTranslation } from 'react-i18next';
import { useFileContent } from '../../app/queries';
import { fileKind } from '../../core/files.ts';
import type { FileEntry } from '../../core/github/drafts.ts';
import type { RepoRef } from '../../core/github/types.ts';
import { splitMarkdown } from '../../core/markdown/document.ts';
import { readFrontmatterProperties } from '../../core/markdown/properties.ts';
import { formatFor, governs, parseSchema, validate } from '../../core/markdown/schema.ts';

/**
 * "Doesn't follow its folder's format", for a document in a version (another draft, before
 * bringing it over). Shows nothing when it does, or when its folder has no format.
 */
export function FormatBadge(props: {
  repo: RepoRef;
  files: Map<string, FileEntry> | undefined;
  path: string;
}) {
  const { repo, files, path } = props;
  const { t } = useTranslation();
  const formatPath =
    files && fileKind(path) === 'markdown' ? (formatFor(path, (p) => files.has(p)) ?? '') : '';
  const format = formatPath ? files?.get(formatPath) : undefined;
  const doc = format ? files?.get(path) : undefined;
  const formatText = useFileContent(repo, formatPath, doc ? format?.sha : undefined).data;
  const docText = useFileContent(repo, path, doc?.sha).data;
  if (formatText?.kind !== 'text' || docText?.kind !== 'text') return null;

  const read = parseSchema(formatText.text);
  if (read.status !== 'ok' || !governs(read.schema, formatPath, path)) return null;
  const read2 = readFrontmatterProperties(splitMarkdown(docText.text).frontmatter);
  const fine = read2.status === 'ok' && validate(read.schema, read2.data).length === 0;
  return fine ? null : (
    <span className="block text-meta text-rubric">{t('review.formatIssue')}</span>
  );
}
