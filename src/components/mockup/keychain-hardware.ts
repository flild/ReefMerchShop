import {
  Curve,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshPhysicalMaterial,
  Path,
  Quaternion,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';

export type HardwareType = 'u' | 'thread' | 'ball-chain' | 'heart' | 'crown' | 'shell' | 'star' | 'moon';
type ClaspType = Exclude<HardwareType, 'u' | 'thread' | 'ball-chain'>;
type Point = readonly [number, number];

const silver = 0xaeb7c1;
const contactSteps = 128;

const claspFinishes: Record<ClaspType, number> = {
  heart: 0xe0ae58,
  crown: 0xf0b834,
  shell: 0xb476dc,
  star: 0xe9a54c,
  moon: 0xe4ab54,
};

class ProfileCurve extends Curve<Vector3> {
  constructor(private readonly profile: Path) {
    super();
  }

  getPoint(t: number, target = new Vector3()) {
    const { x, y } = this.profile.getPoint(t);
    return target.set(x, y, 0);
  }
}

class BallChainCurve extends Curve<Vector3> {
  getPoint(t: number, target = new Vector3()) {
    const angle = t * 2 * Math.PI;
    const drop = (1 - Math.cos(angle)) / 2;
    const width = 0.28 * Math.sin(angle);
    // A loose loop at the nail twists edge-on where it passes through the acrylic.
    const twist = 0.32 + 1.25 * drop;
    return target.set(width * Math.cos(twist), 0.023 - 0.84 * drop, width * Math.sin(twist));
  }
}

class MountingEyeCurve extends Curve<Vector3> {
  constructor(private readonly rise: number, public halfWidth: number) {
    super();
  }

  getPoint(t: number, target = new Vector3()) {
    const angle = t * Math.PI * 2;
    const side = Math.sin(angle);
    const y = this.rise * (1 - Math.cos(angle) * (1 + 0.37 * side * side));
    return target.set(side * this.halfWidth * 0.14, y, side * this.halfWidth);
  }
}

function roundedOutline(points: readonly Point[], softness: number) {
  const corners = points.map(([x, y]) => new Vector2(x, y));
  const path = new Path();
  corners.forEach((corner, index) => {
    const before = corner.clone().lerp(corners.at(index - 1)!, softness);
    const after = corner.clone().lerp(corners[(index + 1) % corners.length], softness);
    if (index === 0) path.moveTo(before.x, before.y);
    else path.lineTo(before.x, before.y);
    path.quadraticCurveTo(corner.x, corner.y, after.x, after.y);
  });
  path.closePath();
  return path;
}

function makeClaspProfile(type: ClaspType) {
  const path = new Path();
  if (type === 'heart') {
    path.moveTo(0, 0.080);
    path.bezierCurveTo(-0.105, 0.15, -0.306, 0.35, -0.302, 0.46);
    path.bezierCurveTo(-0.30, 0.60, -0.15, 0.65, 0, 0.51);
    path.bezierCurveTo(0.15, 0.65, 0.30, 0.60, 0.302, 0.46);
    path.bezierCurveTo(0.306, 0.35, 0.105, 0.15, 0, 0.080);
    return { path, nailY: 0.51, wire: 0.037, stemTop: 0.091 };
  }
  if (type === 'crown') {
    const points: Point[] = [
      [-0.19, 0.083], [-0.275, 0.55], [-0.12, 0.435],
      [0, 0.56], [0.12, 0.435], [0.275, 0.55], [0.19, 0.083],
    ];
    return { path: roundedOutline(points, 0.16), nailY: 0.54, wire: 0.032, stemTop: 0.083 };
  }
  if (type === 'shell') {
    path.moveTo(0, 0.075);
    path.lineTo(-0.052, 0.075);
    path.quadraticCurveTo(-0.105, 0.075, -0.105, 0.144);
    path.bezierCurveTo(-0.185, 0.172, -0.28, 0.237, -0.326, 0.302);
    path.bezierCurveTo(-0.376, 0.374, -0.317, 0.435, -0.265, 0.428);
    path.bezierCurveTo(-0.273, 0.504, -0.195, 0.543, -0.14, 0.504);
    path.bezierCurveTo(-0.119, 0.578, -0.051, 0.596, 0, 0.546);
    path.bezierCurveTo(0.051, 0.596, 0.119, 0.578, 0.14, 0.504);
    path.bezierCurveTo(0.195, 0.543, 0.273, 0.504, 0.265, 0.428);
    path.bezierCurveTo(0.317, 0.435, 0.376, 0.374, 0.326, 0.302);
    path.bezierCurveTo(0.28, 0.237, 0.185, 0.172, 0.105, 0.144);
    path.quadraticCurveTo(0.105, 0.075, 0.052, 0.075);
    path.lineTo(0, 0.075);
    return { path, nailY: 0.546, wire: 0.029, stemTop: 0.087 };
  }
  if (type === 'star') {
    const points: Point[] = Array.from({ length: 10 }, (_, index) => {
      const angle = Math.PI / 2 + index * Math.PI / 5;
      const radius = index % 2 === 0 ? 0.306 : 0.147;
      return [Math.cos(angle) * radius, 0.34 + Math.sin(angle) * radius];
    });
    return { path: roundedOutline(points, 0.12), nailY: 0.622, wire: 0.032, stemTop: 0.193 };
  }
  const points: Point[] = [
    [-0.137, 0.610], [-0.025, 0.590], [0.107, 0.516], [0.185, 0.398],
    [0.19, 0.275], [0.129, 0.174], [0.020, 0.112], [-0.17, 0.132],
    [-0.085, 0.198], [-0.035, 0.290], [-0.020, 0.395], [-0.056, 0.507],
  ];
  // Round the long arc continuously, retaining the two tips of the crescent.
  const curve = new Path();
  const outline = points.map(([x, y]) => new Vector2(x, y));
  const start = outline[0].clone().lerp(outline.at(-1)!, 0.12);
  curve.moveTo(start.x, start.y);
  outline.forEach((point, index) => {
    const next = outline[(index + 1) % outline.length];
    const end = point.clone().lerp(next, index === 0 || index === 7 ? 0.12 : 0.5);
    curve.quadraticCurveTo(point.x, point.y, end.x, end.y);
  });
  curve.quadraticCurveTo(outline[0].x, outline[0].y, start.x, start.y);
  return { path: curve, nailY: 0.575, wire: 0.039, stemTop: 0.125 };
}

function metalFinish(color: number) {
  return new MeshPhysicalMaterial({
    color,
    metalness: 0.88,
    roughness: 0.23,
    clearcoat: 0.55,
    clearcoatRoughness: 0.16,
  });
}

export function createKeychainHardware(type: HardwareType, scale: number, depth: number) {
  const group = new Group();
  const clasp = new Group();
  group.add(clasp);
  clasp.scale.setScalar(scale);
  const metal = metalFinish(type in claspFinishes ? claspFinishes[type as ClaspType] : silver);
  const cordMaterial = new MeshPhysicalMaterial({ color: 0x27323e, roughness: 0.86 });
  const meshes: Mesh[] = [];
  const add = (mesh: Mesh, parent = clasp) => {
    parent.add(mesh);
    meshes.push(mesh);
  };
  const addWire = (path: Path, wire: number, closed: boolean, material = metal, profileDepth = 0.74) => {
    const mesh = new Mesh(new TubeGeometry(new ProfileCurve(path), 112, wire, 12, closed), material);
    mesh.scale.z = profileDepth;
    add(mesh);
  };

  let nailY = 0;
  let connector: { bottom: Vector3; samples: Vector3[]; wire: number };
  let resizeEye: ((depth: number) => void) | undefined;
  if (type === 'ball-chain') {
    const curve = new BallChainCurve();
    add(new Mesh(new TubeGeometry(curve, 128, 0.007, 8, true), metal));
    const count = Math.round(curve.getLength() / 0.051);
    const beads = new InstancedMesh(new SphereGeometry(0.023, 12, 10), metal, count);
    const position = new Vector3();
    const transform = new Group();
    for (let index = 0; index < count; index += 1) {
      curve.getPointAt((index + 0.5) / count, position);
      transform.position.copy(position);
      transform.updateMatrix();
      beads.setMatrixAt(index, transform.matrix);
    }
    add(beads);
    const claspSleeve = new Mesh(new CylinderGeometry(0.028, 0.028, 0.091, 16), metal);
    claspSleeve.position.copy(curve.getPoint(0.16));
    claspSleeve.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), curve.getTangent(0.16));
    add(claspSleeve);

    const bottom = curve.getPoint(0.5).multiplyScalar(scale);
    connector = {
      bottom,
      samples: Array.from({ length: contactSteps + 1 }, (_, index) =>
        curve.getPoint(0.29 + 0.42 * index / contactSteps).multiplyScalar(scale).sub(bottom)),
      wire: 0.023 * scale,
    };
  } else {
    if (type === 'u') {
      const frame = new Path();
      frame.moveTo(0.12, 0.357);
      frame.lineTo(0.12, 0.53);
      frame.quadraticCurveTo(0.12, 0.667, 0, 0.667);
      frame.quadraticCurveTo(-0.12, 0.667, -0.12, 0.53);
      frame.lineTo(-0.12, 0.185);
      frame.quadraticCurveTo(-0.12, 0.101, -0.062, 0.101);
      frame.lineTo(0.062, 0.101);
      frame.quadraticCurveTo(0.12, 0.101, 0.12, 0.183);
      addWire(frame, 0.034, false);

      const gate = new Path();
      gate.moveTo(0.12, 0.174);
      gate.lineTo(0.12, 0.348);
      addWire(gate, 0.030, false);
      const swivel = new Mesh(new CylinderGeometry(0.111, 0.086, 0.162, 24), metal);
      swivel.position.y = 0.1;
      swivel.scale.z = 0.58;
      add(swivel);
      nailY = 0.667 - 0.034;
    } else if (type === 'thread') {
      const cord = new Path();
      cord.moveTo(-0.018, 0.161);
      cord.bezierCurveTo(-0.053, 0.34, -0.143, 0.58, -0.081, 0.77);
      cord.bezierCurveTo(-0.05, 0.87, 0.05, 0.87, 0.081, 0.77);
      cord.bezierCurveTo(0.143, 0.58, 0.053, 0.34, 0.018, 0.161);
      addWire(cord, 0.013, false, cordMaterial, 1);
      const crimp = new Mesh(new CylinderGeometry(0.049, 0.039, 0.180, 16), metal);
      crimp.scale.z = 0.76;
      crimp.position.y = 0.102;
      add(crimp);
      nailY = 0.845 - 0.013;
    } else {
      const { path, nailY: top, wire, stemTop } = makeClaspProfile(type);
      addWire(path, wire, true);
      if (type === 'shell') {
        for (const direction of [-1, 1]) {
          const rib = new Path();
          rib.moveTo(direction * 0.032, 0.087);
          rib.quadraticCurveTo(direction * 0.12, 0.232, direction * 0.186, 0.349);
          addWire(rib, 0.014, false);
        }
        const centerRib = new Path();
        centerRib.moveTo(0, 0.099);
        centerRib.lineTo(0, 0.392);
        addWire(centerRib, 0.014, false);
      }
      const neck = new Mesh(new CylinderGeometry(wire, 0.027, stemTop, 16), metal);
      neck.scale.z = 0.78;
      neck.position.y = stemTop / 2;
      add(neck);
      nailY = top - wire;
    }

    // The eye starts at the metal shank and wraps around the rim of the drilled hole.
    const rise = 0.085 * scale;
    const wire = 0.013 * scale + 0.002;
    const widthForDepth = (thickness: number) => thickness / 2 + 0.082 * scale;
    const eyeCurve = new MountingEyeCurve(rise, widthForDepth(depth));
    const eyeGeometry = () => new TubeGeometry(eyeCurve, 96, wire, 12, true);
    const eye = new Mesh(eyeGeometry(), metal);
    eye.position.y = (0.017 - nailY) * scale - 2 * rise;
    add(eye, group);
    const samples = Array.from({ length: contactSteps + 1 }, (_, index) =>
      eyeCurve.getPoint((index / contactSteps - 0.5) / 2));
    connector = { bottom: eye.position, samples, wire };
    resizeEye = (thickness) => {
      const halfWidth = widthForDepth(thickness);
      if (eyeCurve.halfWidth === halfWidth) return;
      eyeCurve.halfWidth = halfWidth;
      eyeCurve.updateArcLengths();
      eye.geometry.dispose();
      eye.geometry = eyeGeometry();
      samples.forEach((sample, index) => eyeCurve.getPoint((index / contactSteps - 0.5) / 2, sample));
    };
  }

  clasp.position.y = -nailY * scale;

  const inverse = new Quaternion();
  const contact = new Vector3();
  return {
    group,
    meshes,
    bottom: connector.bottom,
    setDepth: resizeEye,
    holeHeight(rotation: Quaternion, holeRadius: number, depth: number) {
      inverse.copy(rotation).invert();
      const clearance = holeRadius - connector.wire;
      const limit = depth / 2 + connector.wire;
      let height = -clearance;
      // Seat the hole against whichever part of the link reaches highest inside the cut.
      for (const sample of connector.samples) {
        contact.copy(sample).applyQuaternion(inverse);
        if (Math.abs(contact.z) > limit) continue;
        const rise = Math.sqrt(Math.max(0, clearance * clearance - contact.x * contact.x));
        height = Math.max(height, contact.y - rise);
      }
      return height;
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        if (mesh instanceof InstancedMesh) mesh.dispose();
      }
      metal.dispose();
      cordMaterial.dispose();
    },
  };
}
