/* eslint-disable no-underscore-dangle */
/**
 * Tests for the book detail page as the owner of the copy-request flow.
 *
 * The page — not the modal — performs the POST, fires the analytics event, shows
 * the success toast and refetches the book so the availability count updates.
 * The refetch is the fragile part: it must fire after an order and never on mount,
 * where it would waste a request on data SSR already delivered.
 */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRouter } from 'next/router';
import { ThemeProvider } from 'styled-components';

import { StyledTheme } from '../../store/context/StylesContext/Theme';
import UserContext from '../../store/context/userContext/UserContext';
import { Book } from '../../interfaces/books';
import { useFetchBook } from '../../utils/customHooks';
import BookDetailPage from '.';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key.split('.').pop() ?? key }),
}));

jest.mock('next/router', () => ({
  useRouter: jest.fn(),
}));

jest.mock('react-ga4', () => ({
  __esModule: true,
  default: { event: jest.fn() },
}));

// Only the refetch hook is mocked: useOrderBook is the code under test here and
// talks to a mocked `fetch` instead.
jest.mock('../../utils/customHooks', () => ({
  useFetchBook: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires, global-require
const ReactGA = require('react-ga4').default;

const useFetchBookMock = useFetchBook as jest.Mock;
const useRouterMock = useRouter as jest.Mock;
const fetchBookMock = jest.fn();
const gaEventMock = ReactGA.event as jest.Mock;

// ─── Fixtures ────────────────────────────────────────────────────────────────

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

const REVIEWER = {
  _id: 'reviewer-1', token: 'token-abc', name: 'Lucía', lastName: 'Pérez',
};

// Requesting a copy requires a review channel with a URL. Shaped like the
// `/session` response: stored channels are `{ url, name }`, with no `selected`.
const refreshSessionMock = jest.fn().mockResolvedValue(undefined);

const userContextValue = {
  isLogged: true,
  refreshSession: refreshSessionMock,
  user: {
    ...REVIEWER,
    reviewerInfo: {
      description: '',
      genres: [],
      formats: [],
      goodreads: { url: 'https://www.goodreads.com/user/show/1', name: 'Lucía' },
    },
  },
} as unknown as React.ContextType<typeof UserContext>;

/** Empty reducer state: the page falls back to the SSR book until a refetch lands. */
const EMPTY_FETCHED_BOOK = { _id: '' };

function buildTree(contextValue: React.ContextType<typeof UserContext>) {
  return (
    <ThemeProvider theme={StyledTheme}>
      <UserContext.Provider value={contextValue}>
        <BookDetailPage book={BOOK} />
      </UserContext.Provider>
    </ThemeProvider>
  );
}

function renderPage({ strict = false, contextValue = userContextValue } = {}) {
  const tree = buildTree(contextValue);
  return render(strict ? <React.StrictMode>{tree}</React.StrictMode> : tree);
}

/** Opens the modal and sends a message. */
async function orderACopy(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: /pedir un ejemplar/i }));
  await user.click(screen.getByLabelText(/Al enviar el mensaje le facilitaremos tu email/));
  await user.type(screen.getByLabelText('Tu mensaje'), 'Hola Marina');
  await user.click(screen.getByRole('button', { name: /enviar mensaje/i }));
}

beforeEach(() => {
  jest.clearAllMocks();
  useFetchBookMock.mockReturnValue([EMPTY_FETCHED_BOOK, fetchBookMock]);
  useRouterMock.mockReturnValue({ asPath: '/books/book-1', query: {}, push: jest.fn() });
  global.fetch = jest.fn().mockResolvedValue({ json: () => Promise.resolve({ success: true }) });
});

afterEach(() => {
  delete global.fetch;
});

// ─── Review channel gate ─────────────────────────────────────────────────────

describe('BookDetailPage — review channel required to request a copy', () => {
  const withReviewerInfo = (reviewerInfo: unknown) => ({
    ...userContextValue,
    user: { ...REVIEWER, reviewerInfo },
  } as unknown as React.ContextType<typeof UserContext>);

  it('shows the add-channel link instead of the button when reviewerInfo is missing', () => {
    renderPage({ contextValue: withReviewerInfo(undefined) });

    expect(screen.queryByRole('button', { name: /pedir un ejemplar/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /añadir dónde reseño/i }))
      .toHaveAttribute('href', '/account?section=spaces');
  });

  it('shows the add-channel link when reviewerInfo is null (Reviewer.findOne found nothing)', () => {
    renderPage({ contextValue: withReviewerInfo(null) });

    expect(screen.queryByRole('button', { name: /pedir un ejemplar/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /añadir dónde reseño/i })).toBeInTheDocument();
  });

  it('shows the add-channel link when the only channel has a blank url', () => {
    renderPage({
      contextValue: withReviewerInfo({
        description: '',
        genres: [],
        formats: [],
        blog: { url: '  ', name: 'Mi blog' },
      }),
    });

    expect(screen.queryByRole('button', { name: /pedir un ejemplar/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /añadir dónde reseño/i })).toBeInTheDocument();
  });

  it('shows the request button when a stored channel has a url (no `selected` flag)', () => {
    renderPage();

    expect(screen.getByRole('button', { name: /pedir un ejemplar/i })).toBeEnabled();
    expect(screen.queryByRole('link', { name: /añadir dónde reseño/i })).not.toBeInTheDocument();
  });

  it('shows the sign-up prompt, not the channel notice, to a logged-out visitor', () => {
    renderPage({
      contextValue: {
        isLogged: false,
        refreshSession: refreshSessionMock,
        user: {},
      } as unknown as React.ContextType<typeof UserContext>,
    });

    expect(screen.getByRole('link', { name: /crear cuenta gratis/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /añadir dónde reseño/i })).not.toBeInTheDocument();
  });
});

