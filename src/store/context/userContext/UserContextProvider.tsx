import React, {
  useState, useEffect, useRef, useCallback,
} from 'react';
import { useRouter } from 'next/router';
import UserContext from './UserContext';
import { login, logout } from '../../../config/routes';
import { UserLogged } from '../../../interfaces/user';

interface MyProps {
  children: JSX.Element,
}

const initialUser: UserLogged = {
  _id: undefined,
  name: undefined,
  lastName: undefined,
  email: undefined,
  token: undefined,
};

const fetchUserSession = async (): Promise<UserLogged> => {
  const response = await fetch(`${login}/session`, {
    method: 'get',
    mode: 'cors',
    cache: 'no-cache',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });
  const session = await response.json();
  return session.userSession;
};

const UserContextProvider: React.FC<MyProps> = (props: MyProps) => {
  const { children } = props;
  const [user, setUser] = useState(initialUser);
  const [isLogged, setIsLogged] = useState<boolean>(user.token !== undefined);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  // Bumped whenever the in-memory session is replaced (logout, reset, explicit
  // set) and by each new refresh. Both the initial load and refreshes only
  // apply their /session response if the generation is still the one they
  // started with, so a late answer can't resurrect a logged-out user, wipe a
  // login that happened before the initial (anonymous) session landed, or
  // overwrite a newer refresh/update.
  const sessionGenerationRef = useRef(0);

  useEffect(() => {
    setLoading(true);
    async function loadInitialSession() {
      const generation = sessionGenerationRef.current;
      try {
        const userSession = await fetchUserSession();
        if (generation !== sessionGenerationRef.current) return;
        setUser(userSession);
        if (userSession.token) setIsLogged(true);
      } catch (error) {
        console.log(error);
      } finally {
        setLoading(false);
      }
    }
    loadInitialSession();
  }, []);

  // Re-reads the session so DB-backed data (e.g. `reviewerInfo`) is fresh after
  // a save whose response can't be trusted to reflect what was persisted.
  // Unlike the initial load it is best-effort: it doesn't toggle `loading`
  // (AccountPage would unmount the current section) and it only applies a
  // session that still carries a token, so a failed or anonymous response
  // never logs the user out or drops their token. Errors are swallowed for
  // the same reason; the next full load will resync.
  // Stable identity (only refs and state setters inside) so consumers can list
  // it as an effect dependency without re-running on every provider render.
  const refreshSession = useCallback(async (): Promise<void> => {
    sessionGenerationRef.current += 1;
    const generation = sessionGenerationRef.current;
    try {
      const userSession = await fetchUserSession();
      if (generation !== sessionGenerationRef.current) return;
      if (!userSession?.token) return;
      setUser(userSession);
      setIsLogged(true);
    } catch {
      // Keep the current in-memory session.
    }
  }, []);

  const setUserLogged = (userLogged: UserLogged): void => {
    sessionGenerationRef.current += 1;
    setUser(userLogged);
    if (userLogged.token) setIsLogged(true);
  };

  const resetUser = (): void => {
    sessionGenerationRef.current += 1;
    setUser(initialUser);
    setIsLogged(false);
  };

  const logoutRequest = async (): Promise<void> => {
    // Bumped before and after the request: a refresh in flight when logout
    // starts, or one started while the logout request is pending (its
    // /session call may still see the old cookie), must not apply.
    sessionGenerationRef.current += 1;
    try {
      await fetch(logout, {
        method: 'get',
        mode: 'cors',
        cache: 'no-cache',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      sessionGenerationRef.current += 1;
      setUser(initialUser);
      setIsLogged(false);
      router.push('/login');
    } catch (error) {
      console.log(error);
    }
  };

  return (
    <UserContext.Provider value={{
      user,
      setUserLogged,
      isLogged,
      logoutRequest,
      loading,
      resetUser,
      refreshSession,
    }}
    >
      {children}
    </UserContext.Provider>
  );
};

export default UserContextProvider;
