import {
  CanvasTexture,
  Box3,
  CircleGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Path,
  PlaneGeometry,
  MeshPhysicalMaterial,
  PMREMGenerator,
  PerspectiveCamera,
  Scene,
  DirectionalLight,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  WebGLRenderer,
  TorusGeometry,
  SphereGeometry,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Artwork } from './artwork';
import { defaultThickness, hangingHoleRadius, mm, type Point } from './acrylic-cut';
import { createAcrylicMaterial } from './acrylic-material';
import { createIcecreamCut } from './icecream-cut';
import { createBackdrop } from './preview-backdrop';
import { addKeychainDrag } from './keychain-drag';

const finishes = {
  clear: { tint: 0xf1f8ff, roughness: 0.042, opacity: 0.018 },
  holo: { tint: 0xc9a9ff, roughness: 0.065, opacity: 0.10 },
  glitter: { tint: 0xffdba6, roughness: 0.09, opacity: 0.09 },
  epoxy: { tint: 0xf7fbff, roughness: 0.025, opacity: 0.028 },
};

export type AcrylicFinish = keyof typeof finishes;
export type ProductType = 'keychain' | 'stand' | 'icecream';
export type StandBase = 'circle' | 'oval' | 'semicircle' | 'square' | 'triangle' | 'rectangle' | 'pentagon' | 'hexagon' | 'crystal' | 'paw' | 'butterfly' | 'maple' | 'moon' | 'fish' | 'flame' | 'spikes' | 'bat' | 'drop' | 'star1' | 'star2' | 'star3' | 'star4' | 'star5' | 'star6' | 'star7' | 'star8' | 'star9';
export type HardwareType = 'u' | 'thread' | 'ball-chain' | 'heart' | 'crown' | 'shell' | 'star' | 'moon';
export type SceneView = 'front' | 'side' | 'back';
export type SceneBackground = 'reef' | 'light' | 'dark';

export type SceneOptions = { product: ProductType; base: StandBase; hardware: HardwareType; view: SceneView; background: SceneBackground; size: number };
export type ProductSceneOptions = Pick<SceneOptions, 'product' | 'base' | 'hardware'>;

const standBaseLabels: Record<StandBase, string> = {
  circle: 'Круг', oval: 'Овал', semicircle: 'Полукруг', square: 'Квадрат', triangle: 'Треугольник', rectangle: 'Прямоугольник', pentagon: 'Пятиугольник', hexagon: 'Шестиугольник', crystal: 'Кристалл',
  paw: 'Лапка', butterfly: 'Бабочка', maple: 'Клён', moon: 'Месяц', fish: 'Рыбка', flame: 'Огонь', spikes: 'Шипы', bat: 'Летучая мышь', drop: 'Капля',
  star1: 'Звезда 1', star2: 'Звезда 2', star3: 'Звезда 3', star4: 'Звезда 4', star5: 'Звезда 5', star6: 'Звезда 6', star7: 'Звезда 7', star8: 'Звезда 8', star9: 'Звезда 9',
};
const baseKeys = Object.keys(standBaseLabels) as StandBase[];
const hardwareLabels: Record<HardwareType, string> = { u: 'U-карабин', thread: 'Ниточка', 'ball-chain': 'Шариковая цепочка', heart: 'Сердце', crown: 'Корона', shell: 'Ракушка', star: 'Звезда', moon: 'Луна' };
const hardwareKeys = Object.keys(hardwareLabels) as HardwareType[];

export const productLabels: Record<ProductType, string> = { keychain: 'Брелок', stand: 'Стенд', icecream: 'Брелок-мороженка' };

export const sceneOptions = { baseKeys, standBaseLabels, hardwareKeys, hardwareLabels };

