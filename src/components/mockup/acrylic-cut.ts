export type Point = { x: number; y: number };

// Preview scale: a 60 mm illustration spans 2.6 scene units.
export const mm = 2.6 / 60;
export const defaultThickness = 2;
export const hangingHoleRadius = 1.85 * mm;

type Grid = { width: number; height: number; mask: Uint8Array };
export type AcrylicCuts = ReturnType<typeof createAcrylicCuts>;

const resolution = 144;
const padding = 56;
const pixels = (units: number) => Math.round(units * resolution);

function offsetMask({ width, height, mask }: Grid, distance: number, grow: boolean) {
  const field = new Uint16Array(mask.length);
  for (let i = 0; i < mask.length; i += 1) field[i] = Boolean(mask[i]) === grow ? 0 : 32767;

  // Chamfer distance approximates a circular offset without stamping a disk at every pixel.
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      field[i] = Math.min(field[i], field[i - 1] + 10, field[i - width] + 10, field[i - width - 1] + 14, field[i - width + 1] + 14);
    }
  }
  for (let y = height - 2; y > 0; y -= 1) {
    for (let x = width - 2; x > 0; x -= 1) {
      const i = y * width + x;
      field[i] = Math.min(field[i], field[i + 1] + 10, field[i + width] + 10, field[i + width - 1] + 14, field[i + width + 1] + 14);
    }
  }
  return Uint8Array.from(field, (value) => Number((value <= distance * 10) === grow));
}

function largestIsland({ mask, width }: Grid, dropSpecks = false) {
  const work = mask.slice();
  const queue = new Int32Array(mask.length);
  let largest = new Int32Array();
  for (let start = 0; start < work.length; start += 1) {
    if (!work[start]) continue;
    let count = 1;
    work[start] = 0;
    queue[0] = start;
    for (let cursor = 0; cursor < count; cursor += 1) {
      const i = queue[cursor];
      for (const next of [i - 1, i + 1, i - width, i + width]) {
        if (!work[next]) continue;
        work[next] = 0;
        queue[count++] = next;
      }
    }
    if (count > largest.length) largest = queue.slice(0, count);
    if (dropSpecks && count < 5) {
      for (let i = 0; i < count; i += 1) mask[queue[i]] = 0;
    }
  }
  // A tiny or hairline image can still define the main island.
  if (dropSpecks) for (const i of largest) mask[i] = 1;
  return largest;
}

function segmentDistanceSquared(point: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length)) : 0;
  return (point.x - a.x - t * dx) ** 2 + (point.y - a.y - t * dy) ** 2;
}

function simplify(points: Point[], start: number, end: number, result: Point[]) {
  let furthest = start;
  let distance = 1.15 ** 2;
  for (let i = start + 1; i < end; i += 1) {
    const candidate = segmentDistanceSquared(points[i], points[start], points[end]);
    if (candidate <= distance) continue;
    furthest = i;
    distance = candidate;
  }
  if (furthest === start) {
    result.push(points[start]);
    return;
  }
  simplify(points, start, furthest, result);
  simplify(points, furthest, end, result);
}

function roundCorners(points: Point[], radius: number) {
  if (points.length < 3) return points;

  const rounded: Point[] = [];
  for (let index = 0; index < points.length; index += 1) {
    const previous = points[(index + points.length - 1) % points.length];
    const current = points[index];
    const next = points[(index + 1) % points.length];
    const incomingLength = Math.hypot(current.x - previous.x, current.y - previous.y);
    const outgoingLength = Math.hypot(next.x - current.x, next.y - current.y);
    const cornerRadius = Math.min(radius, incomingLength * 0.35, outgoingLength * 0.35);

    if (cornerRadius < 0.5) {
      rounded.push(current);
      continue;
    }

    const incoming = {
      x: current.x + ((previous.x - current.x) / incomingLength) * cornerRadius,
      y: current.y + ((previous.y - current.y) / incomingLength) * cornerRadius,
    };
    const outgoing = {
      x: current.x + ((next.x - current.x) / outgoingLength) * cornerRadius,
      y: current.y + ((next.y - current.y) / outgoingLength) * cornerRadius,
    };

    // A short quadratic Bézier around every vertex produces a rounded cut
    // while keeping the original silhouette as the control point.
    rounded.push(incoming);
    for (let step = 1; step <= 3; step += 1) {
      const t = step / 4;
      rounded.push({
        x: (1 - t) ** 2 * incoming.x + 2 * (1 - t) * t * current.x + t ** 2 * outgoing.x,
        y: (1 - t) ** 2 * incoming.y + 2 * (1 - t) * t * current.y + t ** 2 * outgoing.y,
      });
    }
    rounded.push(outgoing);
  }

  return rounded;
}

