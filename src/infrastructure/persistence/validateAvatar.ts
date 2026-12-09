export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
export const MAX_AVATAR_DIMENSION = 4096;
const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);

function ascii(bytes: Uint8Array, from: number, count: number): string {
  return String.fromCharCode(...bytes.subarray(from, from + count));
}

/** Read encoded dimensions before asking the browser to allocate decoded pixels. */
export function inspectRaster(
  bytes: Uint8Array,
  mimeType: string,
): { width: number; height: number } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0;
  let height = 0;
  if (
    mimeType === 'image/png' &&
    bytes.length >= 24 &&
    bytes[0] === 137 &&
    ascii(bytes, 1, 3) === 'PNG' &&
    bytes[4] === 13 &&
    bytes[5] === 10 &&
    bytes[6] === 26 &&
    bytes[7] === 10 &&
    ascii(bytes, 12, 4) === 'IHDR'
  ) {
    width = view.getUint32(16);
    height = view.getUint32(20);
  } else if (mimeType === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216) {
    let offset = 2;
    while (offset + 3 < bytes.length) {
      if (bytes[offset] !== 255) break;
      while (offset < bytes.length && bytes[offset] === 255) offset++;
      const marker = bytes[offset++];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > bytes.length) break;
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > bytes.length) break;
      if (
        [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(
          marker,
        ) &&
        length >= 8
      ) {
        height = view.getUint16(offset + 3);
        width = view.getUint16(offset + 5);
        break;
      }
      offset += length;
    }
  } else if (
    mimeType === 'image/webp' &&
    bytes.length >= 30 &&
    ascii(bytes, 0, 4) === 'RIFF' &&
    ascii(bytes, 8, 4) === 'WEBP'
  ) {
    const chunk = ascii(bytes, 12, 4);
    if (chunk === 'VP8X') {
      width = 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16);
      height = 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16);
    } else if (chunk === 'VP8 ' && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      width = view.getUint16(26, true) & 0x3fff;
      height = view.getUint16(28, true) & 0x3fff;
    } else if (chunk === 'VP8L' && bytes[20] === 0x2f) {
      const bits = view.getUint32(21, true);
      width = (bits & 0x3fff) + 1;
      height = ((bits >>> 14) & 0x3fff) + 1;
    }
  }
  if (!width || !height) throw new Error('Файл не является поддерживаемым PNG, JPEG или WebP.');
  if (width > MAX_AVATAR_DIMENSION || height > MAX_AVATAR_DIMENSION) {
    throw new Error('Размер изображения должен быть не больше 4096 × 4096 пикселей.');
  }
  return { width, height };
}

export async function validateAvatar(file: File): Promise<Blob> {
  if (!allowedTypes.has(file.type))
    throw new Error('Выберите PNG, JPEG или WebP. SVG и GIF не поддерживаются.');
  if (file.size === 0 || file.size > MAX_AVATAR_BYTES)
    throw new Error('Размер аватара должен быть от 1 байта до 2 МБ.');
  inspectRaster(new Uint8Array(await file.arrayBuffer()), file.type);
  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      throw new Error('Изображение повреждено или не поддерживается браузером.');
    }
    try {
      if (
        !bitmap.width ||
        !bitmap.height ||
        bitmap.width > MAX_AVATAR_DIMENSION ||
        bitmap.height > MAX_AVATAR_DIMENSION
      ) {
        throw new Error('Размер изображения должен быть не больше 4096 × 4096 пикселей.');
      }
    } finally {
      bitmap.close();
    }
  } else {
    const url = URL.createObjectURL(file);
    try {
      await new Promise<void>((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
          if (
            image.naturalWidth &&
            image.naturalHeight &&
            image.naturalWidth <= MAX_AVATAR_DIMENSION &&
            image.naturalHeight <= MAX_AVATAR_DIMENSION
          )
            resolve();
          else reject(new Error('Недопустимый размер изображения.'));
        };
        image.onerror = () => reject(new Error('Не удалось декодировать изображение.'));
        image.src = url;
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  return file.slice(0, file.size, file.type);
}
