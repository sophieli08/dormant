import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { applyPalette, GIFEncoder, quantize } from 'gifenc';
import { decode } from 'jpeg-js';
import { Platform } from 'react-native';

const GIF_WIDTH = 320;   // pixels wide: sharp on a phone screen, still a reasonable file
const GIF_FPS = 20;      // frames per second in the GIF
const MAX_FRAMES = 160;  // longest GIF: 160 / 20 = 8 seconds (~8–13 MB)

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

  for (let i = 0; i < picked.length; i++) {
    // 1. shrink the photo
    const image = await ImageManipulator.manipulate(picked[i]).resize({ width: GIF_WIDTH }).renderAsync();
    const small = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });

    // 2. read its pixels (red, green, blue, alpha for every pixel)
    const web = Platform.OS === 'web'; // the website's photos are in memory, not files
    const bytes = web ? new Uint8Array(await (await fetch(small.uri)).arrayBuffer()) : await new File(small.uri).bytes();
    const { width, height, data } = decode(bytes, { useTArray: true });
    if (!web) new File(small.uri).delete();

    // 3. GIFs only have 256 colors per frame: pick the best 256 for each photo (so a change in light
    //    or what you're wearing doesn't get squeezed into the first photo's colors). rgb565 tells
    //    shades apart finely, so walls and faces don't band. The colors are picked from every 16th
    //    pixel: 3–4× faster, and it looks the same.
    const palette = quantize(samplePixels(data, 16), 256, { format: 'rgb565' });
    const pixels = applyPalette(data, palette, 'rgb565');

    // 4. add the frame with its own colors (the first one also says "loop forever")
    gif.writeFrame(pixels, width, height, { palette, delay: 1000 / GIF_FPS, ...(i === 0 && { repeat: 0 }) });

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

// Every `step`th pixel (red, green, blue, alpha each), for picking the colors quickly
function samplePixels(rgba: Uint8Array, step: number) {
  const out = new Uint8Array(Math.ceil(rgba.length / (4 * step)) * 4);
  for (let i = 0, j = 0; i < rgba.length; i += 4 * step, j += 4) {
    out[j] = rgba[i];
    out[j + 1] = rgba[i + 1];
    out[j + 2] = rgba[i + 2];
    out[j + 3] = rgba[i + 3];
  }
  return out;
}
