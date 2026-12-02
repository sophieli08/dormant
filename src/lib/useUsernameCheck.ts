import { usernameAvailable } from './api';
import { useApi } from './useApi';
import { useDebounce } from './useDebounce';
import { cleanUsername, validateUsername } from './validation';

export type UsernameCheck = {
  status: 'empty' | 'invalid' | 'checking' | 'available' | 'taken' | 'yours' | 'unknown';
  message?: string; // what to show under the field
};

// Checks a username as it's typed: format first, then (after a short pause) whether it's free.
// `current` = your own username, which counts as fine.
export function useUsernameCheck(username: string, current?: string | null): UsernameCheck {
  const typed = cleanUsername(username);
  const clean = useDebounce(typed, 400);
  const problem = clean ? validateUsername(clean) : undefined;
  const skip = !clean || !!problem || clean === current;
  const { data, loading, error } = useApi(async () => (skip ? null : usernameAvailable(clean)), [clean, skip]);

  if (!typed) return { status: 'empty' };
  if (typed === current) return { status: 'yours' };
  if (typed !== clean || loading) return { status: 'checking' };
  if (problem) return { status: 'invalid', message: problem };
  if (error) return { status: 'unknown' };
  return data
    ? { status: 'available', message: `@${clean} is free` }
    : { status: 'taken', message: `@${clean} is taken. Try another.` };
}
