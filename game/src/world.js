// The game's rules and state, with no drawing and no browser in it: the
// plane, the island chain, the rings and beacons, fuel and hull, crashes and
// landings, score. step() advances one fixed step and returns what happened
// as bit flags, so the caller can react (sounds, announcements) without the
// world knowing about screens or sound. Nothing here allocates after
// createWorld returns, except the short-lived message list.

import {
  BOATS, COURSE_END_Z, FIELD, FUEL, ISLANDS, MISSIONS, PLANE, RING_MISS_Z,
  RING_RADIUS, RUNWAY, SCORE, STEP,
} from './config.js';
import { createRandom, hash2 } from './random.js';

export const EVENT_RING = 1;
export const EVENT_BEACON = 2;
export const EVENT_MISS = 4;
export const EVENT_CRASH = 8;
export const EVENT_LAND = 16;
export const EVENT_OVER = 32;
export const EVENT_COMPLETE = 64;
export const EVENT_LOW_FUEL = 128;
export const EVENT_STALL = 256;

/** Ground height at (x, z): the islands are gaussian bumps over the sea. */
export function groundHeight(x, z) {
  if (Math.abs(x - RUNWAY.x) < 22 && z > RUNWAY.zStart - 40 && z < RUNWAY.zEnd + 40) return 2.5;
  let h = 0;
  for (let i = 0; i < ISLANDS.length; i += 1) {
    const isl = ISLANDS[i];
    const dx = x - isl.x;
    const dz = z - isl.z;
    const d2 = dx * dx + dz * dz;
    const s2 = 2 * isl.sigma * isl.sigma;
    if (d2 < s2 * 9) h += isl.peak * Math.exp(-d2 / s2);
  }
  return h;
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function createWorld(random) {
  // --- Scenery, fixed at creation from the seed. ---
  const clouds = [];
  for (let i = 0; i < 30; i += 1) {
    clouds.push({
      x: (random() - 0.5) * 1300,
      y: 150 + random() * 130,
      z: random() * 6200,
      scale: 46 + random() * 90,
      drift: 0.5 + random() * 1.5,
    });
  }
  const sparkles = [];
  for (let i = 0; i < 220; i += 1) {
    sparkles.push({ x: (random() - 0.5) * 1100, z: random() * 6200, phase: random() * Math.PI * 2 });
  }
  const palms = [];
  const houses = [];
  for (const isl of ISLANDS) {
    if (isl.kind === 'atoll' || isl.kind === 'cay' || isl.kind === 'town' || isl.kind === 'islet') {
      const count = isl.kind === 'town' ? 0 : isl.kind === 'islet' ? 3 : 9;
      for (let i = 0; i < count; i += 1) {
        const a = random() * Math.PI * 2;
        const r = isl.radius * (0.55 + random() * 0.3);
        palms.push({ x: isl.x + Math.cos(a) * r, z: isl.z + Math.sin(a) * r, lean: (random() - 0.5) * 0.5, h: 7 + random() * 4 });
      }
    }
    if (isl.kind === 'town') {
      for (let i = 0; i < 16; i += 1) {
        const a = random() * Math.PI * 2;
        const r = isl.radius * (0.2 + random() * 0.55);
        houses.push({ x: isl.x + Math.cos(a) * r, z: isl.z + Math.sin(a) * r, w: 8 + random() * 8, h: 6 + random() * 9, rot: random() * Math.PI });
      }
    }
  }
  const boats = BOATS.map((b) => ({ ...b }));

  // --- Mutable state. ---
  const plane = { x: 0, y: 130, z: 0, heading: 0, pitch: 0, roll: 0, speed: 50, throttle: 0.6, fuel: 100, hull: 100, lives: PLANE.lives };
  const rings = [];
  const beacons = [];
  const messages = [];
  const state = {
    plane, rings, beacons, messages, clouds, sparkles, palms, houses, boats,
    missionIndex: 0, mission: MISSIONS[0],
    score: 0, combo: 0, bestCombo: 0,
    ringsHit: 0, ringsMissed: 0, beaconsHit: 0,
    elapsed: 0, started: false, over: false, landed: false, complete: false,
    stall: false, lowFuel: false, checkpoint: 0,
    finalFuelBonus: 0, finalTimeBonus: 0, finalScore: 0,
    windGust: 0, rain: false, sky: 'day',
  };

  function reset(missionIndex) {
    const mission = MISSIONS[missionIndex] ?? MISSIONS[0];
    state.missionIndex = missionIndex;
    state.mission = mission;
    state.rain = mission.rain;
    state.sky = mission.sky;
    plane.x = 0; plane.y = 130; plane.z = 0;
    plane.heading = 0; plane.pitch = 0; plane.roll = 0;
    plane.speed = 50; plane.throttle = 0.6;
    plane.fuel = mission.fuel; plane.hull = PLANE.hull; plane.lives = PLANE.lives;
    rings.length = 0;
    for (const r of mission.rings) rings.push({ x: r.x, y: r.y, z: r.z, done: false, missed: false });
    beacons.length = 0;
    for (const b of mission.beacons) beacons.push({ name: b.name, x: b.x, y: b.y, z: b.z, done: false });
    messages.length = 0;
    state.score = 0; state.combo = 0; state.bestCombo = 0;
    state.ringsHit = 0; state.ringsMissed = 0; state.beaconsHit = 0;
    state.elapsed = 0; state.started = false;
    state.over = false; state.landed = false; state.complete = false;
    state.stall = false; state.lowFuel = false; state.checkpoint = 0;
    state.finalFuelBonus = 0; state.finalTimeBonus = 0; state.finalScore = 0;
    state.windGust = 0;
    for (const b of boats) { b.x = BOATS[boats.indexOf(b)].x; b.z = BOATS[boats.indexOf(b)].z; }
  }

  function say(text, kind, ttl = 2.2) {
    messages.push({ text, kind, ttl });
    if (messages.length > 4) messages.shift();
  }

  function respawn() {
    const cp = state.checkpoint;
    const ring = rings[cp - 1];
    if (ring) {
      plane.x = ring.x; plane.y = ring.y + 25; plane.z = ring.z - 160;
    } else {
      plane.x = 0; plane.y = 130; plane.z = 0;
    }
    plane.heading = 0; plane.pitch = 0; plane.roll = 0;
    plane.speed = 48; plane.throttle = 0.6;
    plane.hull = PLANE.hull;
    plane.fuel = Math.max(plane.fuel, 45);
  }

  function nextTarget() {
    for (const r of rings) if (!r.done && !r.missed) return { kind: 'ring', x: r.x, y: r.y, z: r.z };
    for (const b of beacons) if (!b.done) return { kind: 'beacon', x: b.x, y: b.y, z: b.z };
    return { kind: 'runway', x: RUNWAY.x, y: 8, z: (RUNWAY.zStart + RUNWAY.zEnd) / 2 };
  }

  /** One fixed step. `input` gives pitch/roll/throttle in -1..1. */
  function step(dt, input) {
    let events = 0;
    if (state.over || state.complete) return events;
    state.elapsed += dt;
    state.started = true;

    // Wind gusts in the storm mission push the plane sideways.
    if (state.mission.wind) {
      state.windGust = Math.sin(state.elapsed * 0.7) * 5 + Math.sin(state.elapsed * 1.9) * 2;
    } else state.windGust = 0;

    // Throttle.
    if (plane.fuel <= 0) {
      plane.throttle = Math.max(0.12, plane.throttle - dt * 0.5);
    } else {
      plane.throttle = clamp(plane.throttle + input.throttle() * 0.7 * dt, 0, 1);
    }

    // Speed chases the throttle's target; climbing costs speed, diving gains it.
    let target = PLANE.minSpeed + plane.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
    target -= Math.max(0, plane.pitch) * 26;
    target += Math.max(0, -plane.pitch) * 10;
    plane.speed += clamp(target - plane.speed, -PLANE.accel * dt, PLANE.accel * dt);
    plane.speed = clamp(plane.speed, 12, PLANE.maxSpeed + 6);

    // Stall: below stall speed the nose drops on its own.
    state.stall = plane.speed < PLANE.stallSpeed;
    if (state.stall) events |= EVENT_STALL;

    // Pitch and roll.
    const pitchIn = input.pitch();
    plane.pitch = clamp(plane.pitch + pitchIn * PLANE.pitchRate * dt, -PLANE.maxPitch, PLANE.maxPitch);
    if (state.stall) plane.pitch = Math.max(plane.pitch - 0.35 * dt, -PLANE.maxPitch);
    const rollIn = input.roll();
    plane.roll = clamp(plane.roll + rollIn * PLANE.rollRate * dt, -PLANE.maxRoll, PLANE.maxRoll);
    if (rollIn === 0) plane.roll -= plane.roll * Math.min(1, 1.6 * dt);
    // Banking turns the plane; wind gusts nudge the roll.
    plane.heading += plane.roll * PLANE.turnRate * (0.35 + 0.65 * (plane.speed / PLANE.maxSpeed)) * dt;
    if (state.mission.wind) plane.roll = clamp(plane.roll + Math.sin(state.elapsed * 1.3) * 0.08 * dt, -PLANE.maxRoll, PLANE.maxRoll);

    // Move.
    const prevZ = plane.z;
    plane.x += plane.speed * Math.sin(plane.heading) * dt + state.windGust * dt;
    plane.z += plane.speed * Math.cos(plane.heading) * dt;
    plane.y += plane.speed * Math.sin(plane.pitch) * dt;
    plane.y = clamp(plane.y, 1.5, 420);
    plane.x = clamp(plane.x, -560, 560);

    // Fuel.
    const burn = FUEL.burnIdle + plane.throttle * (FUEL.burnFull - FUEL.burnIdle);
    plane.fuel = Math.max(0, plane.fuel - burn * dt);
    const wasLow = state.lowFuel;
    state.lowFuel = plane.fuel <= FUEL.lowAt && plane.fuel > 0;
    if (state.lowFuel && !wasLow) {
      events |= EVENT_LOW_FUEL;
      say('LOW FUEL — ease off the throttle', 'warn', 3);
    }

    // Boats drift.
    for (const b of boats) {
      b.x += Math.sin(b.heading) * b.speed * dt;
      b.z += Math.cos(b.heading) * b.speed * dt;
      if (b.z > 6100 || b.z < -100 || Math.abs(b.x) > 560) b.heading += Math.PI;
    }

    // Rings: crossed this step?
    for (let i = 0; i < rings.length; i += 1) {
      const r = rings[i];
      if (r.done || r.missed) continue;
      if (prevZ < r.z && plane.z >= r.z) {
        const dx = plane.x - r.x;
        const dy = plane.y - r.y;
        if (dx * dx + dy * dy < RING_RADIUS * RING_RADIUS) {
          r.done = true;
          state.ringsHit += 1;
          state.combo += 1;
          state.bestCombo = Math.max(state.bestCombo, state.combo);
          const gained = SCORE.ring * state.combo;
          state.score += gained;
          state.checkpoint = i + 1;
          events |= EVENT_RING;
          say(state.combo > 1 ? `RING +${gained}  (x${state.combo} combo)` : `RING +${gained}`, 'good');
        }
      }
      if (!r.done && plane.z > r.z + RING_MISS_Z) {
        r.missed = true;
        state.ringsMissed += 1;
        state.combo = 0;
        events |= EVENT_MISS;
        say('Ring missed', 'bad');
      }
    }

    // Beacons: flown close enough?
    for (const b of beacons) {
      if (b.done) continue;
      const dx = plane.x - b.x;
      const dy = plane.y - b.y;
      const dz = plane.z - b.z;
      if (dx * dx + dy * dy + dz * dz < 48 * 48) {
        b.done = true;
        state.beaconsHit += 1;
        state.combo += 1;
        state.score += SCORE.beacon;
        events |= EVENT_BEACON;
        say(`${b.name} beacon +${SCORE.beacon}`, 'good');
      }
    }

    // Messages age.
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      messages[i].ttl -= dt;
      if (messages[i].ttl <= 0) messages.splice(i, 1);
    }

    // Flew past the islands.
    if (plane.z > COURSE_END_Z + 60) {
      say('You flew past the islands!', 'bad', 2.5);
      return crash(events);
    }

    // Ground contact.
    const ground = groundHeight(plane.x, plane.z);
    if (plane.y <= ground + 1.2) {
      const onRunway = Math.abs(plane.x - RUNWAY.x) < RUNWAY.halfWidth
        && plane.z > RUNWAY.zStart && plane.z < RUNWAY.zEnd;
      const descent = -plane.speed * Math.sin(plane.pitch);
      const gentle = descent < 6 && plane.speed < 48;
      if (onRunway && plane.speed <= RUNWAY.maxLandSpeed && descent <= RUNWAY.maxLandDescent
        && Math.abs(plane.pitch) < 0.3 && Math.abs(plane.roll) < 0.35) {
        return land(events);
      }
      if (gentle && ground > 1 && plane.speed < 48) {
        // A hard landing on a beach or field: hull damage, bounce back up.
        plane.hull -= 34;
        plane.y = ground + 4;
        plane.pitch = 0.12;
        plane.speed *= 0.6;
        events |= EVENT_CRASH;
        say('Hard landing! Hull -34', 'bad', 2.5);
        if (plane.hull <= 0) return crash(events);
        return events;
      }
      return crash(events);
    }
    return events;
  }

  function crash(events) {
    plane.lives -= 1;
    plane.hull = PLANE.hull;
    events |= EVENT_CRASH;
    if (plane.lives <= 0) {
      state.over = true;
      events |= EVENT_OVER;
      say('Crashed out — out of planes', 'bad', 4);
      return events;
    }
    say(`Crashed! ${plane.lives} ${plane.lives === 1 ? 'plane' : 'planes'} left`, 'bad', 3);
    respawn();
    return events;
  }

  function land(events) {
    state.landed = true;
    state.complete = true;
    state.finalFuelBonus = Math.round(plane.fuel * SCORE.fuelPerUnit);
    state.finalTimeBonus = Math.max(0, Math.round((SCORE.parTime - state.elapsed) * SCORE.timePerSecond));
    state.finalScore = state.score + SCORE.land + state.finalFuelBonus + state.finalTimeBonus;
    state.score = state.finalScore;
    events |= EVENT_LAND | EVENT_COMPLETE;
    say('LANDED! Mission complete', 'good', 4);
    return events;
  }

  reset(0);
  return { state, reset, step, groundHeight, nextTarget };
}
