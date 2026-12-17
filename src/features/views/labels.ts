import { useTranslation } from 'react-i18next';
import { FILE_FOLDER, FILE_NAME, type ViewDef } from '../../core/views/view.ts';
import type { PropertyKind } from './useViewData';

/** A property's name as people read it ("Nombre" for the file's own name). */
export function usePropertyLabel() {
  const { t } = useTranslation();
  return (property: string) =>
    property === FILE_NAME
      ? t('views.fileName')
      : property === FILE_FOLDER
        ? t('views.fileFolder')
        : property;
}

/** Properties a board can have columns for: one value each (not lists or groups). */
export function groupable(
  properties: string[],
  kindOf: (property: string) => PropertyKind | null,
): string[] {
  return properties.filter((p) => {
    const kind = kindOf(p);
    return kind !== null && kind.type !== 'list' && kind.type !== 'group';
  });
}

/** What a view shows when it doesn't say: everything in a table, a few things on cards. */
export function defaultShown(view: ViewDef, properties: string[]): string[] {
  if (view.layout === 'table') return properties.filter((p) => p !== FILE_FOLDER);
  return properties
    .filter((p) => p !== FILE_NAME && p !== FILE_FOLDER && p !== view.group && p !== 'title')
    .slice(0, 3);
}
