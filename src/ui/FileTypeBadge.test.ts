import { describe, expect, it } from 'vitest';
import { extensionColor, extensionLabel } from './file-type';

describe('file type badge', () => {
  it('labels real extensions only', () => {
    expect(extensionLabel('plan.MD')).toBe('md');
    expect(extensionLabel('photo.jpeg')).toBe('jpeg');
    expect(extensionLabel('LICENSE')).toBeNull();
    expect(extensionLabel('.gitignore')).toBeNull();
    expect(extensionLabel('archive.verylong')).toBeNull();
  });

  it('gives the same extension the same color, within the palette', () => {
    expect(extensionColor('png')).toBe(extensionColor('png'));
    expect(extensionColor('md')).toBe(1);
    for (const ext of ['png', 'json', 'ts', 'yml', 'csv', 'svg', 'pdf', 'txt']) {
      expect(extensionColor(ext)).toBeGreaterThanOrEqual(1);
      expect(extensionColor(ext)).toBeLessThanOrEqual(8);
    }
  });
});
