export type IcoImage = { size: number; png: Uint8Array };

const HEADER_BYTES = 6;
const ENTRY_BYTES = 16;

/** Packs PNG images into a Windows ICO container (PNG-compressed entries, 32 bits per pixel). */
export function buildIco(images: IcoImage[]): Uint8Array {
  for (const { size } of images) {
    if (!Number.isInteger(size) || size < 1 || size > 256) {
      throw new RangeError(`ICO images must be 1 to 256 pixels; got ${size}`);
    }
  }
  const total = images.reduce((sum, image) => sum + ENTRY_BYTES + image.png.length, HEADER_BYTES);
  const out = new Uint8Array(total);
  const data = new DataView(out.buffer);
  data.setUint16(0, 0, true);
  data.setUint16(2, 1, true);
  data.setUint16(4, images.length, true);

  let offset = HEADER_BYTES + ENTRY_BYTES * images.length;
  images.forEach((image, index) => {
    const entry = HEADER_BYTES + ENTRY_BYTES * index;
    const dimension = image.size === 256 ? 0 : image.size;
    data.setUint8(entry, dimension);
    data.setUint8(entry + 1, dimension);
    data.setUint8(entry + 2, 0); // palette colours
    data.setUint8(entry + 3, 0); // reserved
    data.setUint16(entry + 4, 1, true); // colour planes
    data.setUint16(entry + 6, 32, true); // bits per pixel
    data.setUint32(entry + 8, image.png.length, true);
    data.setUint32(entry + 12, offset, true);
    out.set(image.png, offset);
    offset += image.png.length;
  });
  return out;
}
