// A view on screen saved as a JPEG. Only the iOS app does this (viewPhoto.native.ts): the website
// draws its pictures on a canvas instead.
import type { View } from 'react-native';
import type { ComponentRef, RefObject } from 'react';

export async function viewPhoto(_view: RefObject<ComponentRef<typeof View> | null>, _size: number, _quality: number): Promise<Blob> {
  throw new Error('Couldn’t make the picture. Try again.');
}
