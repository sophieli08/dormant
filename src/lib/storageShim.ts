// The website has the browser's localStorage. storageShim.native.ts gives the iOS app the same, so
// code that saves small things there (a banner you closed, when you left the app) works in both.
export async function hydrateStorage() {}
