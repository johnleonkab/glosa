import { describe, expect, it } from 'vitest';
import { documentChanges } from './changes.ts';

describe('documentChanges', () => {
  it('shows changed, added and removed parts with a little context', () => {
    const before = '# T\n\nOne.\n\nTwo.\n\nThree.\n\nFour.\n\nFive.\n';
    const after = '# T\n\nOne.\n\nTwo, edited.\n\nThree.\n\nFour.\n\nSix.\n';
    expect(documentChanges(before, after)).toEqual([
      { kind: 'gap', count: 1 },
      { kind: 'same', text: 'One.' },
      { kind: 'changed', before: 'Two.', after: 'Two, edited.' },
      { kind: 'same', text: 'Three.' },
      { kind: 'same', text: 'Four.' },
      { kind: 'changed', before: 'Five.', after: 'Six.' },
    ]);
  });

  it('lists a new document as added parts', () => {
    expect(documentChanges('', '# New\n\nText.\n')).toEqual([
      { kind: 'added', text: '# New' },
      { kind: 'added', text: 'Text.' },
    ]);
  });

  it('is empty when nothing but blank lines changed', () => {
    expect(documentChanges('A.\n\nB.\n', 'A.\n\n\nB.\n')).toEqual([]);
  });
});
