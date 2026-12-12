/**
 * GitHub repository names allow letters, digits, ".", "-" and "_" (up to 100 characters).
 * People type names like "Plan de producto 2026"; this turns them into "plan-de-producto-2026".
 */
export function repoNameFrom(displayName: string): string {
  return displayName
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 100);
}
