export interface RepoRef {
  owner: string;
  repo: string;
}

export interface RepoSummary extends RepoRef {
  id: number;
  fullName: string;
  description: string | null;
  private: boolean;
  defaultBranch: string;
  updatedAt: string | null;
}

/** Git modes of file entries: normal, executable, symlink. */
export type BlobMode = '100644' | '100755' | '120000';

export interface TreeFile {
  kind: 'file';
  name: string;
  path: string;
  sha: string;
  size: number;
  /** Git file mode: '100644' normal, '100755' executable, '120000' symlink. */
  mode: BlobMode;
}

export interface TreeDir {
  kind: 'dir';
  name: string;
  path: string;
  children: TreeNode[];
}

export type TreeNode = TreeFile | TreeDir;

export interface RepoTree {
  root: TreeNode[];
  /** GitHub caps recursive trees; when true, some files are missing. */
  truncated: boolean;
}

export type FileContent =
  | { kind: 'text'; path: string; sha: string; text: string }
  | { kind: 'binary'; path: string; sha: string; size: number; base64: string | null };

export interface SavedVersion {
  commitSha: string;
  fileSha: string;
}

/** One saved version of a file, newest first. */
export interface HistoryEntry {
  sha: string;
  /** First line of the version's message. */
  title: string;
  /** The rest of the message, if any. */
  body: string;
  authorName: string;
  authorLogin: string | null;
  avatarUrl: string | null;
  /** ISO date. */
  date: string;
  /** The version on github.com. */
  url: string;
}

export interface HistoryPage {
  entries: HistoryEntry[];
  hasMore: boolean;
}
