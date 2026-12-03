import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

// Timelapse photos live on the phone, one folder per session:
//   <app documents>/timelapses/<sessionId>/<time taken>.jpg
// Nothing is uploaded unless you tap "Share with friends" (shareTimelapse in api.ts).

function folder(sessionId: string) {
  return new Directory(Paths.document, 'timelapses', sessionId);
}

// Move a photo the camera just took into the session's folder. Returns its new path.
export function saveFrame(sessionId: string, photoUri: string) {
  const dir = folder(sessionId);
  if (!dir.exists) dir.create({ intermediates: true });
  // Named by the time it was taken (e.g. 1796113929664.jpg): always unique, and sorts in order.
  // (Numbering 0001, 0002… could clash when the camera restarts mid-photo.)
  let name = `${Date.now()}.jpg`;
  if (new File(dir, name).exists) name = `${Date.now()}-${Math.round(Math.random() * 1e6)}.jpg`;
  const photo = new File(photoUri);
  photo.move(new File(dir, name));
  return photo.uri;
}

// The website has its own version (timelapse.web.ts), which keeps the photos in the browser
export const timelapseSupported = Platform.OS !== 'web';

// All photos for a session, in order. Empty if there's no timelapse.
// (async because the website reads them from the browser's storage)
export async function listFrames(sessionId: string): Promise<string[]> {
  if (!timelapseSupported) return [];
  const dir = folder(sessionId);
  if (!dir.exists) return [];
  return dir
    .list()
    .filter((item) => item instanceof File && item.uri.endsWith('.jpg'))
    .map((file) => file.uri)
    .sort();
}

export async function deleteTimelapse(sessionId: string): Promise<void> {
  if (!timelapseSupported) return;
  const dir = folder(sessionId);
  if (dir.exists) dir.delete();
}

// When the last photo was taken for each session. The camera can move between the small tile and
// the full-screen view (a new camera each time), so this keeps the 5/10/30 s rhythm going.
const lastShot = new Map<string, number>();
export const getLastShot = (sessionId: string) => lastShot.get(sessionId) ?? 0;
export const setLastShot = (sessionId: string, time: number) => lastShot.set(sessionId, time);
