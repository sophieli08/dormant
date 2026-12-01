// Each function returns an error message, or undefined if the value is OK.

// Accepts @upenn.edu and school subdomains like @seas.upenn.edu and @wharton.upenn.edu
export function isPennEmail(email: string) {
  return /@([a-z0-9-]+\.)*upenn\.edu$/i.test(email.trim());
}

export function validateEmail(email: string) {
  if (!email.trim()) return 'Enter your email';
  if (!isPennEmail(email)) return 'Please use your Penn email (@upenn.edu)';
}

export function validatePassword(password: string) {
  if (password.length < 8) return 'Password must be at least 8 characters';
}

export function validateMatch(password: string, confirm: string) {
  if (password !== confirm) return "Passwords don't match";
}
