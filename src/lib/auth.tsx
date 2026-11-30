import { createContext, ReactNode, useContext, useState } from 'react';

type User = { id: string; name: string; email: string };

type AuthValue = {
  user: User | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

// MOCK: backend replaces these with Supabase auth calls.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);

  const value: AuthValue = {
    user,
    signIn: async (email) => setUser({ id: 'me', name: 'Spark', email }),
    signUp: async (name, email) => setUser({ id: 'me', name, email }),
    sendPasswordReset: async () => {},
    signOut: async () => setUser(null),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}