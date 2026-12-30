import { tr } from './i18n.ts';
export const MAX_FILE = 4 * 1024 * 1024;

/** Turns a phone photo into a smaller JPEG that is still easy to read. PDFs stay as they are. */
export async function prepareFile(file: File): Promise<Blob> {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    if (file.size > MAX_FILE) throw new Error(tr('{0} is over 4 MB. Add photos of its pages instead.', file.name));
    return file;
  }
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!image) throw new Error(tr('{0} cannot be opened. Only photos and PDF files can be added.', file.name));
  const canvas = document.createElement('canvas');
  // About 2000 pixels keeps a full page of small print readable.
  for (const [side, quality] of [[2000, 0.72], [2000, 0.5], [1500, 0.5]]) {
    const scale = Math.min(1, side / Math.max(image.width, image.height));
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const draw = canvas.getContext('2d')!;
    draw.fillStyle = '#fff';
    draw.fillRect(0, 0, canvas.width, canvas.height);
    draw.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
    if (blob && blob.size < 900 * 1024) return blob;
    if (blob && side === 1500 && blob.size <= MAX_FILE) return blob;
  }
  throw new Error(tr('{0} is too large.', file.name));
}