function createBaseShape(base: StandBase) {
  const shape = new Shape();
  if (base === 'circle') shape.absellipse(0, 0, 0.72, 0.72, 0, Math.PI * 2, false, 0);
  else if (base === 'oval') shape.absellipse(0, 0, 0.9, 0.52, 0, Math.PI * 2, false, 0);
  else if (base === 'semicircle') { shape.moveTo(-0.78, -0.48); shape.lineTo(0.78, -0.48); shape.absarc(0, -0.48, 0.78, 0, Math.PI, false); }
  else if (base.startsWith('star')) {
    const variant = Number(base.slice(4));
    const points = 5 + (variant % 3);
    for (let index = 0; index < points * 2; index += 1) {
      const angle = Math.PI / 2 + (index * Math.PI) / points;
      const radius = index % 2 === 0 ? 0.78 : (variant % 2 ? 0.42 : 0.51);
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      if (index === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    shape.closePath();
  } else if (base === 'paw' || base === 'butterfly' || base === 'maple' || base === 'moon' || base === 'fish' || base === 'flame' || base === 'spikes' || base === 'bat' || base === 'drop') {
    const pointsByBase: Record<Exclude<StandBase, 'circle' | 'oval' | 'semicircle' | 'square' | 'triangle' | 'rectangle' | 'pentagon' | 'hexagon' | 'crystal' | 'star1' | 'star2' | 'star3' | 'star4' | 'star5' | 'star6' | 'star7' | 'star8' | 'star9'>, [number, number][]> = {
      paw: [[-0.72,-0.55],[-0.5,-0.2],[-0.34,0.2],[-0.43,0.48],[-0.2,0.68],[0,0.5],[0.2,0.68],[0.43,0.48],[0.34,0.2],[0.5,-0.2],[0.72,-0.55]],
      butterfly: [[0,-0.12],[-0.22,-0.55],[-0.68,-0.72],[-0.76,-0.35],[-0.48,0],[-0.72,0.34],[-0.55,0.7],[-0.16,0.5],[0,0.12],[0.16,0.5],[0.55,0.7],[0.72,0.34],[0.48,0],[0.76,-0.35],[0.68,-0.72],[0.22,-0.55]],
      maple: [[0,-0.78],[0.2,-0.42],[0.58,-0.55],[0.48,-0.15],[0.78,0.05],[0.42,0.25],[0.48,0.62],[0.12,0.48],[0,0.78],[-0.12,0.48],[-0.48,0.62],[-0.42,0.25],[-0.78,0.05],[-0.48,-0.15],[-0.58,-0.55],[-0.2,-0.42]],
      moon: [[0.25,-0.72],[0.58,-0.42],[0.7,0],[0.52,0.45],[0.12,0.72],[-0.3,0.65],[-0.65,0.32],[-0.72,-0.1],[-0.5,-0.48],[-0.12,-0.68],[0.22,-0.65],[0.44,-0.48],[0.18,-0.3],[-0.1,-0.22],[-0.28,0],[0,0.25],[0.3,0.4],[0.48,0.12],[0.38,-0.2]],
      fish: [[-0.72,0],[-0.38,0.4],[0.18,0.48],[0.58,0.22],[0.76,0.44],[0.72,0],[0.76,-0.44],[0.58,-0.22],[0.18,-0.48],[-0.38,-0.4]],
      flame: [[0,-0.76],[-0.5,-0.2],[-0.4,0.32],[-0.15,0.55],[-0.08,0.12],[0.1,0.28],[0.18,0.68],[0.48,0.28],[0.46,-0.15],[0.2,-0.62]],
      spikes: [[-0.72,-0.5],[-0.45,-0.18],[-0.3,-0.68],[-0.12,-0.14],[0.05,-0.72],[0.2,-0.12],[0.42,-0.62],[0.42,-0.08],[0.72,-0.42],[0.48,0.22],[0.5,0.62],[0.15,0.48],[0,0.72],[-0.15,0.48],[-0.5,0.62],[-0.48,0.2]],
      bat: [[-0.78,0.4],[-0.32,0.18],[-0.18,0.54],[0,0.32],[0.18,0.54],[0.32,0.18],[0.78,0.4],[0.62,-0.38],[0.28,-0.2],[0,-0.52],[-0.28,-0.2],[-0.62,-0.38]],
      drop: [[0,0.78],[0.45,0.3],[0.55,-0.12],[0.4,-0.52],[0,-0.72],[-0.4,-0.52],[-0.55,-0.12],[-0.45,0.3]],
    };
    const points = pointsByBase[base];
    points.forEach(([x, y], index) => { if (index === 0) shape.moveTo(x, y); else shape.lineTo(x, y); });
    shape.closePath();
  } else {
    const sides = base === 'square' || base === 'rectangle' ? 4 : base === 'triangle' ? 3 : base === 'pentagon' ? 5 : 6;
    for (let index = 0; index < sides; index += 1) {
      const angle = Math.PI / 2 + (index * Math.PI * 2) / sides;
      const x = Math.cos(angle) * (base === 'rectangle' ? 0.9 : 0.72);
      const y = Math.sin(angle) * (base === 'rectangle' ? 0.46 : 0.72);
      if (index === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    shape.closePath();
  }
  return shape;
}

function createHardware(type: HardwareType, artworkWidth: number) {
  const group = new Group();
  const metal = new MeshPhysicalMaterial({ color: 0xc7cbd0, metalness: 0.94, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.08 });
  const scale = Math.max(0.72, Math.min(1.2, artworkWidth / 2.6));
  if (type === 'u') {
    const ringY = 0.16 * scale;
    const splitRing = new Mesh(new TorusGeometry(0.14 * scale, 0.014 * scale, 14, 64), metal);
    splitRing.position.set(0, ringY, 0.12 * scale);
    group.add(splitRing);
  } else if (type === 'thread' || type === 'ball-chain') {
    const radius = 0.28 * scale;
    const cord = new Mesh(new TorusGeometry(radius, type === 'thread' ? 0.018 : 0.032, 10, 64), metal);
      cord.position.set(0, 0.5 * scale, 0.12); group.add(cord);
    if (type === 'ball-chain') for (let index = 0; index < 18; index += 1) {
      const angle = (index / 18) * Math.PI * 2;
      const bead = new Mesh(new SphereGeometry(0.035 * scale, 12, 8), metal);
      bead.position.set(Math.cos(angle) * radius, (0.5 + Math.sin(angle) * 0.28) * scale, 0.12); group.add(bead);
    }
  } else {
    const charmShape = new Shape();
    const charmY = 0.52 * scale;
    const charmCenterX = 0;
    if (type === 'heart') { charmShape.moveTo(charmCenterX, charmY - 0.28 * scale); charmShape.bezierCurveTo(charmCenterX - 0.42 * scale, charmY + 0.08 * scale, charmCenterX - 0.36 * scale, charmY + 0.35 * scale, charmCenterX, charmY + 0.17 * scale); charmShape.bezierCurveTo(charmCenterX + 0.36 * scale, charmY + 0.35 * scale, charmCenterX + 0.42 * scale, charmY + 0.08 * scale, charmCenterX, charmY - 0.28 * scale); }
    else if (type === 'crown') { charmShape.moveTo(charmCenterX - 0.32 * scale, charmY - 0.2 * scale); charmShape.lineTo(charmCenterX - 0.38 * scale, charmY + 0.2 * scale); charmShape.lineTo(charmCenterX - 0.12 * scale, charmY + 0.04 * scale); charmShape.lineTo(charmCenterX, charmY + 0.28 * scale); charmShape.lineTo(charmCenterX + 0.12 * scale, charmY + 0.04 * scale); charmShape.lineTo(charmCenterX + 0.38 * scale, charmY + 0.2 * scale); charmShape.lineTo(charmCenterX + 0.32 * scale, charmY - 0.2 * scale); charmShape.closePath(); }
    else if (type === 'shell') { charmShape.absarc(charmCenterX, charmY, 0.32 * scale, Math.PI, 0, false); charmShape.lineTo(charmCenterX + 0.2 * scale, charmY - 0.3 * scale); charmShape.lineTo(charmCenterX, charmY - 0.2 * scale); charmShape.lineTo(charmCenterX - 0.2 * scale, charmY - 0.3 * scale); charmShape.closePath(); }
    else if (type === 'star') { for (let index = 0; index < 10; index += 1) { const angle = Math.PI / 2 + index * Math.PI / 5; const radius = (index % 2 ? 0.16 : 0.36) * scale; const x = charmCenterX + Math.cos(angle) * radius; const y = charmY + Math.sin(angle) * radius; if (!index) charmShape.moveTo(x, y); else charmShape.lineTo(x, y); } charmShape.closePath(); }
    else { charmShape.absarc(charmCenterX + 0.04 * scale, charmY, 0.35 * scale, -Math.PI * 0.72, Math.PI * 0.72, false); charmShape.absarc(charmCenterX + 0.2 * scale, charmY, 0.24 * scale, Math.PI * 0.65, -Math.PI * 0.65, true); }
    const charm = new Mesh(new ExtrudeGeometry(charmShape, { depth: 0.045 * scale, bevelEnabled: true, bevelThickness: 0.012 * scale, bevelSize: 0.012 * scale, bevelSegments: 2 }), metal);
    charm.position.z = 0.1;
    group.add(charm);
  }
  return { group, metal, dispose: () => { group.traverse((child) => { if (child instanceof Mesh) child.geometry.dispose(); }); metal.dispose(); } };
}

function createSuspension(type: HardwareType, acrylic: Group, hole: Point, centerOfMass: Point) {
  const hardware = createHardware(type, 2.6);
  const bounds = new Box3().setFromObject(hardware.group, true);
  const upper = new Group();
  const lower = new Group();
  const radius = 0.145;
  const wire = 0.014;
  const isLoop = type === 'u' || type === 'thread' || type === 'ball-chain';
  const mountY = bounds.max.y - (isLoop ? 0.035 : 0.065);
  // The connector sits around the bottom of the hardware and crosses the drilled hole in depth.
  const connector = new Mesh(new TorusGeometry(radius, wire, 12, 64), hardware.metal);
  connector.rotation.y = Math.PI / 2;
  connector.position.y = bounds.min.y - mountY - radius + (isLoop ? 0.073 : 0.025);
  hardware.group.position.set(0, -mountY, -(bounds.min.z + bounds.max.z) / 2);
  lower.position.y = connector.position.y - radius;
  upper.position.set(hole.x, hole.y - lower.position.y + hangingHoleRadius - wire, 0);

  const restAngle = Math.atan2(hole.x - centerOfMass.x, hole.y - centerOfMass.y);
  const seatedAcrylic = new Group();
  seatedAcrylic.rotation.z = restAngle;
  acrylic.position.set(-hole.x, -hole.y - hangingHoleRadius + wire, 0);
  seatedAcrylic.add(acrylic);
  lower.add(seatedAcrylic);
  upper.add(hardware.group, connector, lower);
  const hardwareMeshes: Mesh[] = [connector];
  hardware.group.traverse((child) => { if (child instanceof Mesh) hardwareMeshes.push(child); });
  return {
    upper,
    lower,
    hardwareMeshes,
    seatAcrylic(depth: number) {
      const halfDepth = depth / 2;
      acrylic.position.y = -hole.y - hangingHoleRadius + wire + radius - Math.sqrt(radius * radius - halfDepth * halfDepth);
    },
    dispose() {
      hardware.dispose();
      connector.geometry.dispose();
    },
  };
}

function createIcecream(artwork: Artwork, type: HardwareType) {
  const { bodyShape, stick: stickShape, loop: loopShape, holeY, print: layout, width } = createIcecreamCut(artwork);
  const bodyDepth = 0.35;
  const bodyBevel = 0.025;
  const bodyGeometry = new ExtrudeGeometry(bodyShape, {
    depth: bodyDepth - 2 * bodyBevel,
    bevelEnabled: true,
    bevelThickness: bodyBevel,
    bevelSize: bodyBevel,
    bevelOffset: -bodyBevel,
    bevelSegments: 4,
    curveSegments: 24,
  }).translate(0, 0, bodyBevel - bodyDepth / 2);
  const stickDepth = bodyDepth / 3;
  const stickBevel = bodyBevel / 3;
  const stickGeometry = new ExtrudeGeometry(stickShape, {
    depth: stickDepth - 2 * stickBevel,
    bevelEnabled: true,
    bevelThickness: stickBevel,
    bevelSize: stickBevel,
    bevelOffset: -stickBevel,
    bevelSegments: 3,
    curveSegments: 16,
  }).translate(0, 0, stickBevel - stickDepth / 2);
  const loopGeometry = new ExtrudeGeometry(loopShape, {
    depth: stickDepth - 2 * stickBevel,
    bevelEnabled: true,
    bevelThickness: stickBevel,
    bevelSize: stickBevel,
    bevelOffset: -stickBevel,
    bevelSegments: 3,
    curveSegments: 16,
  }).translate(0, 0, stickBevel - stickDepth / 2);

  const resinFace = createAcrylicMaterial(0.20);
  resinFace.color.setHex(0xa5e5d8);
  const resinEdge = createAcrylicMaterial(0.58);
  resinEdge.color.setHex(0x49bcae);
  resinEdge.roughness = 0.08;
  const body = new Mesh(bodyGeometry, [resinFace, resinEdge]);
  body.renderOrder = 1;
  const stick = new Mesh(stickGeometry, [resinFace, resinEdge]);
  stick.renderOrder = 1;
  const loop = new Mesh(loopGeometry, [resinFace, resinEdge]);
  loop.renderOrder = 1;

  const printGeometry = new PlaneGeometry(layout.width, layout.height);
  const uv = printGeometry.getAttribute('uv');
  for (let index = 0; index < uv.count; index += 1) {
    uv.setXY(index,
      layout.sourceLeft + uv.getX(index) * (layout.sourceRight - layout.sourceLeft),
      1 - layout.sourceBottom + uv.getY(index) * (layout.sourceBottom - layout.sourceTop),
    );
  }
  const map = new CanvasTexture(artwork.texture);
  map.colorSpace = SRGBColorSpace;
  const ink = new MeshBasicMaterial({ map, transparent: true, alphaTest: 0.03, side: DoubleSide, toneMapped: false });
  const print = new Mesh(printGeometry, ink);
  print.position.set(0, layout.y, bodyDepth / 2 - 0.008);

  const hardware = createHardware(type, width);
  const hardwareScale = 0.62;
  hardware.group.scale.setScalar(hardwareScale);
  const hardwareBounds = new Box3().setFromObject(hardware.group, true);
  const ringRadius = 0.085;
  const ringWire = 0.012;
  const jumpRing = type === 'u' ? null : new Mesh(new TorusGeometry(ringRadius, ringWire, 12, 64), hardware.metal);
  jumpRing?.position.set(0, holeY, 0.14);
  if (type === 'u') {
    const localRingY = 0.16 * Math.max(0.72, Math.min(1.2, width / 2.6));
    const localRingZ = 0.12 * Math.max(0.72, Math.min(1.2, width / 2.6));
    hardware.group.position.set(0, holeY - localRingY * hardwareScale, 0.14 - localRingZ * hardwareScale);
  } else {
    hardware.group.position.set(0, holeY - 0.03 - hardwareBounds.min.y,
      0.08 - (hardwareBounds.min.z + hardwareBounds.max.z) / 2);
  }
  const content = new Group();
  content.position.y = -holeY - ringRadius;
  content.add(body, stick, loop, print, hardware.group);
  if (jumpRing) content.add(jumpRing);
  const object = new Group();
  object.add(content);
  return {
    object,
    setSize(size: number) { object.scale.setScalar(size); },
    dispose() {
      hardware.dispose();
      jumpRing?.geometry.dispose();
      bodyGeometry.dispose();
      stickGeometry.dispose();
      loopGeometry.dispose();
      printGeometry.dispose();
      resinFace.dispose();
      resinEdge.dispose();
      ink.dispose();
      map.dispose();
    },
  };
}

const bevel = 0.003;
const acrylicDepth = defaultThickness * mm;

function extrudeAcrylic(shape: Shape, thickness: number) {
  // Beveled extrusion in this Three.js version doesn't keep holes in the end faces.
  if (shape.holes.length) {
    return new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 24 })
      .translate(0, 0, -thickness / 2);
  }
  return new ExtrudeGeometry(shape, {
    depth: thickness - 2 * bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 24,
  }).translate(0, 0, bevel - thickness / 2);
}

function createStandBase(type: StandBase, tab: Point & { width: number; depth: number }, materials: MeshPhysicalMaterial[]) {
  const shape = createBaseShape(type);
  const outline = shape.getPoints(24);
  const halfWidth = tab.width / 2 + 0.008;
  const halfDepth = 5 * mm / 2 + 0.008;
  const fits = (x: number, y: number) => {
    let inside = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const a = outline[i];
      const b = outline[j];
      if ((a.y > y) !== (b.y > y) && x < a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y)) inside = !inside;

      // Complete containment: a notch in the outline must not cross the slot.
      if (Math.abs(a.x - x) <= halfWidth && Math.abs(a.y - y) <= halfDepth) return false;
      for (const edgeX of [x - halfWidth, x + halfWidth]) {
        if ((a.x > edgeX) === (b.x > edgeX)) continue;
        const crossingY = a.y + (b.y - a.y) * (edgeX - a.x) / (b.x - a.x);
        if (Math.abs(crossingY - y) <= halfDepth) return false;
      }
      for (const edgeY of [y - halfDepth, y + halfDepth]) {
        if ((a.y > edgeY) === (b.y > edgeY)) continue;
        const crossingX = a.x + (b.x - a.x) * (edgeY - a.y) / (b.y - a.y);
        if (Math.abs(crossingX - x) <= halfWidth) return false;
      }
    }
    return inside;
  };
  // Keep the slot near the middle even on concave bases such as the crescent.
  let slotX = 0;
  let slotY = 0;
  let best = Infinity;
  for (let x = -28; x <= 28; x += 1) {
    for (let y = -28; y <= 28; y += 1) {
      const distance = x * x + y * y;
      if (distance >= best || !fits(x / 40, y / 40)) continue;
      slotX = x / 40;
      slotY = y / 40;
      best = distance;
    }
  }
  const base = new Mesh(new ExtrudeGeometry(shape, { depth: tab.depth, bevelEnabled: false }), materials);
  base.renderOrder = 1;
  base.rotation.x = -Math.PI / 2;
  base.position.set(tab.x - slotX, tab.y - tab.depth / 2, slotY);
  return {
    mesh: base,
    setThickness(depth: number) {
      const halfDepth = depth / 2 + 0.005;
      const slot = new Path();
      slot.moveTo(slotX - halfWidth, slotY - halfDepth);
      slot.lineTo(slotX + halfWidth, slotY - halfDepth);
      slot.lineTo(slotX + halfWidth, slotY + halfDepth);
      slot.lineTo(slotX - halfWidth, slotY + halfDepth);
      slot.closePath();
      shape.holes[0] = slot;
      base.geometry.dispose();
      base.geometry = extrudeAcrylic(shape, tab.depth);
    },
  };
}

