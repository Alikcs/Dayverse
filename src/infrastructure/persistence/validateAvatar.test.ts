import { describe, expect, it } from 'vitest';
import { inspectRaster } from './validateAvatar';

function pngHeader(width: number, height: number) {
  const bytes = new Uint8Array(24);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10], 0);
  bytes.set([73, 72, 68, 82], 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

describe('raster avatar preflight', () => {
  it('reads PNG dimensions before decoding', () => {
    expect(inspectRaster(pngHeader(256, 512), 'image/png')).toEqual({ width: 256, height: 512 });
  });
  it('rejects extreme decoded dimensions before allocating pixels', () => {
    expect(() => inspectRaster(pngHeader(100_000, 100_000), 'image/png')).toThrow('4096');
  });
  it('rejects disguised SVG and MIME mismatches', () => {
    expect(() => inspectRaster(new TextEncoder().encode('<svg/>'), 'image/png')).toThrow(
      'не является',
    );
    expect(() => inspectRaster(pngHeader(256, 256), 'image/jpeg')).toThrow('не является');
  });
});
