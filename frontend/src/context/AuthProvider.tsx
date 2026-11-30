import { useState, useEffect, useCallback, type ReactNode } from 'react';
import { isAxiosError } from 'axios';
import { authApi, type AuthResponse, type User } from '../api/auth';
import { apiErrorMessage } from '../utils/errors';
import { AuthContext } from './AuthContext';

// Only these mean the saved token is no longer valid. Anything else (no
// response, 5xx) is an outage, and the user should stay signed in.
const isRejectedSession = (err: unknown) =>
  isAxiosError(err) && (err.response?.status === 401 || err.response?.status === 404);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('auth_token'));
  const [viewAsUserId, setViewAsUserId] = useState<string | null>(() => localStorage.getItem('view_as_user'));
  // Only the initial token needs verifying; logins/signups set the user directly.
  const [loading, setLoading] = useState(() => !!localStorage.getItem('auth_token'));
  const [sessionError, setSessionError] = useState('');
  const [sessionCheck, setSessionCheck] = useState(0);

  const isAdmin = user?.role === 'admin';
  const isViewOnly = !!viewAsUserId;

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    authApi.getMe()
      .then(res => { if (!cancelled) { setUser(res.data); setSessionError(''); } })
      .catch(err => {
        if (cancelled) return;
        if (isRejectedSession(err)) {
          localStorage.removeItem('auth_token');
          setToken(null);
          setUser(null);
          return;
        }
        setSessionError(apiErrorMessage(err, 'The server could not be reached.'));
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [token, sessionCheck]);

  const retrySession = useCallback(() => {
    setSessionError('');
    setLoading(true);
    setSessionCheck(n => n + 1);
  }, []);

  const startSession = useCallback((data: AuthResponse) => {
    localStorage.setItem('auth_token', data.token);
    setSessionError('');
    setToken(data.token);
    setUser(data.user);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await authApi.login({ email, password });
    startSession(res.data);
  }, [startSession]);

  const signup = useCallback(async (name: string, email: string, password: string) => {
    const res = await authApi.signup({ name, email, password });
    startSession(res.data);
  }, [startSession]);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const res = await authApi.changePassword({ current_password: currentPassword, new_password: newPassword });
    const { token: next, user: updated } = res.data;
    if (next && updated) startSession({ token: next, user: updated });
  }, [startSession]);

  const logout = useCallback(() => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('view_as_user');
    setSessionError('');
    setToken(null);
    setUser(null);
    setViewAsUserId(null);
  }, []);

  const setViewAsUser = useCallback((userId: string | null) => {
    if (userId) {
      localStorage.setItem('view_as_user', userId);
    } else {
      localStorage.removeItem('view_as_user');
    }
    setViewAsUserId(userId);
  }, []);

  const updateUser = useCallback((u: User) => setUser(u), []);

  return (
    <AuthContext.Provider value={{
      user, token, isAdmin, isViewOnly, viewAsUserId, loading, sessionError, retrySession,
      login, signup, changePassword, logout, setViewAsUser, updateUser,
    }}>
      {children}
    </AuthContext.Provider>
  );
}
