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

export interface TreeFile {
  kind: 'file';
  name: string;
  path: string;
  sha: string;
  size: number;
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
