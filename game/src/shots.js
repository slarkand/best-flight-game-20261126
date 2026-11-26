// The screenshot scenes behind ?shot=start|play|approach|end. Each one plays
// the real rules forward from a fresh world for a fixed stretch, steered by a
// simple autopilot (bank toward the next ring, climb or sink toward its
// height, hold a cruise speed, flare for the runway), so the frame is what a
// real flight looks like and the same seed always gives the same frame.

import { RUNWAY, STEP } from './config.js';
import { EVENT_OVER, EVENT_COMPLETE } from './world.js';
import { SCREEN_COMPLETE, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 26;
const END_LIMIT_SECONDS = 600;

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}
function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Steer the plane toward the world's next target, like a calm pilot. */
export function autopilotInput(world) {
  const state = world.state;
  const plane = state.plane;
  const target = world.nextTarget();
  const dx = target.x - plane.x;
  const dz = target.z - plane.z;
  const dy = target.y - plane.y;
  const dist = Math.hypot(dx, dz);
  let desiredHeading = Math.atan2(dx, dz);
  let desiredPitch;
  if (target.kind === 'runway') {
    // Aim at the threshold until lined up, then hold the strip's heading.
    if (dist > 400) desiredHeading = Math.atan2(0 - plane.x, RUNWAY.zStart - plane.z);
    else if (Math.abs(plane.x) < 10) desiredHeading = 0;
    if (plane.y < 30) {
      // Flare: a gentle descent onto the strip itself.
      desiredPitch = clamp((2.5 - plane.y) * 0.03, -0.1, 0.12);
    } else {
      // Glide path: stay on a shallow slope down to the threshold.
      const desiredY = 2.5 + Math.max(0, RUNWAY.zStart - plane.z) * 0.09;
      desiredPitch = clamp((desiredY - plane.y) * 0.02, -0.25, 0.2);
    }
  } else {
    desiredPitch = clamp(dy * 0.02, -0.35, 0.35);
  }
  const headingErr = wrapAngle(desiredHeading - plane.heading);
  const rollIn = clamp(headingErr * 3.5, -1, 1);
  const pitchIn = clamp((desiredPitch - plane.pitch) * 4, -1, 1);
  let wantSpeed = 55;
  if (target.kind === 'runway') wantSpeed = dist < 900 ? 44 : 55;
  const throttleIn = plane.speed < wantSpeed - 3 ? 1 : plane.speed > wantSpeed + 3 ? -1 : 0;
  return { pitch: () => pitchIn, roll: () => rollIn, throttle: () => throttleIn };
}

/** Set `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  world.reset(0);
  if (name !== 'play' && name !== 'approach' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    for (let i = 0; i < PLAY_SECONDS / STEP; i += 1) {
      if (world.step(STEP, autopilotInput(world)) & (EVENT_OVER | EVENT_COMPLETE)) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'approach') {
    for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
      const events = world.step(STEP, autopilotInput(world));
      if (events & (EVENT_OVER | EVENT_COMPLETE)) break;
      if (world.state.plane.z >= 5050) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // end: fly the whole mission and land.
  for (let i = 0; i < END_LIMIT_SECONDS / STEP; i += 1) {
    const events = world.step(STEP, autopilotInput(world));
    if (events & (EVENT_OVER | EVENT_COMPLETE)) break;
  }
  return { screen: world.state.complete ? SCREEN_COMPLETE : SCREEN_PLAY, best: world.state.score };
}
