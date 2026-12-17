import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode
} from 'react';
import { api, getToken, setToken } from './api';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    city?: string;
    address?: string;
  }) => Promise<User>;
  logout: () => Promise<void>;
  updateProfile: (input: {
    name?: string;
    phone?: string;
    city?: string;
    address?: string;
  }) => Promise<User>;
  hasRole: (...roles: User['role'][]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setTokenState] = useState<string | null>(() => getToken());
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(Boolean(getToken()));

  useEffect(() => {
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    api
      .me()
      .then(({ user: current }) => {
        if (!cancelled) setUser(current);
      })
      .catch(() => {
        if (cancelled) return;
        setToken(null);
        setTokenState(null);
        setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== 'kt_token') return;
      setTokenState(event.newValue);
      if (!event.newValue) setUser(null);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const session = await api.login(email, password);
    setToken(session.token);
    setTokenState(session.token);
    setUser(session.user);
    return session.user;
  }, []);

  const register = useCallback(
    async (input: {
      name: string;
      email: string;
      password: string;
      phone?: string;
      city?: string;
      address?: string;
    }) => {
      const session = await api.register(input);
      setToken(session.token);
      setTokenState(session.token);
      setUser(session.user);
      return session.user;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setToken(null);
      setTokenState(null);
      setUser(null);
    }
  }, []);

  const updateProfile = useCallback(
    async (input: {
      name?: string;
      phone?: string;
      city?: string;
      address?: string;
    }) => {
      const result = await api.updateProfile(input);
      setUser(result.user);
      return result.user;
    },
    []
  );

  const hasRole = useCallback(
    (...roles: User['role'][]) => Boolean(user && roles.includes(user.role)),
    [user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({ user, token, loading, login, register, logout, updateProfile, hasRole }),
    [user, token, loading, login, register, logout, updateProfile, hasRole]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
