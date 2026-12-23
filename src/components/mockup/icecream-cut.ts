import { Path, Shape } from 'three';
import type { Artwork } from './artwork';

export const icecreamHoleRadius = 0.08;

export function createIcecreamCut({ outline, center, texture }: Artwork) {
  let sourceWidth = 0;
  let sourceHeight = 0;
  for (const point of outline) {
    sourceWidth = Math.max(sourceWidth, 2 * Math.abs(point.x - center.x));
    sourceHeight = Math.max(sourceHeight, 2 * Math.abs(point.y - center.y));
  }

  const height = 1.04;
  const width = height * 0.69;
  const left = -width / 2;
  const right = width / 2;
  const bottom = -height / 2;
  const top = height / 2;
  const radius = 0.19;
  const stickHalfWidth = 0.11;
  const stickBottom = bottom - 0.36;
  const loopHalfWidth = 0.15;
  const loopTop = top + 0.23;

  const bodyShape = new Shape();
  bodyShape.moveTo(left + radius, bottom);
  bodyShape.lineTo(right - radius, bottom);
  bodyShape.quadraticCurveTo(right, bottom, right, bottom + radius);
  bodyShape.lineTo(right, top - radius);
  bodyShape.quadraticCurveTo(right, top, right - radius, top);
  bodyShape.lineTo(left + radius, top);
  bodyShape.quadraticCurveTo(left, top, left, top - radius);
  bodyShape.lineTo(left, bottom + radius);
  bodyShape.quadraticCurveTo(left, bottom, left + radius, bottom);
  bodyShape.closePath();

  const holeY = top + 0.105;
  const loop = new Shape();
  loop.moveTo(-loopHalfWidth + 0.045, top - 0.012);
  loop.lineTo(loopHalfWidth - 0.045, top - 0.012);
  loop.quadraticCurveTo(loopHalfWidth, top - 0.012, loopHalfWidth, top + 0.033);
  loop.lineTo(loopHalfWidth, loopTop - 0.045);
  loop.quadraticCurveTo(loopHalfWidth, loopTop, loopHalfWidth - 0.045, loopTop);
  loop.lineTo(-loopHalfWidth + 0.045, loopTop);
  loop.quadraticCurveTo(-loopHalfWidth, loopTop, -loopHalfWidth, loopTop - 0.045);
  loop.lineTo(-loopHalfWidth, top + 0.033);
  loop.quadraticCurveTo(-loopHalfWidth, top - 0.012, -loopHalfWidth + 0.045, top - 0.012);
  loop.closePath();
  const hole = new Path();
  hole.absarc(0, holeY, icecreamHoleRadius, 0, Math.PI * 2, false);
  loop.holes.push(hole);

  const stick = new Shape();
  stick.moveTo(-stickHalfWidth, bottom + 0.015);
  stick.lineTo(stickHalfWidth, bottom + 0.015);
  stick.lineTo(stickHalfWidth, stickBottom + stickHalfWidth);
  stick.absarc(0, stickBottom + stickHalfWidth, stickHalfWidth, 0, -Math.PI, true);
  stick.closePath();

  // Combined outline is used by the downloadable demonstration template.
  // Reserve space around the drilled hole and fit only the visible bounds of the PNG.
  const printTop = holeY - icecreamHoleRadius - 0.05;
  const printBottom = bottom + 0.095;
  const scale = Math.min((width - 0.18) / sourceWidth, (printTop - printBottom) / sourceHeight);
  const print = {
    width: sourceWidth * scale,
    height: sourceHeight * scale,
    y: (printTop + printBottom) / 2,
    scale,
    sourceLeft: (center.x - sourceWidth / 2) / texture.width,
    sourceRight: (center.x + sourceWidth / 2) / texture.width,
    sourceTop: (center.y - sourceHeight / 2) / texture.height,
    sourceBottom: (center.y + sourceHeight / 2) / texture.height,
  };

  return { bodyShape, stick, loop, holeY, print, width, top: loopTop, bottom: stickBottom };
}
