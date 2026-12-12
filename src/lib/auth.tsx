import { AuthError, Session } from '@supabase/supabase-js';
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { forgetPushToken } from './push';
import { supabase } from './supabase';

type User = { id: string; name: string; email: string };

// Sign-up and password reset use 6-digit codes from the email, not links.
// (School email is often Outlook, whose link scanner opens links before the student does and
// uses them up. A code typed into the app can't be used up that way.)
type AuthValue = {
  user: User | null;
  signIn: (emailOrUsername: string, password: string) => Promise<void>; // "you@upenn.edu" or "sophie.li" / "@sophie.li"
  // Creates the account and emails a 6-digit code. Not logged in until the code is entered.
  signUp: (name: string, username: string, email: string, password: string) => Promise<void>;
  verifySignupCode: (email: string, code: string) => Promise<void>; // logs you in
  resendSignupCode: (email: string) => Promise<void>;
  // Forgot password: email a code → check it → choose a new password (then log in again)
  sendPasswordReset: (email: string) => Promise<void>;
  verifyResetCode: (email: string, code: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  cancelReset: () => Promise<void>; // left the reset screen before saving: forget the code
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

function toUser(session: Session | null): User | null {
  if (!session) return null;
  const { id, email = '', user_metadata } = session.user;
  return { id, email, name: (user_metadata?.full_name as string | undefined) ?? '' };
}

// Turn Supabase errors into messages the screens can show as-is.
// The original code stays on the error (e.g. 'email_not_confirmed'), so screens can react to it.
function readable(error: AuthError): Error & { code?: string } {
  return Object.assign(message(error), { code: error.code });
}

function message(error: AuthError): Error {
  switch (error.code) {
    case 'invalid_credentials':
      return new Error('Wrong email or password');
    case 'email_not_confirmed':
      return new Error('Confirm your email first. Enter the 6-digit code we sent to your school email.');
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
    case 'otp_expired':
      // Supabase uses this code for both a wrong code and an old one
      return new Error('That code is wrong or has expired. Check it, or tap Resend code.');
    case 'session_not_found':
      return new Error('That took too long. Start over and request a new code.');
  }
  // The school-email database trigger's message (enforce_penn_email) gets replaced by this generic one.
  if (/database error saving new user/i.test(error.message)) {
    return new Error('dormant isn’t at your school yet. Sign up with your school email.');
  }
  return new Error(error.message || 'Something went wrong. Try again.');
}

const codeOnly = (code: string) => code.replace(/\D/g, '');

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  // A correct reset code logs you in for a moment so you can set a new password. Keep `user`
  // null during that time so the app stays on the logged-out screens (where the reset screen is).
  const recovering = useRef(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!recovering.current) setUser(toUser(data.session));
      setReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!recovering.current) setUser(toUser(session));
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const value: AuthValue = {
    user,
    signIn: async (emailOrUsername, password) => {
      // A username (no "@" except an optional one in front): ask the database for its email.
      // It only answers if the password is right too, so emails stay private.
      let email = emailOrUsername.trim().toLowerCase();
      if (!email.slice(1).includes('@')) {
        const found = await supabase.rpc('email_for_login', { p_username: email, p_password: password });
        if (found.error) {
          if (/too many/i.test(found.error.message)) throw new Error(found.error.message);
          // PGRST202 = the database doesn't have email_for_login (migration 016 not run yet)
          if (found.error.code === 'PGRST202') throw new Error('Logging in with a username isn’t set up yet. Use your school email for now.');
          throw new Error('Couldn’t log in. Check your connection and try again.');
        }
        if (!found.data) throw new Error('Wrong username or password');
        email = found.data as string;
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      // the email goes along with the error, so "Enter your code" knows where the code was sent
      if (error) throw Object.assign(readable(error), { email });
    },
    signUp: async (name, username, email, password) => {
      const { data, error } = await supabase.auth.signUp({
        email: email.toLowerCase(),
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
      // the flow matches the "enter your code" screen.
      if (data.session) await supabase.auth.signOut();
    },
    verifySignupCode: async (email, code) => {
      const { error } = await supabase.auth.verifyOtp({ email: email.toLowerCase(), token: codeOnly(code), type: 'signup' });
      if (error) throw readable(error);
      // logged in: the root layout switches to the tabs
    },
    resendSignupCode: async (email) => {
      const { error } = await supabase.auth.resend({ type: 'signup', email: email.toLowerCase() });
      if (error) throw readable(error);
    },
    sendPasswordReset: async (email) => {
      const { error } = await supabase.auth.resetPasswordForEmail(email.toLowerCase());
      if (error) throw readable(error);
    },
    verifyResetCode: async (email, code) => {
      recovering.current = true; // don't switch to the logged-in screens
      const { error } = await supabase.auth.verifyOtp({ email: email.toLowerCase(), token: codeOnly(code), type: 'recovery' });
      if (error) {
        recovering.current = false;
        throw readable(error);
      }
    },
    updatePassword: async (newPassword) => {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw readable(error); // still verified: they can try another password
      // Saved. Now they log in with the new password (like Swipe4Impact).
      await supabase.auth.signOut({ scope: 'local' });
      recovering.current = false;
    },
    cancelReset: async () => {
      if (!recovering.current) return;
      await supabase.auth.signOut({ scope: 'local' });
      recovering.current = false;
    },
    // Always clears the session on this device, even if the network call fails.
    signOut: async () => {
      await forgetPushToken(); // this phone stops getting this account's pushes (push.native.ts)
      await supabase.auth.signOut({ scope: 'local' }); // other devices stay logged in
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
