import { cn } from '../utils';

describe('cn', () => {
  it('merges class names and resolves tailwind conflicts', () => {
    const actual = cn('px-2 py-1', 'px-4');
    expect(actual).toBe('py-1 px-4');
  });

  it('ignores falsy entries', () => {
    const actual = cn('block', false, undefined, null, 'flex');
    expect(actual).toBe('flex');
  });
});
