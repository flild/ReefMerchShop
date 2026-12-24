import { MathUtils, Raycaster, Vector2, Vector3, type Group, type Mesh, type PerspectiveCamera } from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';

type Suspension = { upper: Group; lower: Group; pickable: Mesh[]; updateSeat: () => void };
type Joint = { angle: number; velocity: number };

function moveJoint(joint: Joint, dt: number, target: number, gravity: number, damping: number, pulling: boolean) {
  const acceleration = pulling ? 150 * (target - joint.angle) : -gravity * Math.sin(joint.angle);
  joint.velocity += (acceleration - (pulling ? 17 : damping) * joint.velocity) * dt;
  joint.angle += joint.velocity * dt;
}

export function addKeychainDrag(canvas: HTMLCanvasElement, camera: PerspectiveCamera, controls: OrbitControls, suspension: Suspension, render: () => void) {
  const { upper, lower, pickable, updateSeat } = suspension;
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const right = new Vector3();
  const up = new Vector3();
  const displacement = new Vector3();
  const anchor = new Vector3();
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
  let startPitch = 0;
  let startRoll = 0;
  let radiansPerPixel = 0;

  function animate(time: number) {
    const elapsed = MathUtils.clamp((time - previousTime) / 1000, 0, 0.1);
    previousTime = time;
    const pulling = pointerId !== null;
    const steps = Math.max(1, Math.ceil(elapsed * 60));
    const dt = elapsed / steps;
    for (let step = 0; step < steps; step += 1) {
      moveJoint(upperPitch, dt, targetPitch, 25, 3.1, pulling);
      moveJoint(upperRoll, dt, targetRoll, 25, 3.1, pulling);
      moveJoint(lowerPitch, dt, targetPitch * 0.18 - upperPitch.velocity * 0.06, 12, 2.5, pulling);
      moveJoint(lowerRoll, dt, targetRoll * 0.18 - upperRoll.velocity * 0.06, 12, 2.5, pulling);
    }
    const settled = !pulling && joints.every(({ angle, velocity }) => Math.abs(angle) < 0.001 && Math.abs(velocity) < 0.006);
    if (settled) for (const joint of joints) Object.assign(joint, { angle: 0, velocity: 0 });
    upper.rotation.set(upperPitch.angle, 0, upperRoll.angle);
    lower.rotation.set(MathUtils.clamp(lowerPitch.angle, -0.20, 0.20), 0, MathUtils.clamp(lowerRoll.angle, -0.20, 0.20));
    updateSeat();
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
    targetPitch = startPitch = upperPitch.angle;
    targetRoll = startRoll = upperRoll.angle;
    const arm = Math.max(0.7 * upper.getWorldScale(displacement).y, upper.getWorldPosition(anchor).distanceTo(hit.point));
    radiansPerPixel = 2 * Math.tan(MathUtils.degToRad(camera.fov) / 2) * hit.distance / (rect.height * arm);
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
    targetRoll = MathUtils.clamp(startRoll + displacement.x, -0.92, 0.92);
    targetPitch = MathUtils.clamp(startPitch - displacement.z - vertical * 0.65 * Math.abs(right.x), -0.76, 0.76);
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