function traceOutside({ mask, width }: Grid, start: Point) {
  let { x, y } = start;
  let direction = 0;
  const steps = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
  const cellsOnRight = [0, -1, -width - 1, -width];
  const cellsOnLeft = [-width, 0, -1, -width - 1];
  const points: Point[] = [];
  do {
    points.push({ x, y });
    const i = y * width + x;
    // Walk clockwise along pixel edges and turn right first at corner contacts.
    for (const turn of [1, 0, 3]) {
      const next = (direction + turn) % 4;
      if (!mask[i + cellsOnRight[next]] || mask[i + cellsOnLeft[next]]) continue;
      direction = next;
      break;
    }
    x += steps[direction].x;
    y += steps[direction].y;
  } while (x !== start.x || y !== start.y);

  const outline: Point[] = [];
  const middle = Math.floor(points.length / 2);
  points.push(start);
  simplify(points, 0, middle, outline);
  simplify(points, middle, points.length - 1, outline);
  return roundCorners(outline, 4.5);
}

function addDisk({ mask, width }: Grid, x: number, y: number, radius: number) {
  for (let dy = -radius; dy <= radius; dy += 1) {
    const half = Math.floor(Math.sqrt(radius * radius - dy * dy));
    const offset = (y + dy) * width + x;
    mask.fill(1, offset - half, offset + half + 1);
  }
}

export function createAcrylicCuts({ width: imageWidth, height: imageHeight, data }: ImageData, center: Point, unitsPerPixel: number) {
  const gridScale = unitsPerPixel * resolution;
  const span = pixels(2.6) + 2 * padding + 2;
  const origin = span / 2;
  const grid: Grid = { width: span, height: span, mask: new Uint8Array(span * span) };
  for (let y = 0; y < imageHeight; y += 1) {
    const top = Math.floor(origin + (y - center.y) * gridScale) * span;
    const bottom = Math.ceil(origin + (y + 1 - center.y) * gridScale) * span;
    for (let x = 0; x < imageWidth; x += 1) {
      if (data[(y * imageWidth + x) * 4 + 3] < 8) continue;
      const left = Math.floor(origin + (x - center.x) * gridScale);
      const right = Math.ceil(origin + (x + 1 - center.x) * gridScale);
      // Expand whole source pixels when the input is smaller than the working grid.
      if (bottom - top === span && right - left === 1) grid.mask[top + left] = 1;
      else for (let offset = top; offset < bottom; offset += span) grid.mask.fill(1, offset + left, offset + right);
    }
  }

  largestIsland(grid, true);
  const bridge = pixels(3.5 * mm);
  grid.mask = offsetMask(grid, pixels(2 * mm) + bridge, true);
  grid.mask = offsetMask(grid, bridge, false);
  const main = largestIsland(grid);
  const solid: Grid = { ...grid, mask: new Uint8Array(grid.mask.length) };
  const topmost = new Int32Array(span).fill(span);
  let top = span;
  let bottom = 0;
  let sumX = 0;
  let sumY = 0;
  for (const i of main) {
    const x = i % span;
    const y = Math.floor(i / span);
    solid.mask[i] = 1;
    topmost[x] = Math.min(topmost[x], y);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y + 1);
    sumX += x + 0.5;
    sumY += y + 0.5;
  }

  let holeX = 0;
  let best = Infinity;
  const topRow = solid.mask.indexOf(1) % span;
  for (let x = 0; x < span; x += 1) {
    const score = (topmost[x] - top) * 3 + Math.abs(x - sumX / main.length) * 0.4;
    if (score >= best) continue;
    holeX = x;
    best = score;
  }
  const holeY = topmost[holeX] - 1;
  const hanging: Grid = { ...solid, mask: solid.mask.slice() };
  addDisk(hanging, holeX, holeY, pixels(3.25 * mm));

  const tabWidth = pixels(8 * mm);
  const baseDepth = pixels(defaultThickness * mm);
  const stand: Grid = { ...solid, mask: solid.mask.slice() };
  let tabX = 0;
  best = Infinity;
  const tabTop = Math.max(top, bottom - pixels(2.5 * mm));
  for (let x = 0; x < span; x += 1) {
    if (!solid.mask[tabTop * span + x]) continue;
    const score = Math.abs(x - origin);
    if (score >= best) continue;
    tabX = x;
    best = score;
  }
  const tabLeft = tabX - Math.floor(tabWidth / 2);
  const tabRight = tabLeft + tabWidth;
  for (let y = tabTop; y < bottom + baseDepth; y += 1) stand.mask.fill(1, y * span + tabLeft, y * span + tabRight);

  const toWorld = ({ x, y }: Point) => ({ x: (x - origin) / resolution, y: (origin - y) / resolution });
  const cutStart = { x: topRow, y: top };
  const hangingStart = hanging.mask.indexOf(1);
  return {
    keychain: {
      outline: traceOutside(hanging, { x: hangingStart % span, y: Math.floor(hangingStart / span) }).map(toWorld),
      hole: toWorld({ x: holeX + 0.5, y: holeY + 0.5 }),
      centerOfMass: toWorld({ x: sumX / main.length, y: sumY / main.length }),
    },
    stand: {
      outline: traceOutside(stand, cutStart).map(toWorld),
      tab: { ...toWorld({ x: (tabLeft + tabRight) / 2, y: bottom }), width: tabWidth / resolution, depth: baseDepth / resolution },
    },
  };
}