// ─── Session resync on visit ─────────────────────────────────────────────────
// Channels can change outside this tab (another device, admin edits), so the
// page must not trust a context loaded earlier.

describe('BookDetailPage — resyncing the session on visit', () => {
  const loggedOutContext = {
    isLogged: false,
    refreshSession: refreshSessionMock,
    user: {},
  } as unknown as React.ContextType<typeof UserContext>;

  it('refreshes the session once on mount when logged in', () => {
    renderPage();
    expect(refreshSessionMock).toHaveBeenCalledTimes(1);
  });

  it('does not refresh the session when logged out', () => {
    renderPage({ contextValue: loggedOutContext });
    expect(refreshSessionMock).not.toHaveBeenCalled();
  });

  it('refreshes when the user id becomes available after the initial session load', () => {
    const { rerender } = renderPage({ contextValue: loggedOutContext });
    expect(refreshSessionMock).not.toHaveBeenCalled();

    rerender(buildTree(userContextValue));

    expect(refreshSessionMock).toHaveBeenCalledTimes(1);
  });

  it('does not refresh again when the refresh replaces the user object', () => {
    // The refresh's own setUser yields a new `user` with the same _id: keying the
    // effect on `user` identity would loop.
    const { rerender } = renderPage();
    rerender(buildTree({
      ...userContextValue,
      user: { ...userContextValue.user },
    }));

    expect(refreshSessionMock).toHaveBeenCalledTimes(1);
  });

  it('closes an open contact modal when the refreshed reviewerInfo turns null', async () => {
    // The user can open the modal before the on-visit refresh lands.
    const user = userEvent.setup();
    const { rerender } = renderPage();
    await user.click(screen.getByRole('button', { name: /pedir un ejemplar/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    rerender(buildTree({
      ...userContextValue,
      user: { ...userContextValue.user, reviewerInfo: null },
    } as unknown as React.ContextType<typeof UserContext>));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows the add-channel gate once the refreshed reviewerInfo turns null', () => {
    const { rerender } = renderPage();
    expect(screen.getByRole('button', { name: /pedir un ejemplar/i })).toBeInTheDocument();

    rerender(buildTree({
      ...userContextValue,
      user: { ...userContextValue.user, reviewerInfo: null },
    } as unknown as React.ContextType<typeof UserContext>));

    expect(screen.queryByRole('button', { name: /pedir un ejemplar/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /añadir dónde reseño/i })).toBeInTheDocument();
  });
});

// ─── Refetch after an order ──────────────────────────────────────────────────

describe('BookDetailPage — refetching the book', () => {
  it('does not refetch on mount: SSR already provided the book', () => {
    renderPage();
    expect(fetchBookMock).not.toHaveBeenCalled();
  });

  it('does not refetch on mount under StrictMode double-invoked effects', () => {
    // REGRESSION: the guard used to be a `didMount` ref, which StrictMode's
    // setup → cleanup → setup cycle defeats (the ref is never reset), so the page
    // fired a spurious fetch on mount in development.
    renderPage({ strict: true });
    expect(fetchBookMock).not.toHaveBeenCalled();
  });

  it('does not refetch when the modal is closed without ordering', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /pedir un ejemplar/i }));
    await user.click(screen.getByRole('button', { name: /cancelar/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(fetchBookMock).not.toHaveBeenCalled();
  });

  it('refetches the book after a successful order', async () => {
    const user = userEvent.setup();
    renderPage();

    await orderACopy(user);

    await waitFor(() => expect(fetchBookMock).toHaveBeenCalledWith('book-1'));
    expect(fetchBookMock).toHaveBeenCalledTimes(1);
  });

  it('refetches again on a second order within the same visit', async () => {
    // REGRESSION: the effect is keyed on a counter and not on a boolean flag.
    // With a flag, the second order leaves the value at `true`, the effect never
    // re-runs and the copy count on screen goes stale.
    const user = userEvent.setup();
    renderPage();

    await orderACopy(user);
    await waitFor(() => expect(fetchBookMock).toHaveBeenCalledTimes(1));
    // The modal only clears its form once the exit transition ends, so reopening
    // before that would type into the previous draft.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await orderACopy(user);

    await waitFor(() => expect(fetchBookMock).toHaveBeenCalledTimes(2));
    expect(fetchBookMock).toHaveBeenNthCalledWith(2, 'book-1');
  });
});

// ─── Success feedback ────────────────────────────────────────────────────────

describe('BookDetailPage — after a successful order', () => {
  it('closes the modal and announces "Mensaje enviado"', async () => {
    const user = userEvent.setup();
    renderPage();

    await orderACopy(user);

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent('Mensaje enviado');
  });

  it('reports the order to analytics with the book title and the reviewer name', async () => {
    const user = userEvent.setup();
    renderPage();

    await orderACopy(user);

    await waitFor(() => expect(gaEventMock).toHaveBeenCalledWith({
      category: 'Ejemplar pedido',
      action: 'book_ordered',
      label: 'La sombra del viento (reseñador: Lucía Pérez)',
    }));
  });
});

// ─── Failed order ────────────────────────────────────────────────────────────

describe('BookDetailPage — when the order fails', () => {
  it('keeps the modal open, shows no toast and does not refetch', async () => {
    const user = userEvent.setup();
    global.fetch = jest.fn().mockResolvedValue({
      json: () => Promise.resolve({ success: false, message: 'Ya no quedan ejemplares.' }),
    });
    renderPage();

    await orderACopy(user);

    // The server explanation reaches the user because useOrderBook rejects with a
    // SubmitError; the page's toast and refetch stay out of it.
    expect(await screen.findByText('Ya no quedan ejemplares.')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByText('Mensaje enviado')).not.toBeInTheDocument();
    expect(fetchBookMock).not.toHaveBeenCalled();
    expect(gaEventMock).not.toHaveBeenCalled();
  });
});

// ─── "Back to books" link restores the listing's filters ───────────────────
// Bug fixed: the breadcrumb always pointed to plain "/books", so applied
// filters/pagination were lost on the way back. BookCard now appends a `from`
// query param with the listing's current URL, and this link should use it.

describe('BookDetailPage — back-to-books link', () => {
  it('falls back to /books when there is no "from" query param', () => {
    useRouterMock.mockReturnValue({ asPath: '/books/book-1', query: {}, push: jest.fn() });
    renderPage();

    expect(screen.getByRole('link', { name: /volver a libros/i })).toHaveAttribute(
      'href',
      '/books',
    );
  });

  it('uses the "from" query param when it points to the books listing', () => {
    const from = '/books?format=papel&page=2';
    useRouterMock.mockReturnValue({
      asPath: `/books/book-1?from=${encodeURIComponent(from)}`,
      query: { id: 'book-1', from },
      push: jest.fn(),
    });
    renderPage();

    expect(screen.getByRole('link', { name: /volver a libros/i })).toHaveAttribute('href', from);
  });

  it('uses the "from" query param when it points to a genre facet route', () => {
    const from = '/libros/genero/aventura?format=epub';
    useRouterMock.mockReturnValue({
      asPath: `/books/book-1?from=${encodeURIComponent(from)}`,
      query: { id: 'book-1', from },
      push: jest.fn(),
    });
    renderPage();

    expect(screen.getByRole('link', { name: /volver a libros/i })).toHaveAttribute('href', from);
  });

  it('falls back to /books when "from" points to an external host', () => {
    // REGRESSION: an open redirect. `//evil.com` is protocol-relative and
    // `https://evil.com/books` fails the leading-slash check.
    useRouterMock.mockReturnValue({
      asPath: '/books/book-1?from=%2F%2Fevil.com',
      query: { id: 'book-1', from: '//evil.com' },
      push: jest.fn(),
    });
    renderPage();

    expect(screen.getByRole('link', { name: /volver a libros/i })).toHaveAttribute(
      'href',
      '/books',
    );
  });

  it('falls back to /books when "from" is an internal route outside the listing', () => {
    useRouterMock.mockReturnValue({
      asPath: '/books/book-1?from=%2Faccount',
      query: { id: 'book-1', from: '/account' },
      push: jest.fn(),
    });
    renderPage();

    expect(screen.getByRole('link', { name: /volver a libros/i })).toHaveAttribute(
      'href',
      '/books',
    );
  });

  it('falls back to /books when "from" is another book detail page', () => {
    // REGRESSION: a plain `from.startsWith('/books')` check also matches
    // `/books/[id]`, which would send "back to listing" to a different book
    // detail page (or itself) instead of the actual listing.
    useRouterMock.mockReturnValue({
      asPath: '/books/book-1?from=%2Fbooks%2Fotro-id',
      query: { id: 'book-1', from: '/books/otro-id' },
      push: jest.fn(),
    });
    renderPage();

    expect(screen.getByRole('link', { name: /volver a libros/i })).toHaveAttribute(
      'href',
      '/books',
    );
  });
});
