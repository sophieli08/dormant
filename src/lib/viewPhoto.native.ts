// The iOS app's version of viewPhoto.ts: a view saved as a square JPEG (react-native-view-shot),
// returned as the saved file (it works as a Blob: uploads read its bytes).
import { File } from 'expo-file-system';
import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

export async function viewPhoto(view: RefObject<ComponentRef<typeof View> | null>, size: number, quality: number): Promise<Blob> {
  const uri = await captureRef(view, { format: 'jpg', quality, width: size, height: size, result: 'tmpfile' });
  return new File(uri) as unknown as Blob;
}
