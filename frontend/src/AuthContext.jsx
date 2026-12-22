import { createContext, useContext, useState } from 'react';
import api from './api';

export const Auth = createContext(null);
export const useAuth = () => useContext(Auth);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('screening_user')); }
    catch { return null; }
  });

  function signIn(data) {
    localStorage.setItem('screening_token', data.access_token);
    localStorage.setItem('screening_user', JSON.stringify(data.user));
    setUser(data.user);
  }

  function updateUser(nextUser) {
    localStorage.setItem('screening_user', JSON.stringify(nextUser));
    setUser(nextUser);
  }

  async function signOut() {
    try { await api.post('/auth/logout'); }
    catch { /* Clear local credentials even if the API is unavailable. */ }
    localStorage.removeItem('screening_token');
    localStorage.removeItem('screening_user');
    setUser(null);
  }

  return <Auth.Provider value={{ user, signIn, updateUser, signOut }}>{children}</Auth.Provider>;
}
