import { useTranslation } from 'react-i18next';
import { SIDEBAR_MAX, SIDEBAR_MIN, useUiStore } from '../../state/ui';
import { ColumnResizer } from '../../ui/ColumnResizer';

/** Handle between the file tree and the document. */
export function SidebarResizer({ controls }: { controls: string }) {
  const { t } = useTranslation();
  const width = useUiStore((s) => s.sidebarWidth);
  const setWidth = useUiStore((s) => s.setSidebarWidth);
  return (
    <ColumnResizer
      label={t('tree.resize')}
      controls={controls}
      value={width}
      min={SIDEBAR_MIN}
      max={SIDEBAR_MAX}
      defaultValue={288}
      onChange={setWidth}
      side="left"
    />
  );
}
