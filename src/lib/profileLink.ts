export function usernameHref(username: string) {
  return `/profile/${encodeURIComponent(username)}` as const;
}
