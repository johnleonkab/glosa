import { useTranslation } from 'react-i18next';
import { draftOwner } from '../../core/github/drafts.ts';

/** A draft's name as people read it: "Versión publicada", "Claude · conversación #12", "Plan". */
export function useDraftName(defaultBranch: string | undefined): (name: string) => string {
  const { t } = useTranslation();
  return (name) => {
    if (name === defaultBranch) return t('workspace.published');
    const owner = draftOwner(name);
    if (owner.kind === 'claude') {
      return owner.issue !== null
        ? t('drafts.claudeIssue', { n: owner.issue })
        : t('drafts.claudeOther', { name: name.slice('claude/'.length) });
    }
    if (owner.kind === 'person') {
      return owner.title.charAt(0).toUpperCase() + owner.title.slice(1);
    }
    return name;
  };
}
