const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 24_000_000;
const MAX_TEXTURE_SIDE = 2048;

export type Artwork = {
  name: string;
  texture: HTMLCanvasElement;
  thumbnail: string;
  outline: Point[];
  center: Point;
  unitsPerPixel: number;
  cuts: AcrylicCuts;
  backgroundRemoved: boolean;
};

type ArtworkOptions = {
  backgroundRemoved?: boolean;
};

function convexHull(points: Point[]) {
  points.sort((a, b) => a.x - b.x || a.y - b.y);

  function halfHull(sorted: Point[]) {
    const hull: Point[] = [];

    for (const point of sorted) {
      while (hull.length >= 2) {
        const a = hull[hull.length - 2];
        const b = hull[hull.length - 1];
        const cross = (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);
        if (cross > 0) break;
        hull.pop();
      }
      hull.push(point);
    }

    return hull.slice(0, -1);
  }

  return [...halfHull(points), ...halfHull(points.reverse())];
}

function readOutline({ data, width, height }: ImageData) {
  const edges: Point[] = [];
  let left = width;
  let right = 0;
  let top = height;
  let bottom = 0;

  // Each row contributes only the outer pixel corners needed for a convex outline.
  for (let y = 0; y < height; y += 1) {
    let start = 0;
    let end = width;
    const row = y * width;

    while (start < end && data[(row + start) * 4 + 3] < 8) start += 1;
    if (start === end) continue;
    while (data[(row + end - 1) * 4 + 3] < 8) end -= 1;

    left = Math.min(left, start);
    right = Math.max(right, end);
    top = Math.min(top, y);
    bottom = y + 1;
    edges.push({ x: start, y }, { x: end, y }, { x: start, y: bottom }, { x: end, y: bottom });
  }

  if (edges.length === 0) throw new Error('В PNG нет видимого рисунка.');

  return {
    outline: convexHull(edges),
    center: { x: (left + right) / 2, y: (top + bottom) / 2 },
    unitsPerPixel: 2.6 / Math.max(right - left, bottom - top),
  };
}

function createThumbnail(texture: HTMLCanvasElement) {
  const thumbnailCanvas = document.createElement('canvas');
  const thumbnailScale = Math.min(1, 160 / Math.max(texture.width, texture.height));
  thumbnailCanvas.width = Math.max(1, Math.round(texture.width * thumbnailScale));
  thumbnailCanvas.height = Math.max(1, Math.round(texture.height * thumbnailScale));
  thumbnailCanvas.getContext('2d')?.drawImage(texture, 0, 0, thumbnailCanvas.width, thumbnailCanvas.height);
  return thumbnailCanvas.toDataURL('image/png');
}

function createArtwork(name: string, texture: HTMLCanvasElement, options: ArtworkOptions = {}): Artwork {
  const context = texture.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Браузер не смог подготовить рисунок для превью.');
  const image = context.getImageData(0, 0, texture.width, texture.height);
  const layout = readOutline(image);

  return {
    name,
    texture,
    thumbnail: createThumbnail(texture),
    ...layout,
    cuts: createAcrylicCuts(image, layout.center, layout.unitsPerPixel),
    backgroundRemoved: options.backgroundRemoved ?? false,
  };
}

function colorDistance(data: Uint8ClampedArray, offset: number, red: number, green: number, blue: number) {
  return Math.hypot(data[offset] - red, data[offset + 1] - green, data[offset + 2] - blue);
}

function getOpaqueEdgeColors(image: ImageData) {
  const colors: [number, number, number][] = [];
  const { data, width, height } = image;
  const candidates = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ];

  for (const [x, y] of candidates) {
    const offset = (y * width + x) * 4;
    if (data[offset + 3] >= 8) colors.push([data[offset], data[offset + 1], data[offset + 2]]);
  }

  return colors;
}

function removeBackgroundPixels(image: ImageData) {
  const { data, width, height } = image;
  const edgeColors = getOpaqueEdgeColors(image);
  if (edgeColors.length === 0) throw new Error('Фон уже прозрачен или в изображении нет видимого рисунка.');

  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let queueLength = 0;
  const tolerance = 46;

  const enqueue = (x: number, y: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const index = y * width + x;
    if (visited[index]) return;
    visited[index] = 1;
    const offset = index * 4;
    if (data[offset + 3] < 8) return;
    const matchesEdgeColor = edgeColors.some(([red, green, blue]) => colorDistance(data, offset, red, green, blue) <= tolerance);
    if (matchesEdgeColor) queue[queueLength++] = index;
  };

  for (let x = 0; x < width; x += 1) {
    enqueue(x, 0);
    enqueue(x, height - 1);
  }
  for (let y = 1; y < height - 1; y += 1) {
    enqueue(0, y);
    enqueue(width - 1, y);
  }

  let removed = 0;
  for (let cursor = 0; cursor < queueLength; cursor += 1) {
    const index = queue[cursor];
    const offset = index * 4;
    data[offset + 3] = 0;
    removed += 1;
    const x = index % width;
    const y = Math.floor(index / width);
    enqueue(x - 1, y);
    enqueue(x + 1, y);
    enqueue(x, y - 1);
    enqueue(x, y + 1);
  }

  if (removed === 0) throw new Error('Не удалось найти однотонный фон по краям изображения.');
  return removed;
}

export async function readArtwork(file: File): Promise<Artwork> {
  if (file.size > MAX_FILE_SIZE) throw new Error('Размер PNG не должен превышать 20 МБ.');

  const header = await file.slice(0, 24).arrayBuffer();
  const bytes = new Uint8Array(header);
  if (bytes.length < 24 || !PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)) {
    throw new Error('Выберите изображение в формате PNG.');
  }

  const png = new DataView(header);
  const width = png.getUint32(16);
  const height = png.getUint32(20);
  if (png.getUint32(8) !== 13 || png.getUint32(12) !== 0x49484452 || !width || !height) {
    throw new Error('Не удалось открыть PNG. Попробуйте другой файл.');
  }
  if (width * height > MAX_IMAGE_PIXELS) throw new Error('Разрешение PNG не должно превышать 24 Мп.');

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('Не удалось открыть PNG. Попробуйте другой файл.');
  }

  try {
    const scale = Math.min(1, MAX_TEXTURE_SIDE / Math.max(bitmap.width, bitmap.height));
    const texture = document.createElement('canvas');
    texture.width = Math.max(1, Math.round(bitmap.width * scale));
    texture.height = Math.max(1, Math.round(bitmap.height * scale));

    const context = texture.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('Браузер не смог подготовить рисунок для превью.');

    context.drawImage(bitmap, 0, 0, texture.width, texture.height);
    return createArtwork(file.name, texture);
  } finally {
    bitmap.close();
  }
}

export function removeArtworkBackground(artwork: Artwork): Artwork {
  const texture = document.createElement('canvas');
  texture.width = artwork.texture.width;
  texture.height = artwork.texture.height;
  const context = texture.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Браузер не смог подготовить локальную обработку фона.');

  context.drawImage(artwork.texture, 0, 0);
  const image = context.getImageData(0, 0, texture.width, texture.height);
  removeBackgroundPixels(image);
  context.putImageData(image, 0, 0);

  return createArtwork(artwork.name, texture, { backgroundRemoved: true });
}
import { createAcrylicCuts, type AcrylicCuts, type Point } from './acrylic-cut';
