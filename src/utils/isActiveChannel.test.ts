import isActiveChannel from './isActiveChannel';

describe('isActiveChannel', () => {
  it('returns false for a missing channel', () => {
    expect(isActiveChannel(undefined)).toBe(false);
    expect(isActiveChannel(null)).toBe(false);
  });

  it('returns false when the url is undefined, empty or whitespace-only', () => {
    expect(isActiveChannel({ name: 'Lucía' } as { url?: string; name: string })).toBe(false);
    expect(isActiveChannel({ url: '', name: '' })).toBe(false);
    expect(isActiveChannel({ url: '   ', name: '' })).toBe(false);
  });

  it('returns true when the url is non-blank, regardless of `selected`', () => {
    expect(isActiveChannel({ url: 'https://goodreads.com/u/1', name: '' })).toBe(true);
    expect(isActiveChannel({ selected: false, url: 'https://goodreads.com/u/1', name: '' }))
      .toBe(true);
  });
});
