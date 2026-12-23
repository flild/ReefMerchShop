import { MathUtils, Raycaster, Vector2, Vector3, type Group, type Mesh, type PerspectiveCamera } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';

type Suspension = { upper: Group; lower: Group; pickable: Mesh[] };
type Joint = { angle: number; velocity: number };

function moveJoint(joint: Joint, dt: number, target: number, gravity: number, damping: number, pulling: boolean) {
  const acceleration = pulling ? 150 * (target - joint.angle) : -gravity * Math.sin(joint.angle);
  joint.velocity += (acceleration - (pulling ? 17 : damping) * joint.velocity) * dt;
  joint.angle += joint.velocity * dt;
}

export function addKeychainDrag(canvas: HTMLCanvasElement, camera: PerspectiveCamera, controls: OrbitControls, suspension: Suspension, render: () => void) {
  const { upper, lower, pickable } = suspension;
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const right = new Vector3();
  const up = new Vector3();
  const displacement = new Vector3();
  const upperPitch = { angle: 0, velocity: 0 };
  const upperRoll = { angle: 0, velocity: 0 };
  const lowerPitch = { angle: 0, velocity: 0 };
  const lowerRoll = { angle: 0, velocity: 0 };
  const joints = [upperPitch, upperRoll, lowerPitch, lowerRoll];
  let pointerId: number | null = null;
  let frame = 0;
  let previousTime = 0;
  let startX = 0;
  let startY = 0;
  let targetPitch = 0;
  let targetRoll = 0;
  let radiansPerPixel = 0;

  function animate(time: number) {
    const dt = Math.max(0, Math.min((time - previousTime) / 1000, 1 / 30));
    previousTime = time;
    const pulling = pointerId !== null;
    moveJoint(upperPitch, dt, targetPitch * 0.48, 29, 3.8, pulling);
    moveJoint(upperRoll, dt, targetRoll * 0.48, 29, 3.8, pulling);
    moveJoint(lowerPitch, dt, targetPitch * 0.57, 14, 2.6, pulling);
    moveJoint(lowerRoll, dt, targetRoll * 0.62, 14, 2.6, pulling);

    // Contact with the invisible wall limits travel behind the resting position.
    for (const pitch of [upperPitch, lowerPitch]) {
      if (pitch.angle <= 0.085) continue;
      pitch.angle = 0.085;
      pitch.velocity = Math.min(0, -pitch.velocity * 0.25);
    }
    const settled = !pulling && joints.every(({ angle, velocity }) => Math.abs(angle) < 0.001 && Math.abs(velocity) < 0.006);
    if (settled) for (const joint of joints) Object.assign(joint, { angle: 0, velocity: 0 });
    upper.rotation.set(upperPitch.angle, 0, upperRoll.angle);
    lower.rotation.set(lowerPitch.angle, 0, lowerRoll.angle);
    render();
    frame = settled ? 0 : requestAnimationFrame(animate);
  }

  const onDown = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(pickable, false)[0];
    if (!hit) return;

    pointerId = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    targetPitch = upperPitch.angle + lowerPitch.angle;
    targetRoll = upperRoll.angle + lowerRoll.angle;
    radiansPerPixel = 2 * Math.tan(MathUtils.degToRad(camera.fov) / 2) * hit.distance / rect.height / upper.getWorldScale(displacement).y;
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    // Let OrbitControls track the pointer so adding a second finger can still pinch-zoom.
    controls.enableRotate = false;
  };
  const onMove = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return;
    const horizontal = (event.clientX - startX) * radiansPerPixel;
    const vertical = (startY - event.clientY) * radiansPerPixel;
    displacement.copy(right).multiplyScalar(horizontal).addScaledVector(up, vertical);
    targetRoll = MathUtils.clamp(displacement.x, -0.83, 0.83);
    targetPitch = MathUtils.clamp(-displacement.z - Math.abs(vertical) * 0.55 * Math.abs(right.x), -0.78, 0.15);
    if (frame) return;
    previousTime = performance.now();
    frame = requestAnimationFrame(animate);
  };
  const release = () => {
    pointerId = null;
    controls.enableRotate = true;
  };
  const onEnd = (event: PointerEvent) => {
    if (event.pointerId === pointerId) release();
  };
  const onSecondPointer = (event: PointerEvent) => {
    if (pointerId !== null && event.pointerId !== pointerId && event.pointerType === 'touch') release();
  };

  canvas.addEventListener('pointerdown', onDown, true);
  canvas.addEventListener('pointerdown', onSecondPointer, true);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('lostpointercapture', onEnd);
  canvas.addEventListener('pointerup', onEnd);
  canvas.addEventListener('pointercancel', onEnd);
  return () => {
    cancelAnimationFrame(frame);
    canvas.removeEventListener('pointerdown', onDown, true);
    canvas.removeEventListener('pointerdown', onSecondPointer, true);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('lostpointercapture', onEnd);
    canvas.removeEventListener('pointerup', onEnd);
    canvas.removeEventListener('pointercancel', onEnd);
  };
}
