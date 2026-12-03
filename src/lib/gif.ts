import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { applyPalette, GIFEncoder, quantize } from 'gifenc';
import { decode } from 'jpeg-js';
import { Platform } from 'react-native';

const GIF_WIDTH = 240;   // pixels wide (small keeps the file and the wait short)
const GIF_FPS = 20;      // frames per second in the GIF
const MAX_FRAMES = 240;  // longest GIF: 240 / 20 = 12 seconds (~6–8 MB)

// Pick `max` photos spread evenly across the whole session
function sample(frames: string[], max: number) {
  if (frames.length <= max) return frames;
  return Array.from({ length: max }, (_, i) => frames[Math.floor((i * frames.length) / max)]);
}

// Turns the timelapse photos into one looping GIF file. Returns the file's path (on the website, a blob: link).
// onProgress gets 0 → 1 so the screen can show a percentage.
export async function makeTimelapseGif(frames: string[], onProgress: (done: number) => void) {
  const picked = sample(frames, MAX_FRAMES);
  const gif = GIFEncoder();
  let palette: number[][] | undefined;

  for (let i = 0; i < picked.length; i++) {
    // 1. shrink the photo
    const image = await ImageManipulator.manipulate(picked[i]).resize({ width: GIF_WIDTH }).renderAsync();
    const small = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });

    // 2. read its pixels (red, green, blue, alpha for every pixel)
    const web = Platform.OS === 'web'; // the website's photos are in memory, not files
    const bytes = web ? new Uint8Array(await (await fetch(small.uri)).arrayBuffer()) : await new File(small.uri).bytes();
    const { width, height, data } = decode(bytes, { useTArray: true });
    if (!web) new File(small.uri).delete();

    // 3. GIFs only have 256 colors: pick them once from the first photo, then reuse them (much faster)
    palette ??= quantize(data, 256, { format: 'rgb444' });
    const pixels = applyPalette(data, palette, 'rgb444');

    // 4. add the frame (the first one carries the colors and "loop forever")
    gif.writeFrame(pixels, width, height, i === 0 ? { palette, delay: 1000 / GIF_FPS, repeat: 0 } : { delay: 1000 / GIF_FPS });

    onProgress((i + 1) / picked.length);
    await new Promise((resolve) => setTimeout(resolve, 0)); // let the screen redraw the progress
  }

  gif.finish();
  if (Platform.OS === 'web') return URL.createObjectURL(new Blob([gif.bytes() as Uint8Array<ArrayBuffer>], { type: 'image/gif' }));
  const out = new File(Paths.cache, `dormant-timelapse-${Date.now()}.gif`);
  out.create({ overwrite: true });
  await out.write(gif.bytes());
  return out.uri;
}
