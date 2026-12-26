// A picture somebody chose for themselves is made smaller before it is sent: one from a phone can be larger than the server takes, and of a kind it doesn't know.
const SIDE = 1024; // the server makes 512 of it

/** The middle of it, as a square. What this device can't open goes as it is, and the server says what is wrong with it. */
export async function smaller(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) return file;
  const { width, height } = image, side = Math.min(width, height), to = Math.min(SIDE, side), canvas = Object.assign(document.createElement('canvas'), { width: to, height: to }), paint = canvas.getContext('2d')!;
  paint.fillStyle = '#fff'; paint.fillRect(0, 0, to, to); // JPEG knows nothing see-through
  paint.imageSmoothingQuality = 'high';
  paint.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, to, to);
  image.close();
  return new Promise((ok) => canvas.toBlob((b) => ok(b ?? file), 'image/jpeg', .92));
}
