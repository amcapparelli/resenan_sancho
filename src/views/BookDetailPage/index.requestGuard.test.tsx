/**
 * Defence-in-depth guard: even if something calls `onRequest` without a review
 * channel (the real CTA hides the button in that case), the page must not open
 * the contact modal. The hero is stubbed so `onRequest` can be fired directly;
 * that's why this lives apart from index.test.tsx, which renders the real CTA.
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'styled-components';

import { StyledTheme } from '../../store/context/StylesContext/Theme';
import UserContext from '../../store/context/userContext/UserContext';
import { Book } from '../../interfaces/books';
import BookDetailPage from '.';

jest.mock('next/router', () => ({
  useRouter: () => ({ asPath: '/books/book-1', query: {}, push: jest.fn() }),
}));

jest.mock('react-ga4', () => ({
  __esModule: true,
  default: { event: jest.fn() },
}));

jest.mock('../../utils/customHooks', () => ({
  useFetchBook: () => [{ _id: '' }, jest.fn()],
}));

jest.mock('./BookDetailHero', () => ({
  __esModule: true,
  default: ({ onRequest }: { onRequest: () => void }) => (
    <button type="button" onClick={onRequest}>stub request</button>
  ),
}));

const BOOK: Book = {
  _id: 'book-1',
  title: 'La sombra del viento',
  author: { name: 'Marina', lastName: 'Ruiz' },
  synopsis: 'Un chico encuentra un libro maldito.',
  genre: 'ADV',
  formats: ['papel'],
  cover: '',
  editorial: 'Independiente',
  pages: 300,
  copies: 3,
  freePromoAvailable: false,
};

function renderWithReviewerInfo(reviewerInfo: unknown) {
  const contextValue = {
    isLogged: true,
    refreshSession: jest.fn().mockResolvedValue(undefined),
    user: {
      _id: 'reviewer-1', token: 'token-abc', name: 'Lucía', lastName: 'Pérez', reviewerInfo,
    },
  } as unknown as React.ContextType<typeof UserContext>;

  return render(
    <ThemeProvider theme={StyledTheme}>
      <UserContext.Provider value={contextValue}>
        <BookDetailPage book={BOOK} />
      </UserContext.Provider>
    </ThemeProvider>,
  );
}

describe('BookDetailPage — request guard', () => {
  it('does not open the contact modal without a review channel', async () => {
    const user = userEvent.setup();
    renderWithReviewerInfo(null);

    await user.click(screen.getByRole('button', { name: 'stub request' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the contact modal when the reviewer has a channel', async () => {
    const user = userEvent.setup();
    renderWithReviewerInfo({
      description: '',
      genres: [],
      formats: [],
      goodreads: { url: 'https://www.goodreads.com/user/show/1', name: 'Lucía' },
    });

    await user.click(screen.getByRole('button', { name: 'stub request' }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});
