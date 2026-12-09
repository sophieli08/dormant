// The iOS app's version of spotPhoto.ts: the same shrinking, with iOS's image tools instead of a
// canvas. Returns the saved JPEG file (it works as a Blob: uploads read its bytes).
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export async function shrinkSpotPhoto(uri: string, longSide = 1200): Promise<Blob> {
  try {
    const context = ImageManipulator.manipulate(uri);
    const original = await context.renderAsync();
    const scale = Math.min(1, longSide / Math.max(original.width, original.height));
    const image = scale < 1
      ? await ImageManipulator.manipulate(uri).resize({ width: Math.round(original.width * scale), height: Math.round(original.height * scale) }).renderAsync()
      : original;
    const saved = await image.saveAsync({ compress: 0.85, format: SaveFormat.JPEG });
    return new File(saved.uri) as unknown as Blob;
  } catch {
    throw new Error('Couldn’t open that photo. Try another one.');
  }
}
