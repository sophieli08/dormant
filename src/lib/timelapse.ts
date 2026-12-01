import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

// Timelapse photos live on the phone, one folder per session:
//   <app documents>/timelapses/<sessionId>/0001.jpg, 0002.jpg, ...
// Nothing is uploaded. (Sharing with friends is backend Task 10.)

function folder(sessionId: string) {
  return new Directory(Paths.document, 'timelapses', sessionId);
}

// Move a photo the camera just took into the session's folder. Returns its new path.
export function saveFrame(sessionId: string, photoUri: string, index: number) {
  const dir = folder(sessionId);
  if (!dir.exists) dir.create({ intermediates: true });
  const name = `${String(index).padStart(4, '0')}.jpg`; // 0001.jpg sorts before 0010.jpg
  const photo = new File(photoUri);
  photo.move(new File(dir, name));
  return photo.uri;
}

// Timelapse only works in the phone app (the browser can't save files like this)
export const timelapseSupported = Platform.OS !== 'web';

// All photos for a session, in order. Empty if there's no timelapse.
export function listFrames(sessionId: string): string[] {
  if (!timelapseSupported) return [];
  const dir = folder(sessionId);
  if (!dir.exists) return [];
  return dir
    .list()
    .filter((item) => item instanceof File && item.uri.endsWith('.jpg'))
    .map((file) => file.uri)
    .sort();
}

export function deleteTimelapse(sessionId: string) {
  if (!timelapseSupported) return;
  const dir = folder(sessionId);
  if (dir.exists) dir.delete();
}
