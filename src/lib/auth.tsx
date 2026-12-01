import { createContext, ReactNode, useContext, useState } from 'react';

type User = { id: string; name: string; email: string };

type AuthValue = {
  user: User | null;
  signIn: (email: string, password: string) => Promise<void>;
  // Creates the account but does NOT log in: the user must confirm their Penn email first.
  signUp: (name: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

const wait = (ms = 500) => new Promise((resolve) => setTimeout(resolve, ms)); // fake network delay

// MOCK: backend replaces these with Supabase auth calls (see docs/BACKEND_TASKS.md, Task 4).
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);

  const value: AuthValue = {
    user,
    signIn: async (email, password) => {
      await wait();
      if (!email || !password) throw new Error('Enter your email and password');
      setUser({ id: 'me', name: 'Spark', email });
    },
    signUp: async () => {
      await wait();
    },
    sendPasswordReset: async () => {
      await wait();
    },
    updatePassword: async () => {
      await wait();
    },
    signOut: async () => setUser(null),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
