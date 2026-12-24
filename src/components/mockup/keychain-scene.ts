import {
  CanvasTexture,
  Box3,
  CircleGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  type MeshPhysicalMaterial,
  Path,
  PlaneGeometry,
  PMREMGenerator,
  PerspectiveCamera,
  Scene,
  DirectionalLight,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Artwork } from './artwork';
import { defaultThickness, hangingHoleRadius, mm, type Point } from './acrylic-cut';
import { createAcrylicMaterial } from './acrylic-material';
import { createIcecreamCut, icecreamHoleRadius } from './icecream-cut';
import { createBackdrop } from './preview-backdrop';
import { addKeychainDrag } from './keychain-drag';
import { createKeychainHardware, type HardwareType } from './keychain-hardware';
import { standBaseLabels, standBaseShapePoints, type StandBase } from './stand-base-shapes';

export type { HardwareType } from './keychain-hardware';
export type { StandBase } from './stand-base-shapes';

const finishes = {
  clear: { tint: 0xf1f8ff, roughness: 0.042, opacity: 0.018 },
  holo: { tint: 0xc9a9ff, roughness: 0.065, opacity: 0.10 },
  glitter: { tint: 0xffdba6, roughness: 0.09, opacity: 0.09 },
  epoxy: { tint: 0xf7fbff, roughness: 0.025, opacity: 0.028 },
};

export type AcrylicFinish = keyof typeof finishes;
export type ProductType = 'keychain' | 'stand' | 'icecream';
export type SceneView = 'front' | 'side' | 'back';
export type SceneBackground = 'reef' | 'light' | 'dark';

export type SceneOptions = { product: ProductType; base: StandBase; hardware: HardwareType; view: SceneView; background: SceneBackground; size: number };
export type ProductSceneOptions = Pick<SceneOptions, 'product' | 'base' | 'hardware'>;

const baseKeys = Object.keys(standBaseLabels) as StandBase[];
const hardwareLabels: Record<HardwareType, string> = { u: 'U-карабин', thread: 'Ниточка', 'ball-chain': 'Шариковая цепочка', heart: 'Сердце', crown: 'Корона', shell: 'Ракушка', star: 'Звезда', moon: 'Луна' };
const hardwareKeys = Object.keys(hardwareLabels) as HardwareType[];

export const productLabels: Record<ProductType, string> = { keychain: 'Брелок', stand: 'Стенд', icecream: 'Брелок-мороженка' };

export const sceneOptions = { baseKeys, standBaseLabels, hardwareKeys, hardwareLabels };

function createBaseShape(base: StandBase) {
  const shape = new Shape();
  const points = standBaseShapePoints[base];
  points.forEach(([x, y], index) => { if (index === 0) shape.moveTo(x, y); else shape.lineTo(x, y); });
  shape.closePath();
  return shape;
}

function createSuspension(
  type: HardwareType,
  product: Group,
  pickable: Mesh[],
  hole: Point,
  centerOfMass: Point,
  holeRadius: number,
  depth: number,
  hardwareScale = 1,
) {
  const hardware = createKeychainHardware(type, hardwareScale, depth);
  const upper = new Group();
  const lower = new Group();
  const seated = new Group();
  lower.position.copy(hardware.bottom);
  seated.rotation.z = Math.atan2(hole.x - centerOfMass.x, hole.y - centerOfMass.y);
  product.position.set(-hole.x, -hole.y, 0);
  seated.add(product);
  lower.add(seated);
  upper.add(hardware.group, lower);

  let currentDepth = depth;
  const updateSeat = () => {
    seated.position.y = hardware.holeHeight(lower.quaternion, holeRadius, currentDepth);
  };
  updateSeat();
  upper.position.set(hole.x, hole.y - lower.position.y - seated.position.y, 0);

  return {
    upper,
    drag: { upper, lower, pickable: [...pickable, ...hardware.meshes], updateSeat },
    seatAcrylic(thickness: number) {
      currentDepth = thickness;
      hardware.setDepth?.(thickness);
      updateSeat();
    },
    dispose: hardware.dispose,
  };
}

function createIcecream(artwork: Artwork, type: HardwareType) {
  const { bodyShape, stick: stickShape, loop: loopShape, holeY, print: layout } = createIcecreamCut(artwork);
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

  const content = new Group();
  content.add(body, stick, loop, print);
  const suspension = createSuspension(type, content, [body, stick, loop], { x: 0, y: holeY },
    { x: 0, y: 0 }, icecreamHoleRadius, stickDepth, 0.71);
  const object = new Group();
  object.add(suspension.upper);
  return {
    object,
    drag: suspension.drag,
    setSize(size: number) { object.scale.setScalar(size); },
    dispose() {
      suspension.dispose();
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
  const baseGeometry = new ExtrudeGeometry(shape, { depth: tab.depth, bevelEnabled: false });
  baseGeometry.translate(0, 0, -tab.depth / 2);
  const base = new Mesh(baseGeometry, materials);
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
  const suspension = base ? null : createSuspension(options.hardware, acrylicBody, [body], hole, centerOfMass,
    hangingHoleRadius, acrylicDepth);
  if (base) object.add(acrylicBody, base.mesh);
  if (suspension) object.add(suspension.upper);
  let currentThickness = 0;

  return {
    object,
    drag: suspension?.drag,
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
  if (options.product === 'stand') {
    camera.position.y += distance * 0.35;
    camera.position.z += distance * 0.94;
  } else {
    camera.position.z += distance;
  }
  controls.update();
  controls.saveState();

  host.append(canvas);

  const render = () => renderer.render(scene, camera);
  const disposeDrag = model.drag ? addKeychainDrag(canvas, camera, controls, model.drag, render) : undefined;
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
  controls.addEventListener('change', render);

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
      const offsets: Record<SceneView, [number, number, number]> = options.product === 'stand'
        ? {
          front: [0, distance * 0.35, distance * 0.94],
          side: [distance * 0.94, distance * 0.35, 0],
          back: [0, distance * 0.35, -distance * 0.94],
        }
        : {
          front: [0, 0, distance],
          side: [distance, 0, 0],
          back: [0, 0, -distance],
        };
      const [x, y, z] = offsets[view];
      camera.position.copy(controls.target);
      camera.position.x += x;
      camera.position.y += y;
      camera.position.z += z;
      controls.update();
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
      observer.disconnect();
      themeObserver.disconnect();
      controls.removeEventListener('change', render);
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
