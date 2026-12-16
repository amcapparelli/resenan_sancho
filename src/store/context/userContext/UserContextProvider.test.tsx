/**
 * refreshSession re-reads /session so DB-backed data (e.g. `reviewerInfo`) is
 * fresh after a save. It must be best-effort: a failed or anonymous response
 * never logs the user out or drops their token.
 */
import React, { useContext } from 'react';
import {
  act, render, screen, waitFor,
} from '@testing-library/react';

import UserContext from './UserContext';
import UserContextProvider from './UserContextProvider';

jest.mock('next/router', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

const SESSION_USER = {
  _id: 'user-1', token: 'token-abc', name: 'Lucía', lastName: 'Pérez', email: 'l@example.com',
};

const sessionResponse = (userSession: unknown) => Promise.resolve({
  json: () => Promise.resolve({ userSession }),
});

let refreshSession: () => Promise<void>;
// Typed `void` in IUserContext, though it's async under the hood.
let logoutRequest: () => void;
let resetUser: () => void;
let setUserLogged: (user: typeof SESSION_USER) => void;

/** Exposes the context so the test can drive refreshSession and read the result. */
const Probe: React.FC = () => {
  const context = useContext(UserContext);
  ({
    refreshSession, logoutRequest, resetUser, setUserLogged,
  } = context);
  return (
    <>
      <span data-testid="logged">{String(context.isLogged)}</span>
      <span data-testid="token">{context.user?.token ?? ''}</span>
      <span data-testid="blog">{context.user?.reviewerInfo?.blog?.url ?? ''}</span>
    </>
  );
};

const renderProvider = () => render(
  <UserContextProvider>
    <Probe />
  </UserContextProvider>,
);

/** Mounts the provider with an initial logged-in session (no reviewerInfo). */
const mountLoggedIn = async (): Promise<jest.Mock> => {
  const fetchMock = jest.fn().mockReturnValueOnce(sessionResponse(SESSION_USER));
  global.fetch = fetchMock as unknown as typeof fetch;
  renderProvider();
  await waitFor(() => expect(screen.getByTestId('token')).toHaveTextContent('token-abc'));
  return fetchMock;
};

afterEach(() => {
  delete (global as { fetch?: unknown }).fetch;
});

describe('UserContextProvider — refreshSession', () => {
  it('replaces the user with the fresh session', async () => {
    const fetchMock = await mountLoggedIn();
    fetchMock.mockReturnValueOnce(sessionResponse({
      ...SESSION_USER,
      reviewerInfo: { blog: { url: 'https://milibroteca.blog', name: 'Mi blog' } },
    }));

    await act(() => refreshSession());

    expect(screen.getByTestId('blog')).toHaveTextContent('https://milibroteca.blog');
    expect(screen.getByTestId('logged')).toHaveTextContent('true');
  });

  it('keeps the current session when /session fails', async () => {
    const fetchMock = await mountLoggedIn();
    fetchMock.mockReturnValueOnce(Promise.reject(new Error('Network down')));

    await act(() => refreshSession());

    expect(screen.getByTestId('token')).toHaveTextContent('token-abc');
    expect(screen.getByTestId('logged')).toHaveTextContent('true');
  });

  it('keeps the current session when /session answers without a token', async () => {
    const fetchMock = await mountLoggedIn();
    fetchMock.mockReturnValueOnce(sessionResponse({}));

    await act(() => refreshSession());

    expect(screen.getByTestId('token')).toHaveTextContent('token-abc');
    expect(screen.getByTestId('logged')).toHaveTextContent('true');
  });
});

// ─── Late / out-of-order responses ───────────────────────────────────────────

/** A /session response the test resolves by hand, to control arrival order. */
const deferredSession = () => {
  let resolve: (userSession: unknown) => void = () => undefined;
  const promise = new Promise((resolvePromise) => {
    resolve = (userSession) => resolvePromise({
      json: () => Promise.resolve({ userSession }),
    });
  });
  return { promise, resolve };
};

describe('UserContextProvider — refreshSession generation guard', () => {
  it('ignores a refresh that resolves after logout', async () => {
    const fetchMock = await mountLoggedIn();
    const lateSession = deferredSession();
    fetchMock
      .mockReturnValueOnce(lateSession.promise) // /session (refresh)
      .mockReturnValueOnce(Promise.resolve({})); // logout

    let pendingRefresh: Promise<void> = Promise.resolve();
    act(() => { pendingRefresh = refreshSession(); });
    await act(async () => { await logoutRequest(); });
    expect(screen.getByTestId('logged')).toHaveTextContent('false');

    await act(async () => {
      lateSession.resolve(SESSION_USER);
      await pendingRefresh;
    });

    expect(screen.getByTestId('logged')).toHaveTextContent('false');
    expect(screen.getByTestId('token')).toHaveTextContent('');
  });

  it('ignores a refresh that resolves after resetUser', async () => {
    const fetchMock = await mountLoggedIn();
    const lateSession = deferredSession();
    fetchMock.mockReturnValueOnce(lateSession.promise);

    let pendingRefresh: Promise<void> = Promise.resolve();
    act(() => { pendingRefresh = refreshSession(); });
    act(() => resetUser());

    await act(async () => {
      lateSession.resolve(SESSION_USER);
      await pendingRefresh;
    });

    expect(screen.getByTestId('logged')).toHaveTextContent('false');
  });

  it('applies only the latest of two overlapping refreshes', async () => {
    const fetchMock = await mountLoggedIn();
    const olderSession = deferredSession();
    const newerSession = deferredSession();
    fetchMock
      .mockReturnValueOnce(olderSession.promise)
      .mockReturnValueOnce(newerSession.promise);

    let olderRefresh: Promise<void> = Promise.resolve();
    let newerRefresh: Promise<void> = Promise.resolve();
    act(() => { olderRefresh = refreshSession(); });
    act(() => { newerRefresh = refreshSession(); });

    // Newer answer first (no channel), then the stale one (with a channel).
    await act(async () => {
      newerSession.resolve({ ...SESSION_USER, reviewerInfo: null });
      await newerRefresh;
    });
    await act(async () => {
      olderSession.resolve({
        ...SESSION_USER,
        reviewerInfo: { blog: { url: 'https://milibroteca.blog', name: 'Mi blog' } },
      });
      await olderRefresh;
    });

    expect(screen.getByTestId('blog')).toHaveTextContent('');
    expect(screen.getByTestId('token')).toHaveTextContent('token-abc');
  });
});

describe('UserContextProvider — initial session load', () => {
  it('ignores an initial anonymous session that lands after the user logged in', async () => {
    const initialSession = deferredSession();
    global.fetch = jest.fn().mockReturnValueOnce(initialSession.promise) as unknown as typeof fetch;
    renderProvider();

    // Login completes before the initial /session answer arrives.
    act(() => setUserLogged(SESSION_USER));
    expect(screen.getByTestId('token')).toHaveTextContent('token-abc');

    await act(async () => {
      initialSession.resolve({});
      await initialSession.promise;
    });

    expect(screen.getByTestId('token')).toHaveTextContent('token-abc');
    expect(screen.getByTestId('logged')).toHaveTextContent('true');
  });

  it('applies the initial session when nothing replaced it in the meantime', async () => {
    await mountLoggedIn();
    expect(screen.getByTestId('logged')).toHaveTextContent('true');
  });
});
