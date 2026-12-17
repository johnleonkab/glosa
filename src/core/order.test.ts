import { describe, expect, it } from 'vitest';
import { dropBefore, moveKey } from './order.ts';

describe('order', () => {
  it('moves an item before another, or to the end', () => {
    expect(moveKey(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']);
    expect(moveKey(['a', 'b', 'c'], 'a', null)).toEqual(['b', 'c', 'a']);
  });

  it('drops onto a place: after it going forward, before it going back', () => {
    const items = ['a', 'b', 'c', 'd'];
    const drop = (item: string, target: string) => {
      const before = dropBefore(items, item, target);
      return before === undefined ? items : moveKey(items, item, before);
    };
    expect(drop('a', 'c')).toEqual(['b', 'c', 'a', 'd']);
    expect(drop('a', 'd')).toEqual(['b', 'c', 'd', 'a']);
    expect(drop('d', 'b')).toEqual(['a', 'd', 'b', 'c']);
    expect(drop('b', 'b')).toEqual(items);
  });
});
