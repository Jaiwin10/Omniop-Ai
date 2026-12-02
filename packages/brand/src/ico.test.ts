import { describe, expect, it } from 'vitest';
import { buildIco } from './ico';

const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

describe('buildIco', () => {
  const images = [
    { size: 16, png: Uint8Array.from([1, 2, 3]) },
    { size: 256, png: Uint8Array.from([4, 5, 6, 7]) },
  ];
  const ico = buildIco(images);
  const data = view(ico);

  it('writes the icon directory header', () => {
    expect(data.getUint16(0, true)).toBe(0); // reserved
    expect(data.getUint16(2, true)).toBe(1); // type: icon
    expect(data.getUint16(4, true)).toBe(2); // image count
  });

  it('writes one directory entry per image (256 is stored as 0)', () => {
    expect(data.getUint8(6)).toBe(16);
    expect(data.getUint8(7)).toBe(16);
    expect(data.getUint8(22)).toBe(0);
    expect(data.getUint16(6 + 4, true)).toBe(1); // colour planes
    expect(data.getUint16(6 + 6, true)).toBe(32); // bits per pixel
    expect(data.getUint32(6 + 8, true)).toBe(3); // byte length of the first PNG
  });

  it('points each entry at its PNG bytes', () => {
    const firstOffset = data.getUint32(6 + 12, true);
    const secondOffset = data.getUint32(22 + 12, true);
    expect(firstOffset).toBe(6 + 16 * 2);
    expect([...ico.slice(firstOffset, firstOffset + 3)]).toEqual([1, 2, 3]);
    expect([...ico.slice(secondOffset, secondOffset + 4)]).toEqual([4, 5, 6, 7]);
    expect(ico.length).toBe(38 + 3 + 4);
  });

  it('rejects sizes an ICO cannot describe', () => {
    expect(() => buildIco([{ size: 512, png: Uint8Array.from([0]) }])).toThrow(/1 to 256/);
  });
});