function createAcrylicProduct({ texture, cuts, center, unitsPerPixel }: Artwork, options: ProductSceneOptions) {
  const { outline } = options.product === 'stand' ? cuts.stand : cuts.keychain;
  const shape = new Shape();
  outline.forEach(({ x, y }, index) => {
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  const { hole, centerOfMass } = cuts.keychain;
  if (options.product === 'keychain') {
    const path = new Path();
    path.absarc(hole.x, hole.y, hangingHoleRadius, 0, 2 * Math.PI, false);
    shape.holes.push(path);
  }
  const bodyGeometry = extrudeAcrylic(shape, acrylicDepth);
  const acrylicFace = createAcrylicMaterial(finishes.clear.opacity);
  const acrylicEdge = createAcrylicMaterial(0.25);
  const acrylicMaterials = [acrylicFace, acrylicEdge];
  const body = new Mesh(bodyGeometry, acrylicMaterials);
  body.renderOrder = 1;
  const printGeometry = new ShapeGeometry(shape, 24);
  const position = printGeometry.getAttribute('position');
  const uv = printGeometry.getAttribute('uv');
  for (let index = 0; index < uv.count; index += 1) {
    const x = center.x + position.getX(index) / unitsPerPixel;
    const y = center.y - position.getY(index) / unitsPerPixel;
    uv.setXY(index, x / texture.width, 1 - y / texture.height);
  }

  const map = new CanvasTexture(texture);
  map.colorSpace = SRGBColorSpace;
  // Render the single decal before the transparent acrylic shell so it stays visible from both sides.
  const ink = new MeshBasicMaterial({
    map,
    side: DoubleSide,
    transparent: true,
    alphaTest: 0.03,
    toneMapped: false,
  });
  // The cut extends past the PNG; don't smear its outermost texels across clear acrylic.
  ink.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      if (any(lessThan(vMapUv, vec2(0.0))) || any(greaterThan(vMapUv, vec2(1.0)))) discard;
    `);
  };
  const acrylicBody = new Group();
  const print = new Mesh(printGeometry, ink);
  print.position.z = acrylicDepth / 2 + 0.001;
  acrylicBody.add(body, print);

  const object = new Group();
  const base = options.product === 'stand' ? createStandBase(options.base, cuts.stand.tab, acrylicMaterials) : null;
  const suspension = base ? null : createSuspension(options.hardware, acrylicBody, hole, centerOfMass);
  if (base) object.add(acrylicBody, base.mesh);
  if (suspension) object.add(suspension.upper);
  let currentThickness = 0;

  return {
    object,
    drag: suspension && { upper: suspension.upper, lower: suspension.lower, pickable: [body, ...suspension.hardwareMeshes] },
    setAppearance(thickness: number, finish: AcrylicFinish, size: number) {
      const { tint, roughness, opacity } = finishes[finish];
      object.scale.setScalar(size);
      if (currentThickness !== thickness) {
        currentThickness = thickness;
        acrylicBody.scale.z = thickness / defaultThickness;
        base?.setThickness(thickness * mm);
        suspension?.seatAcrylic(thickness * mm);
      }
      acrylicFace.color.setHex(tint);
      acrylicFace.roughness = roughness;
      acrylicFace.opacity = opacity;
      acrylicEdge.color.setHex(tint).multiplyScalar(0.48);
      acrylicEdge.roughness = roughness + 0.025;
    },
    dispose() {
      bodyGeometry.dispose();
      printGeometry.dispose();
      acrylicFace.dispose();
      acrylicEdge.dispose();
      ink.dispose();
      map.dispose();
      base?.mesh.geometry.dispose();
      suspension?.dispose();
    },
  };
}

function createStudioLighting(renderer: WebGLRenderer) {
  const room = new RoomEnvironment();
  const pmrem = new PMREMGenerator(renderer);
  // The softboxes exist only in the reflection environment, never in the camera frame.
  const panelMaterial = new MeshBasicMaterial({ color: 0xf1f8ff });
  panelMaterial.color.multiplyScalar(4.5);
  for (const { width, height, x, y, z, roll } of [
    { width: 0.64, height: 3.0, x: -1.05, y: 0.55, z: 3.1, roll: -0.35 },
    { width: 0.55, height: 2.9, x: 0.92, y: 0.22, z: -3.3, roll: 0.32 },
    { width: 3.1, height: 0.34, x: 0.28, y: 2.45, z: 1.75, roll: 0.1 },
  ]) {
    const panel = new Mesh(new PlaneGeometry(width, height), panelMaterial);
    panel.position.set(x, y - room.position.y, z);
    room.add(panel);
    panel.lookAt(0, 0, 0);
    panel.rotateZ(roll);
  }
  try {
    return pmrem.fromScene(room, 0.025, 0.1, 100, { size: 256 });
  } finally {
    room.dispose();
    pmrem.dispose();
  }
}

export function mountKeychainScene(host: HTMLElement, artwork: Artwork, options: ProductSceneOptions, onAvailability: (available: boolean) => void) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true });
  if (!context) return null;

  const renderer = new WebGLRenderer({ canvas, context, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  canvas.className = 'block h-full w-full';
  canvas.style.filter = 'drop-shadow(0 14px 17px rgba(3, 10, 24, 0.22))';
  canvas.setAttribute('aria-hidden', 'true');

  const scene = new Scene();
  const backdrop = createBackdrop(host);
  let currentBackground: SceneBackground = 'reef';
  backdrop.update(currentBackground);
  let lighting = createStudioLighting(renderer);
  scene.environment = lighting.texture;
  scene.environmentIntensity = 0.85;
  const keyLight = new DirectionalLight(0xffffff, 2.4);
  keyLight.position.set(-3.5, 4.5, 5);
  scene.add(keyLight);
  const rimLight = new DirectionalLight(0xb9eaff, 1.8);
  rimLight.position.set(3, 1.5, -3);
  scene.add(rimLight);
  const camera = new PerspectiveCamera(40, 1, 0.1, 25);
  const icecream = options.product === 'icecream' ? createIcecream(artwork, options.hardware) : null;
  const acrylic = options.product === 'icecream' ? null : createAcrylicProduct(artwork, options);
  const model = (icecream ?? acrylic)!;
  icecream?.setSize(1);
  acrylic?.setAppearance(defaultThickness, 'clear', 1);
  scene.add(model.object);

  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minDistance = 2.2;
  controls.maxDistance = 10;
  const bounds = new Box3();
  model.object.updateMatrixWorld(true);
  model.object.traverseVisible((part) => {
    if (part instanceof Mesh) bounds.expandByObject(part);
  });
  bounds.getCenter(controls.target);
  const halfSpan = Math.max(bounds.max.x - bounds.min.x, bounds.max.y - bounds.min.y) / 2;
  const framing = icecream ? 1.4 : 1.23;
  const distance = halfSpan * framing / Math.tan(Math.PI / 9) + (bounds.max.z - bounds.min.z) / 2;
  camera.position.copy(controls.target);
  camera.position.z += distance;
  controls.update();
  controls.saveState();

  host.append(canvas);

  const render = () => renderer.render(scene, camera);
  const disposeDrag = acrylic?.drag ? addKeychainDrag(canvas, camera, controls, acrylic.drag, render) : undefined;
  let animationFrame = 0;
  let previousFrame = performance.now();
  let pendulumAngleX = 0;
  let pendulumAngleZ = 0;
  let pendulumVelocityX = 0;
  let pendulumVelocityZ = 0;
  let previousPolarAngle = controls.getPolarAngle();
  let previousAzimuthalAngle = controls.getAzimuthalAngle();
  let settingView = false;
  const animate = (time: number) => {
    const delta = Math.min((time - previousFrame) / 1000, 0.04);
    previousFrame = time;
    if (icecream) {
      const gravity = 14;
      const damping = 2.1;
      pendulumVelocityX += (-gravity * Math.sin(pendulumAngleX) - damping * pendulumVelocityX) * delta;
      pendulumVelocityZ += (-gravity * Math.sin(pendulumAngleZ) - damping * pendulumVelocityZ) * delta;
      pendulumAngleX += pendulumVelocityX * delta;
      pendulumAngleZ += pendulumVelocityZ * delta;
      icecream.object.rotation.x = pendulumAngleX;
      icecream.object.rotation.z = pendulumAngleZ;
      renderer.render(scene, camera);
      if (Math.abs(pendulumAngleX) < 0.001 && Math.abs(pendulumAngleZ) < 0.001 && Math.abs(pendulumVelocityX) < 0.004 && Math.abs(pendulumVelocityZ) < 0.004) {
        pendulumAngleX = 0;
        pendulumAngleZ = 0;
        pendulumVelocityX = 0;
        pendulumVelocityZ = 0;
        icecream.object.rotation.set(0, 0, 0);
        render();
        animationFrame = 0;
        return;
      }
    } else {
      animationFrame = 0;
      return;
    }
    animationFrame = window.requestAnimationFrame(animate);
  };
  const startAnimation = () => {
    if (animationFrame === 0 && icecream) {
      previousFrame = performance.now();
      animationFrame = window.requestAnimationFrame(animate);
    }
  };
  const resize = () => {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (width === 0 || height === 0) return;

    camera.aspect = width / height;
    camera.fov = 2 * Math.atan(Math.tan(Math.PI / 9) / Math.min(1, camera.aspect)) * (180 / Math.PI);
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    backdrop.update(currentBackground);
    render();
  };

  const observer = new ResizeObserver(resize);
  observer.observe(host);
  const themeObserver = new MutationObserver(() => {
    backdrop.update(currentBackground);
    render();
  });
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  const handleControlsChange = () => {
    const polarAngle = controls.getPolarAngle();
    const azimuthalAngle = controls.getAzimuthalAngle();
    const polarChange = polarAngle - previousPolarAngle;
    const difference = azimuthalAngle - previousAzimuthalAngle;
    const azimuthalChange = Math.atan2(Math.sin(difference), Math.cos(difference));
    previousPolarAngle = polarAngle;
    previousAzimuthalAngle = azimuthalAngle;
    if (!settingView && icecream && Math.abs(polarChange) + Math.abs(azimuthalChange) > 0.0001) {
      pendulumVelocityX -= polarChange * 1.1;
      pendulumVelocityZ += azimuthalChange * 1.1;
      startAnimation();
    }
    render();
  };
  controls.addEventListener('change', handleControlsChange);

  const handleContextLost = () => onAvailability(false);
  const handleContextRestored = () => {
    lighting.dispose();
    lighting = createStudioLighting(renderer);
    scene.environment = lighting.texture;
    resize();
    onAvailability(true);
  };
  canvas.addEventListener('webglcontextlost', handleContextLost);
  canvas.addEventListener('webglcontextrestored', handleContextRestored);
  onAvailability(true);

  return {
    controls,
    setAppearance(thickness: number, finish: AcrylicFinish, size: number) {
      acrylic?.setAppearance(thickness, finish, size);
      icecream?.setSize(size);
      render();
    },
    setView(view: SceneView) {
      const distance = camera.position.distanceTo(controls.target);
      const offsets: Record<SceneView, [number, number, number]> = {
        front: [0, 0, distance],
        side: [distance, 0, 0],
        back: [0, 0, -distance],
      };
      const [x, y, z] = offsets[view];
      settingView = true;
      camera.position.copy(controls.target);
      camera.position.x += x;
      camera.position.y += y;
      camera.position.z += z;
      controls.update();
      settingView = false;
      render();
    },
    setBackground(background: SceneBackground) {
      currentBackground = background;
      backdrop.update(background);
      render();
    },
    setShadow(enabled: boolean) {
      canvas.style.filter = enabled ? 'drop-shadow(0 14px 17px rgba(3, 10, 24, 0.22))' : 'none';
      render();
    },
    dispose() {
      window.cancelAnimationFrame(animationFrame);
      observer.disconnect();
      themeObserver.disconnect();
      controls.removeEventListener('change', handleControlsChange);
      disposeDrag?.();
      controls.dispose();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      model.dispose();
      keyLight.dispose();
      rimLight.dispose();
      lighting.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
