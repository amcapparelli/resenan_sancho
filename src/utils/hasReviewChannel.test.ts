import hasReviewChannel from './hasReviewChannel';
import { UserLogged } from '../interfaces/user';
import { Media } from '../interfaces/mediaForm';

type ReviewerInfo = NonNullable<UserLogged['reviewerInfo']>;

// The Media interface models the form (with `selected`); stored channels are
// `{ url, name }` only, hence the `as Media` casts on DB-shaped fixtures.

const baseReviewerInfo: ReviewerInfo = {
  description: '',
  genres: [],
  formats: [],
};

describe('hasReviewChannel', () => {
  it('returns false when reviewerInfo is undefined', () => {
    expect(hasReviewChannel(undefined)).toBe(false);
  });

  it('returns false when reviewerInfo is null', () => {
    expect(hasReviewChannel(null)).toBe(false);
  });

  it('returns false when no channel is present', () => {
    expect(hasReviewChannel(baseReviewerInfo)).toBe(false);
  });

  it('returns false when a channel is present but its url is undefined', () => {
    expect(hasReviewChannel({
      ...baseReviewerInfo,
      goodreads: { name: 'Lucía' } as Media,
    })).toBe(false);
  });

  it('returns false when a channel is selected but its url is empty', () => {
    expect(hasReviewChannel({
      ...baseReviewerInfo,
      goodreads: { selected: true, url: '', name: 'Lucía' },
    })).toBe(false);
  });

  it('returns false when a channel url is whitespace-only', () => {
    expect(hasReviewChannel({
      ...baseReviewerInfo,
      blog: { url: '   ', name: '' } as Media,
    })).toBe(false);
  });

  it('returns true for a stored channel without `selected` that has a url', () => {
    // `selected` is never persisted: /session and /login return { url, name }.
    expect(hasReviewChannel({
      ...baseReviewerInfo,
      goodreads: { url: 'https://www.goodreads.com/user/show/1', name: 'Lucía' } as Media,
    })).toBe(true);
  });

  it('returns true when a channel has a url even if `selected` is false', () => {
    expect(hasReviewChannel({
      ...baseReviewerInfo,
      amazon: { selected: false, url: 'https://www.amazon.es/gp/profile/x', name: '' },
    })).toBe(true);
  });

  it('returns true when only one of several channels has a url', () => {
    expect(hasReviewChannel({
      ...baseReviewerInfo,
      blog: { selected: true, url: '', name: '' },
      podcast: { url: 'https://open.spotify.com/show/abc', name: 'Podcast' } as Media,
    })).toBe(true);
  });

  it('ignores keys that are not registered review channels', () => {
    expect(hasReviewChannel({
      ...baseReviewerInfo,
      facebook: { url: 'https://facebook.com/x', name: '' },
    })).toBe(false);
  });
});
