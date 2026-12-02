import { AuthError, Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

type User = { id: string; name: string; email: string };

type AuthValue = {
  user: User | null;
  signIn: (email: string, password: string) => Promise<void>;
  // Creates the account but does NOT log in: the user must confirm their Penn email first.
  signUp: (name: string, username: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

function toUser(session: Session | null): User | null {
  if (!session) return null;
  const { id, email = '', user_metadata } = session.user;
  return { id, email, name: (user_metadata?.full_name as string | undefined) ?? '' };
}

// Turn Supabase errors into messages the screens can show as-is.
function readable(error: AuthError): Error {
  switch (error.code) {
    case 'invalid_credentials':
      return new Error('Wrong email or password');
    case 'email_not_confirmed':
      return new Error('Confirm your email first. Check your Penn inbox for the link.');
    case 'user_already_exists':
    case 'email_exists':
      return new Error('An account with this email already exists. Try logging in.');
    case 'weak_password':
      return new Error('That password is too weak. Try a longer one.');
    case 'same_password':
      return new Error('Your new password must be different from your old one.');
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return new Error('Too many attempts. Wait a few minutes and try again.');
    case 'session_not_found':
    case 'otp_expired':
      return new Error('This reset link has expired. Request a new one.');
  }
  // The Penn-email database trigger's message gets replaced by this generic one.
  if (/database error saving new user/i.test(error.message)) {
    return new Error('Please sign up with your Penn email (@upenn.edu)');
  }
  if (/auth session missing/i.test(error.message)) {
    return new Error('This reset link has expired. Request a new one.');
  }
  return new Error(error.message || 'Something went wrong. Try again.');
}

// Password reset links come in two forms:
//
// 1. Supabase's default email: <app>/reset-password#access_token=...&refresh_token=...&type=recovery
//    Supabase already spent the one-time token, so the link carries a login session.
//    Email scanners like Outlook Safe Links open links first and use the token up,
//    so with Penn (Outlook) inboxes this arrives as #error_code=otp_expired instead.
//
// 2. Custom email template (needs custom SMTP, see docs/BACKEND_TASKS.md Task 4):
//    <app>/reset-password?token_hash=...&type=recovery
//    The token is only spent when the user submits a new password, so scanners can't use it up.
function recoveryFromUrl(url: string | null) {
  if (!url) return null;
  const [beforeHash, hash = ''] = url.split('#');
  const query = new URLSearchParams(beforeHash.split('?')[1] ?? '');
  const tokenHash = query.get('token_hash');
  if (query.get('type') === 'recovery' && tokenHash) return { tokenHash } as const;

  const fragment = new URLSearchParams(hash);
  const access_token = fragment.get('access_token');
  const refresh_token = fragment.get('refresh_token');
  if (fragment.get('type') === 'recovery' && access_token && refresh_token) {
    return { session: { access_token, refresh_token } } as const;
  }
  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  // While resetting a password, Supabase gives us a temporary session. Keep `user` null
  // during that time so the app stays on the logged-out screens (where /reset-password is).
  const recovering = useRef(false);
  const resetTokenHash = useRef<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!recovering.current) setUser(toUser(data.session));
      setReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!recovering.current) setUser(toUser(session));
    });

    async function handleUrl(url: string | null) {
      const recovery = recoveryFromUrl(url);
      if (!recovery) return;
      if (recovery.tokenHash) {
        resetTokenHash.current = recovery.tokenHash;
      } else if (recovery.session) {
        recovering.current = true;
        setUser(null);
        await supabase.auth.setSession(recovery.session);
      }
    }
    Linking.getInitialURL().then(handleUrl);
    const sub = Linking.addEventListener('url', ({ url }) => handleUrl(url));

    return () => {
      listener.subscription.unsubscribe();
      sub.remove();
    };
  }, []);

  const value: AuthValue = {
    user,
    signIn: async (email, password) => {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw readable(error);
    },
    signUp: async (name, username, email, password) => {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        // the database copies these onto the new profile (handle_new_user)
        options: { data: { full_name: name, username } },
      });
      if (error) throw readable(error);
      // With email confirmation on, Supabase doesn't error for an existing email
      // (so emails can't be probed); it returns a user with no identities instead.
      if (data.user && data.user.identities?.length === 0) {
        throw new Error('An account with this email already exists. Try logging in.');
      }
      // If confirmation is ever turned off, signUp logs the user in. Undo that so
      // the flow matches the "confirm your email" screen.
      if (data.session) await supabase.auth.signOut();
    },
    sendPasswordReset: async (email) => {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: Linking.createURL('/reset-password'),
      });
      if (error) throw readable(error);
    },
    updatePassword: async (newPassword) => {
      const token_hash = resetTokenHash.current;
      if (!token_hash && !recovering.current) {
        throw new Error('Open the reset link from your email to set a new password.');
      }
      recovering.current = true; // don't switch to the logged-in screens mid-reset
      try {
        if (token_hash) {
          const verified = await supabase.auth.verifyOtp({ token_hash, type: 'recovery' });
          if (verified.error) throw readable(verified.error);
          resetTokenHash.current = null; // used up, whatever happens next
        }
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        if (error) throw readable(error);
      } finally {
        // The screen then sends them to Log In with the new password.
        await supabase.auth.signOut({ scope: 'local' });
        recovering.current = false;
      }
    },
    // Always clears the session on this device, even if the network call fails.
    signOut: async () => {
      await supabase.auth.signOut();
    },
  };

  // Wait for the saved session so logged-in users don't flash the login screen.
  if (!ready) return null;

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
