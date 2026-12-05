// A spot photo, ready to upload: at most 1200 px on its long side, as a JPEG (the size the other
// spot photos were shrunk to; a phone photo straight from the camera is several MB).
export async function shrinkSpotPhoto(uri: string, longSide = 1200): Promise<Blob> {
  const image = new Image();
  image.decoding = 'async';
  image.src = uri;
  await image.decode().catch(() => {
    throw new Error('Couldn’t open that photo. Try another one.');
  });
  const scale = Math.min(1, longSide / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.naturalWidth * scale);
  canvas.height = Math.round(image.naturalHeight * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Couldn’t open that photo. Try another one.');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Couldn’t save that photo. Try another one.'))), 'image/jpeg', 0.85),
  );
}
