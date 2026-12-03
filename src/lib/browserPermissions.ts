export async function browserPermission(name: 'camera' | 'geolocation') {
  try {
    return (await navigator.permissions.query({ name })).state;
  } catch {
    // Some browsers don't expose these permissions through the Permissions API.
    return undefined;
  }
}
