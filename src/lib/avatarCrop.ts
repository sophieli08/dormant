type Point = { x: number; y: number };
export type AvatarCrop = Point & { zoom: number };

export const CENTERED_CROP: AvatarCrop = { x: 0.5, y: 0.5, zoom: 1 };
export const MAX_AVATAR_ZOOM = 5;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function avatarCropRect(width: number, height: number, crop: AvatarCrop) {
  const side = Math.min(width, height) / crop.zoom;
  return {
    x: clamp(width * crop.x - side / 2, 0, width - side),
    y: clamp(height * crop.y - side / 2, 0, height - side),
    side,
  };
}

// Move the image point under the old pointer to the new pointer, even while zooming.
export function transformAvatarCrop(
  width: number, height: number, crop: AvatarCrop, requestedZoom: number,
  from: Point = CENTERED_CROP, to: Point = from,
): AvatarCrop {
  const rect = avatarCropRect(width, height, crop);
  const zoom = clamp(requestedZoom, 1, MAX_AVATAR_ZOOM);
  const side = Math.min(width, height) / zoom;
  const x = clamp(rect.x + from.x * rect.side - to.x * side, 0, width - side);
  const y = clamp(rect.y + from.y * rect.side - to.y * side, 0, height - side);
  return { zoom, x: (x + side / 2) / width, y: (y + side / 2) / height };
}

export async function exportAvatarCrop(image: HTMLImageElement, crop: AvatarCrop): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 400;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Couldn’t crop this photo. Try another image.');
  const { x, y, side } = avatarCropRect(image.naturalWidth, image.naturalHeight, crop);
  context.fillStyle = '#FFFFFF';
  context.fillRect(0, 0, 400, 400);
  context.drawImage(image, x, y, side, side, 0, 0, 400, 400);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Couldn’t save the crop. Try another image.'));
    }, 'image/jpeg', 0.82);
  });
}
