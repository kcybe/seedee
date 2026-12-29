// A picture the way the graphics card takes it: its pixels, from the bottom up. `square` cuts out the middle
// of one that isn't, as a video's thumbnail isn't. Decoded, a whole cover takes six megabytes, and three times that
// while it is worked on: so nothing is left for the garbage collector to find later, and how many there are at once is counted (pictures.js).
export async function decode(file, square = false) {
  const whole = await createImageBitmap(file, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const { width, height } = whole, side = Math.min(width, height), cut = square && Math.abs(width - height) >= 8, w = cut ? side : width, h = cut ? side : height;
  const c = typeof document === 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d', { willReadFrequently: true });
  g.setTransform(1, 0, 0, -1, 0, h); g.drawImage(whole, (w - width) >> 1, (h - height) >> 1); whole.close();
  const { data } = g.getImageData(0, 0, w, h);
  c.width = c.height = 0;
  return { data, width: w, height: h };
}
