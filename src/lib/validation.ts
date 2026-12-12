// Each function returns an error message, or undefined if the value is OK.

// A school email (…@upenn.edu, …@cc.gatech.edu). Which schools dormant is at is the database's
// call (public.schools, school_for_email): it says so if yours isn't one yet.
function isSchoolEmail(email: string) {
  return /@([a-z0-9-]+\.)+edu$/i.test(email.trim());
}

export function validateEmail(email: string) {
  if (!email.trim()) return 'Enter your email';
  if (!isSchoolEmail(email)) return 'Use your school email (.edu)';
}

export function validatePassword(password: string) {
  if (password.length < 8) return 'Password must be at least 8 characters';
}

export function validateMatch(password: string, confirm: string) {
  if (password !== confirm) return "Passwords don’t match";
}

// Usernames: 3–20 letters, numbers, "_" or ".", starting with a letter or number. Saved lowercase.
export function cleanUsername(username: string) {
  return username.trim().replace(/^@/, '').toLowerCase();
}

export function validateUsername(username: string) {
  const u = cleanUsername(username);
  if (!u) return 'Pick a username';
  if (u.length < 3) return 'Usernames are at least 3 characters';
  if (u.length > 20) return 'Usernames are at most 20 characters';
  if (!/^[a-z0-9]/.test(u)) return 'Start with a letter or number';
  if (!/^[a-z0-9_.]+$/.test(u)) return 'Use only letters, numbers, _ and .';
}
